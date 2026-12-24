using System.Diagnostics;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace PulseTV;

internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        using var single = new Mutex(true, "PulseTV.4", out var first);
        if (!first) return 0;
        ApplicationConfiguration.Initialize();
        var check = args.Length == 2 && args[0] == "--self-check" ? args[1] : null;
        using var window = new MainWindow(check);
        Application.Run(window);
        return window.ExitCode;
    }
}

/// <summary>Hosts the bundled page in WebView2. The window never navigates to a remote page.</summary>
internal sealed class MainWindow : Form
{
    private const string Origin = "https://app.pulsetv.invalid/";
    private static readonly string Data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "PulseTV");
    private readonly WebView2 web = new() { Dock = DockStyle.Fill };
    private readonly HttpClient http = new(new SocketsHttpHandler { AllowAutoRedirect = false, UseCookies = false, AutomaticDecompression = DecompressionMethods.All }) { Timeout = Timeout.InfiniteTimeSpan };
    private readonly string? selfCheck;
    private FormWindowState before;
    public int ExitCode { get; private set; }

    public MainWindow(string? selfCheck)
    {
        this.selfCheck = selfCheck;
        Text = "PulseTV";
        Icon = Icon.ExtractAssociatedIcon(Environment.ProcessPath!);
        BackColor = Color.FromArgb(13, 16, 23);
        MinimumSize = new Size(380, 480);
        ClientSize = new Size(1280, 800);
        StartPosition = FormStartPosition.CenterScreen;
        Controls.Add(web);
        Load += async (_, _) => await Start();
    }

    private async Task Start()
    {
        try
        {
            var options = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required");
            var env = await CoreWebView2Environment.CreateAsync(null, selfCheck is null ? Path.Combine(Data, "Web") : Path.Combine(Path.GetTempPath(), "PulseTV-check-" + Guid.NewGuid()), options);
            await web.EnsureCoreWebView2Async(env);
        }
        catch (WebView2RuntimeNotFoundException)
        {
            if (selfCheck is null) MessageBox.Show("PulseTV needs the Microsoft Edge WebView2 Runtime, which is included in Windows 11 and available from Microsoft for Windows 10.", "PulseTV");
            ExitCode = 2; Close(); return;
        }
        var core = web.CoreWebView2;
        core.Settings.AreDevToolsEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.IsPasswordAutosaveEnabled = false;
        core.Settings.IsGeneralAutofillEnabled = false;
        core.SetVirtualHostNameToFolderMapping("app.pulsetv.invalid", Path.Combine(AppContext.BaseDirectory, "app"), CoreWebView2HostResourceAccessKind.DenyCors);
        await core.AddScriptToExecuteOnDocumentCreatedAsync("window.__pulseShell={platform:'windows',features:['fetch','secrets','openPage','fullscreen']}");
        core.NavigationStarting += (_, e) => { if (!e.Uri.StartsWith(Origin, StringComparison.Ordinal)) e.Cancel = true; };
        core.NewWindowRequested += (_, e) => { e.Handled = true; Open(e.Uri); };
        core.PermissionRequested += (_, e) => e.State = e.PermissionKind == CoreWebView2PermissionKind.Microphone && e.Uri.StartsWith(Origin, StringComparison.Ordinal) ? CoreWebView2PermissionState.Default : CoreWebView2PermissionState.Deny;
        core.WebMessageReceived += async (_, e) => { if (e.Source.StartsWith(Origin, StringComparison.Ordinal)) await Receive(e.TryGetWebMessageAsString()); };
        // Many public streams omit CORS headers. Fetch those requests here and add the header for our own page only.
        core.AddWebResourceRequestedFilter("https://*", CoreWebView2WebResourceContext.XmlHttpRequest);
        core.AddWebResourceRequestedFilter("https://*", CoreWebView2WebResourceContext.Fetch);
        core.WebResourceRequested += Relay;
        core.Navigate(Origin + "index.html");
        if (selfCheck is not null) await Check(core);
    }

    private static void Open(string url)
    {
        if (Uri.TryCreate(url, UriKind.Absolute, out var u) && u.Scheme == Uri.UriSchemeHttps) Process.Start(new ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true });
    }

    /// <summary>HTTPS anywhere, or HTTP when the host is a private address.</summary>
    internal static async Task<bool> Allowed(Uri u)
    {
        if (u.UserInfo.Length > 0) return false;
        if (u.Scheme == Uri.UriSchemeHttps) return true;
        if (u.Scheme != Uri.UriSchemeHttp) return false;
        try { return (await Dns.GetHostAddressesAsync(u.DnsSafeHost)).All(IsPrivate); } catch (SocketException) { return false; }
    }
    internal static bool IsPrivate(IPAddress a)
    {
        if (IPAddress.IsLoopback(a) || a.IsIPv6LinkLocal || a.IsIPv6UniqueLocal) return true;
        var b = a.MapToIPv4().GetAddressBytes();
        return a.AddressFamily == AddressFamily.InterNetwork && (b[0] == 10 || (b[0] == 172 && b[1] is >= 16 and < 32) || (b[0] == 192 && b[1] == 168) || (b[0] == 169 && b[1] == 254));
    }

    private async Task<HttpResponseMessage> Send(HttpMethod method, Uri url, Action<HttpRequestMessage> fill, CancellationToken stop)
    {
        for (var hop = 0; ; hop++)
        {
            if (!await Allowed(url)) throw new HttpRequestException("address");
            using var request = new HttpRequestMessage(method, url);
            if (hop == 0 || method == HttpMethod.Get) fill(request);
            var res = await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, stop);
            if ((int)res.StatusCode is < 300 or >= 400 || res.Headers.Location is null || hop == 5) return res;
            var next = new Uri(url, res.Headers.Location);
            res.Dispose(); url = next; method = HttpMethod.Get;
        }
    }

    private async void Relay(object? sender, CoreWebView2WebResourceRequestedEventArgs e)
    {
        if (e.Request.Uri.StartsWith(Origin, StringComparison.Ordinal) || e.Request.Method != "GET") return;
        var hold = e.GetDeferral();
        try
        {
            var range = e.Request.Headers.Contains("Range") ? e.Request.Headers.GetHeader("Range") : null;
            using var limit = new CancellationTokenSource(TimeSpan.FromSeconds(20));
            using var res = await Send(HttpMethod.Get, new Uri(e.Request.Uri), r => { if (range is not null) r.Headers.TryAddWithoutValidation("Range", range); }, limit.Token);
            var body = new MemoryStream();
            await using (var src = await res.Content.ReadAsStreamAsync(limit.Token))
            {
                var buffer = new byte[81920];
                for (int n; (n = await src.ReadAsync(buffer, limit.Token)) > 0;) { body.Write(buffer, 0, n); if (body.Length > 100_000_000) throw new HttpRequestException("size"); }
            }
            body.Position = 0;
            var headers = new StringBuilder("Access-Control-Allow-Origin: *\r\nAccess-Control-Expose-Headers: *\r\n");
            if (res.Content.Headers.ContentType is { } type) headers.Append("Content-Type: ").Append(type).Append("\r\n");
            if (res.Content.Headers.ContentRange is { } cr) headers.Append("Content-Range: ").Append(cr).Append("\r\n");
            e.Response = web.CoreWebView2.Environment.CreateWebResourceResponse(body, (int)res.StatusCode, "PulseTV", headers.ToString());
        }
        catch (Exception ex) when (ex is HttpRequestException or OperationCanceledException or IOException or UriFormatException) { /* the browser makes the request itself */ }
        finally { hold.Complete(); }
    }

    private async Task Receive(string text)
    {
        JsonObject m;
        try { m = JsonNode.Parse(text)!.AsObject(); } catch (JsonException) { return; }
        var id = m["id"]?.GetValue<int>() ?? 0;
        switch (m["type"]?.GetValue<string>())
        {
            case "openPage": Open(m["url"]?.GetValue<string>() ?? ""); break;
            case "fullscreen": case "stage": Full(m["on"]?.GetValue<bool>() ?? false, m["type"]!.GetValue<string>() == "stage"); break;
            case "nowPlaying": Text = m["title"] is { } t && m["playing"]?.GetValue<bool>() == true ? t.GetValue<string>() + " – PulseTV" : "PulseTV"; break;
            case "chrome": BackColor = m["dark"]?.GetValue<bool>() == false ? Color.FromArgb(246, 247, 250) : Color.FromArgb(13, 16, 23); break;
            case "exit": break;
            case "fetch": await Fetch(id, m); break;
            case "secretGet": Reply(id, Vault.Get(m["key"]!.GetValue<string>())); break;
            case "secretSet": Vault.Set(m["key"]!.GetValue<string>(), m["value"]!.GetValue<string>()); Reply(id, true); break;
            case "secretRemove": Vault.Remove(m["key"]!.GetValue<string>()); Reply(id, true); break;
        }
    }

    private void Reply(int id, JsonNode? value, string? error = null) =>
        _ = web.CoreWebView2.ExecuteScriptAsync($"__pulse('reply',{new JsonObject { ["id"] = id, ["value"] = value, ["error"] = error }.ToJsonString()})");

    private async Task Fetch(int id, JsonObject m)
    {
        try
        {
            var max = Math.Min(m["maxBytes"]?.GetValue<double>() ?? 30e6, 100e6);
            using var limit = new CancellationTokenSource(m["timeout"]?.GetValue<int>() ?? 20000);
            using var res = await Send(new HttpMethod(m["method"]?.GetValue<string>() ?? "GET"), new Uri(m["url"]!.GetValue<string>()), r =>
            {
                if (m["body"] is JsonValue b) r.Content = new StringContent(b.GetValue<string>(), Encoding.UTF8, "application/json");
                if (m["headers"] is JsonObject h) foreach (var (k, v) in h) r.Headers.TryAddWithoutValidation(k, v!.GetValue<string>());
            }, limit.Token);
            if (!res.IsSuccessStatusCode) { Reply(id, null, $"The server answered {(int)res.StatusCode}"); return; }
            await using var src = await res.Content.ReadAsStreamAsync(limit.Token);
            var body = new MemoryStream(); var buffer = new byte[81920];
            for (int n; (n = await src.ReadAsync(buffer, limit.Token)) > 0;) { body.Write(buffer, 0, n); if (body.Length > max) { Reply(id, null, "The file is too large"); return; } }
            Reply(id, Encoding.UTF8.GetString(body.GetBuffer(), 0, (int)body.Length));
        }
        catch (Exception ex) when (ex is HttpRequestException or OperationCanceledException or IOException or UriFormatException) { Reply(id, null, "Could not reach the stream"); }
    }

    private void Full(bool on, bool stage)
    {
        if (stage) return;      // the stage already fills the window; people often sing beside other apps
        if (on == (FormBorderStyle == FormBorderStyle.None)) return;
        if (on) { before = WindowState; WindowState = FormWindowState.Normal; FormBorderStyle = FormBorderStyle.None; WindowState = FormWindowState.Maximized; }
        else { FormBorderStyle = FormBorderStyle.Sizable; WindowState = before; }
    }

    /// <summary>Used by CI: starts the real app, checks it and writes a report and a picture.</summary>
    private async Task Check(CoreWebView2 core)
    {
        string health = "null";
        for (var i = 0; i < 60 && !health.Contains("\"ready\":true"); i++) { await Task.Delay(500); health = await core.ExecuteScriptAsync("window.__pulseTest?__pulseTest.health():null"); }
        Vault.Set("check", "secret value"); var vault = Vault.Get("check") == "secret value"; Vault.Remove("check");
        await core.ExecuteScriptAsync("__pulseTest.go('karaoke');document.querySelector('.banner .btn').click()");
        await Task.Delay(7000);
        var stage = await core.ExecuteScriptAsync("(()=>{const s=document.querySelector('.stage');return s?{clock:s.querySelector('.clock').textContent,words:s.querySelector('.cur').textContent}:null})()");
        await using (var file = File.Create(selfCheck + ".png")) await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, file);
        await File.WriteAllTextAsync(selfCheck!, $"{{\"runtime\":\"{core.Environment.BrowserVersionString}\",\"health\":{health},\"vault\":{(vault ? "true" : "false")},\"stage\":{stage}}}");
        ExitCode = health.Contains("\"ready\":true") && vault && stage != "null" ? 0 : 1;
        Close();
    }

    protected override void Dispose(bool disposing) { if (disposing) { http.Dispose(); web.Dispose(); } base.Dispose(disposing); }

    /// <summary>Library tokens, encrypted for the current Windows user.</summary>
    private static class Vault
    {
        private static string PathOf(string key) => Path.Combine(Data, "Vault", Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(key))));
        public static void Set(string key, string value)
        {
            Directory.CreateDirectory(Path.Combine(Data, "Vault"));
            File.WriteAllBytes(PathOf(key), ProtectedData.Protect(Encoding.UTF8.GetBytes(value), Encoding.UTF8.GetBytes(key), DataProtectionScope.CurrentUser));
        }
        public static string? Get(string key)
        {
            try { return Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(PathOf(key)), Encoding.UTF8.GetBytes(key), DataProtectionScope.CurrentUser)); }
            catch (Exception e) when (e is IOException or CryptographicException) { return null; }
        }
        public static void Remove(string key) { try { File.Delete(PathOf(key)); } catch (IOException) { } }
    }
}
