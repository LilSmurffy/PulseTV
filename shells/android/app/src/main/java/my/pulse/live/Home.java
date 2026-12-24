package my.pulse.live;

import android.Manifest;
import android.app.Activity;
import android.app.PictureInPictureParams;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import android.view.View;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import org.json.JSONObject;

/** Hosts the bundled app page. This WebView never loads a remote page; see {@link Provider} for those. */
public class Home extends Activity {
    static final String PAGE = "file:///android_asset/index.html";
    private static final int FILES = 1, MIC = 2, SAVE = 3;
    private static Home current;

    private FrameLayout root;
    private WebView web;
    private Bridge bridge;
    private ValueCallback<Uri[]> chooser;
    private PermissionRequest micRequest;
    private BroadcastReceiver noisy;
    private int bar = Color.rgb(13, 16, 23);
    private boolean dark = true;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        current = this;
        root = new FrameLayout(this);
        setContentView(root);
        open();
        noisy = new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent i) { send("interrupt", null); }
        };
        IntentFilter filter = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(noisy, filter, Context.RECEIVER_NOT_EXPORTED); else registerReceiver(noisy, filter);
    }

    private void open() {
        web = new WebView(this);
        web.setBackgroundColor(bar);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);          // bundled assets still load; device files do not
        s.setAllowContentAccess(true);        // files the person picks arrive as content URIs
        // Many public streams omit CORS headers. Only our own bundled page runs here, and its
        // content security policy blocks every script except the two it ships with.
        s.setAllowUniversalAccessFromFileURLs(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setGeolocationEnabled(false);
        s.setTextZoom((int) (getResources().getConfiguration().fontScale * 100));
        bridge = new Bridge(this);
        web.addJavascriptInterface(bridge, "PulseNative");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                root.removeView(v); v.destroy(); open();     // recover instead of closing the app
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = cb;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try { startActivityForResult(i, FILES); } catch (RuntimeException e) { chooser = null; return false; }
                return true;
            }
            @Override public void onPermissionRequest(PermissionRequest r) {
                boolean audio = r.getResources().length == 1 && PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r.getResources()[0]);
                if (!audio) { r.deny(); return; }
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) { r.grant(r.getResources()); return; }
                micRequest = r;
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIC);
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest r) { if (r == micRequest) micRequest = null; }
        });
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        root.setBackgroundColor(bar);
        root.setFitsSystemWindows(true);
        web.loadUrl(PAGE);
    }

    /** Sends an event to the page. Data is JSON, so it cannot break out of the call. */
    void send(final String type, final JSONObject data) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                if (web == null) return;
                String json = data == null ? "null" : data.toString().replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
                web.evaluateJavascript("window.__pulse&&__pulse(" + JSONObject.quote(type) + "," + json + ")", null);
            }
        });
    }
    static void sendToPage(String type, JSONObject data) { if (current != null) current.send(type, data); }

    void setChrome(boolean isDark) {
        dark = isDark;
        bar = isDark ? Color.rgb(13, 16, 23) : Color.rgb(246, 247, 250);
        root.setBackgroundColor(bar);
        getWindow().setStatusBarColor(bar);
        getWindow().setNavigationBarColor(bar);
        showBars(true);
    }

    @SuppressWarnings("deprecation")
    void showBars(boolean show) {
        int light = dark ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        int hide = View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
        root.setSystemUiVisibility(show ? light : light | hide);
    }

    void immersive(boolean on) {
        showBars(!on);
        setRequestedOrientation(on ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        keepAwake(on);
    }
    void keepAwake(boolean on) {
        if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }
    void pip() {
        if (!getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)) return;
        try { enterPictureInPictureMode(new PictureInPictureParams.Builder().setAspectRatio(new Rational(16, 9)).build()); } catch (RuntimeException ignored) { }
    }
    @Override public void onPictureInPictureModeChanged(boolean on, Configuration c) { super.onPictureInPictureModeChanged(on, c); if (!on) send("pipEnded", null); }

    void saveFile(String name, String mime) {
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, name);
        try { startActivityForResult(i, SAVE); } catch (RuntimeException e) { bridge.saveTo(null); }
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == FILES && chooser != null) {
            Uri[] files = null;
            if (result == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    files = new Uri[data.getClipData().getItemCount()];
                    for (int i = 0; i < files.length; i++) files[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) files = new Uri[]{data.getData()};
            }
            chooser.onReceiveValue(files);
            chooser = null;
        } else if (code == SAVE) bridge.saveTo(result == RESULT_OK && data != null ? data.getData() : null);
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (code != MIC || micRequest == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) micRequest.grant(micRequest.getResources()); else micRequest.deny();
        micRequest = null;
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { send("back", null); }

    @Override protected void onDestroy() {
        unregisterReceiver(noisy);
        bridge.close();
        PlaybackService.stop(this);
        root.removeAllViews();
        web.destroy();
        web = null;
        if (current == this) current = null;
        super.onDestroy();
    }
}
