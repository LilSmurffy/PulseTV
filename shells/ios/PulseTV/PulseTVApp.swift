import AVFoundation
import MediaPlayer
import SafariServices
import Security
import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        try? AVAudioSession.sharedInstance().setCategory(.playback)
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = PlayerController()
        window.makeKeyAndVisible()
        self.window = window
        return true
    }
}

/// Serves the one bundled page from its own origin, so storage and the microphone work.
final class BundledPage: NSObject, WKURLSchemeHandler {
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, url.path == "/index.html" || url.path == "/",
              let file = Bundle.main.url(forResource: "PulseTV", withExtension: "html"), let data = try? Data(contentsOf: file) else {
            task.didFailWithError(URLError(.fileDoesNotExist)); return
        }
        let head = ["Content-Type": "text/html; charset=utf-8", "Content-Length": String(data.count)]
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: head)!)
        task.didReceive(data)
        task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

/// WKUserContentController keeps its handlers alive, so hand it a weak link.
private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: PlayerController?
    init(_ target: PlayerController) { self.target = target }
    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.frameInfo.isMainFrame, let text = message.body as? String { target?.receive(text) }
    }
}

final class PlayerController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private let origin = URL(string: "pulsetv://app/index.html")!
    private var web: WKWebView!
    private var dark = true
    private var landscape = false
    private lazy var session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.httpShouldSetCookies = false
        return URLSession(configuration: c, delegate: SafeRedirects(), delegateQueue: nil)
    }()

    override var preferredStatusBarStyle: UIStatusBarStyle { dark ? .lightContent : .darkContent }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { landscape ? .landscape : .allButUpsideDown }
    override var prefersHomeIndicatorAutoHidden: Bool { landscape }

    override func viewDidLoad() {
        super.viewDidLoad()
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(BundledPage(), forURLScheme: "pulsetv")
        config.allowsInlineMediaPlayback = true
        config.allowsPictureInPictureMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        let shell = "window.__pulseShell={platform:'ios',features:['fetch','secrets','openPage','saveFile','haptic']}"
        config.userContentController.addUserScript(WKUserScript(source: shell, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        config.userContentController.add(WeakHandler(self), name: "pulse")
        web = WKWebView(frame: view.bounds, configuration: config)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.isScrollEnabled = false
        web.isOpaque = false
        web.navigationDelegate = self
        web.uiDelegate = self
        view.addSubview(web)
        paint()
        remoteCommands()
        NotificationCenter.default.addObserver(self, selector: #selector(routeChanged), name: AVAudioSession.routeChangeNotification, object: nil)
        web.load(URLRequest(url: origin))
    }

    private func paint() {
        let c = dark ? UIColor(red: 13 / 255, green: 16 / 255, blue: 23 / 255, alpha: 1) : UIColor(red: 246 / 255, green: 247 / 255, blue: 250 / 255, alpha: 1)
        view.backgroundColor = c
        web.backgroundColor = c
        setNeedsStatusBarAppearanceUpdate()
    }

    // MARK: Page rules

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url?.scheme == origin.scheme ? .allow : .cancel)
    }
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor o: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        // iOS still shows its own microphone prompt the first time.
        decisionHandler(type == .microphone && frame.isMainFrame ? .grant : .deny)
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.load(URLRequest(url: origin)) }

    // MARK: Messages

    func receive(_ text: String) {
        guard let m = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any], let type = m["type"] as? String else { return }
        let id = m["id"] as? Int ?? 0
        switch type {
        case "fetch": fetch(id, m)
        case "secretGet": reply(id, Vault.get(m["key"] as? String ?? ""))
        case "secretSet": reply(id, Vault.set(m["key"] as? String ?? "", m["value"] as? String ?? ""))
        case "secretRemove": Vault.remove(m["key"] as? String ?? ""); reply(id, true)
        case "openPage": if let url = https(m["url"]) { present(SFSafariViewController(url: url), animated: true) }
        case "haptic": UIImpactFeedbackGenerator(style: .light).impactOccurred()
        case "chrome": dark = m["dark"] as? Bool ?? true; paint()
        case "stage": stage(m["on"] as? Bool ?? false)
        case "nowPlaying": nowPlaying(m)
        case "saveFile": saveFile(id, m)
        case "ready": if CommandLine.arguments.contains("--self-check") { selfCheck() }
        default: break
        }
    }
    private func send(_ type: String, _ data: [String: Any]) {
        guard let d = try? JSONSerialization.data(withJSONObject: data), let json = String(data: d, encoding: .utf8) else { return }
        DispatchQueue.main.async { self.web.evaluateJavaScript("window.__pulse&&__pulse('\(type)',\(json))", completionHandler: nil) }
    }
    private func reply(_ id: Int, _ value: Any?, error: String? = nil) { send("reply", ["id": id, "value": value ?? NSNull(), "error": error ?? NSNull()]) }

    private func https(_ value: Any?) -> URL? {
        guard let s = value as? String, let url = URL(string: s), url.scheme == "https", url.user == nil else { return nil }
        return url
    }

    /// Text requests for services that do not send CORS headers. App Transport Security limits plain HTTP to the local network.
    private func fetch(_ id: Int, _ m: [String: Any]) {
        guard let s = m["url"] as? String, let url = URL(string: s), ["https", "http"].contains(url.scheme ?? ""), url.user == nil else { reply(id, nil, error: "Unsupported address"); return }
        let limit = min(m["maxBytes"] as? Int ?? 30_000_000, 100_000_000)
        var r = URLRequest(url: url, timeoutInterval: (m["timeout"] as? Double ?? 20_000) / 1000)
        r.httpMethod = m["method"] as? String ?? "GET"
        (m["headers"] as? [String: String])?.forEach { r.setValue($1, forHTTPHeaderField: $0) }
        r.httpBody = (m["body"] as? String).map { Data($0.utf8) }
        session.dataTask(with: r) { data, res, _ in
            guard let http = res as? HTTPURLResponse, let data else { self.reply(id, nil, error: "Could not reach the stream"); return }
            if http.statusCode >= 400 { self.reply(id, nil, error: "The server answered \(http.statusCode)"); return }
            if data.count > limit { self.reply(id, nil, error: "The file is too large"); return }
            self.reply(id, String(decoding: data, as: UTF8.self))
        }.resume()
    }

    // MARK: Audio and screen

    private func stage(_ on: Bool) {
        landscape = on
        UIApplication.shared.isIdleTimerDisabled = on
        // Singing needs input and output together. Return to playback-only so other audio keeps full quality.
        try? AVAudioSession.sharedInstance().setCategory(on ? .playAndRecord : .playback, options: on ? [.defaultToSpeaker, .allowBluetoothA2DP] : [])
        setNeedsUpdateOfSupportedInterfaceOrientations()
        setNeedsUpdateOfHomeIndicatorAutoHidden()
    }
    @objc private func routeChanged(_ n: Notification) {
        if n.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt == AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue { send("interrupt", [:]) }
    }
    private func remoteCommands() {
        let c = MPRemoteCommandCenter.shared()
        let act: (String, Double) -> MPRemoteCommandHandlerStatus = { [weak self] name, value in self?.send("media", ["action": name, "value": value]); return .success }
        c.playCommand.addTarget { _ in act("play", 0) }
        c.pauseCommand.addTarget { _ in act("pause", 0) }
        c.togglePlayPauseCommand.addTarget { _ in act("toggle", 0) }
        c.nextTrackCommand.addTarget { _ in act("next", 0) }
        c.previousTrackCommand.addTarget { _ in act("previous", 0) }
        c.changePlaybackPositionCommand.addTarget { act("seek", ($0 as? MPChangePlaybackPositionCommandEvent)?.positionTime ?? 0) }
    }
    private func nowPlaying(_ m: [String: Any]) {
        let center = MPNowPlayingInfoCenter.default()
        if m["stopped"] as? Bool == true { center.nowPlayingInfo = nil; UIApplication.shared.isIdleTimerDisabled = landscape; return }
        let playing = m["playing"] as? Bool ?? false
        if playing { try? AVAudioSession.sharedInstance().setActive(true) }
        UIApplication.shared.isIdleTimerDisabled = landscape || (playing && m["video"] as? Bool == true)
        center.nowPlayingInfo = [MPMediaItemPropertyTitle: m["title"] as? String ?? "PulseTV", MPMediaItemPropertyArtist: m["artist"] as? String ?? "",
            MPNowPlayingInfoPropertyIsLiveStream: m["live"] as? Bool ?? false, MPMediaItemPropertyPlaybackDuration: m["duration"] as? Double ?? 0,
            MPNowPlayingInfoPropertyElapsedPlaybackTime: m["position"] as? Double ?? 0, MPNowPlayingInfoPropertyPlaybackRate: playing ? 1.0 : 0.0]
    }

    private func saveFile(_ id: Int, _ m: [String: Any]) {
        let name = (m["name"] as? String ?? "PulseTV").replacingOccurrences(of: "/", with: "-")
        let file = FileManager.default.temporaryDirectory.appendingPathComponent(name)
        guard let data = Data(base64Encoded: m["data"] as? String ?? ""), (try? data.write(to: file)) != nil else { reply(id, nil, error: "The file could not be saved"); return }
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        sheet.completionWithItemsHandler = { _, done, _, _ in try? FileManager.default.removeItem(at: file); self.reply(id, done) }
        present(sheet, animated: true)
    }

    /// Used by CI on the simulator. Prints one line that the build script looks for.
    private func selfCheck() {
        let saved = Vault.set("check", "secret value") && Vault.get("check") == "secret value"
        Vault.remove("check")
        let open = "__pulseTest.go('karaoke');document.querySelector('.banner .btn').click()"
        web.evaluateJavaScript(open, completionHandler: nil)
        DispatchQueue.main.asyncAfter(deadline: .now() + 9) {
            let read = "JSON.stringify({health:__pulseTest.health(),stage:document.querySelector('.stage')?{clock:document.querySelector('.stage .clock').textContent,words:document.querySelector('.stage .cur').textContent}:null})"
            self.web.evaluateJavaScript(read) { value, error in
                NSLog("PULSE-SELF-CHECK vault=%@ %@", saved ? "ok" : "failed", (value as? String) ?? String(describing: error))
            }
        }
    }
}

/// Follows redirects only to HTTPS, or within the local network when the first address was local HTTP.
private final class SafeRedirects: NSObject, URLSessionTaskDelegate {
    func urlSession(_ s: URLSession, task: URLSessionTask, willPerformHTTPRedirection r: HTTPURLResponse, newRequest: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(newRequest.url?.scheme == "https" || task.originalRequest?.url?.scheme == "http" ? newRequest : nil)
    }
}

/// Library tokens in the iOS keychain, on this device only.
private enum Vault {
    private static func query(_ key: String) -> [CFString: Any] { [kSecClass: kSecClassGenericPassword, kSecAttrService: "PulseTV", kSecAttrAccount: key] }
    static func set(_ key: String, _ value: String) -> Bool {
        remove(key)
        var q = query(key)
        q[kSecValueData] = Data(value.utf8)
        q[kSecAttrAccessible] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        return SecItemAdd(q as CFDictionary, nil) == errSecSuccess
    }
    static func get(_ key: String) -> String? {
        var q = query(key), out: CFTypeRef?
        q[kSecReturnData] = true
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return nil }
        return String(decoding: d, as: UTF8.self)
    }
    static func remove(_ key: String) { SecItemDelete(query(key) as CFDictionary) }
}
