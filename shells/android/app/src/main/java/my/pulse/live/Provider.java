package my.pulse.live;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;

/** Shows a broadcaster's own page. It has no bridge, no file access and no permissions. */
public class Provider extends Activity {
    private WebView web;
    private Button back;
    private ProgressBar progress;
    private View full;
    private WebChromeClient.CustomViewCallback fullCallback;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Uri uri = getIntent().getData();
        if (uri == null || !"https".equalsIgnoreCase(uri.getScheme())) { finish(); return; }
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setFitsSystemWindows(true);
        box.setBackgroundColor(Color.rgb(13, 16, 23));
        back = new Button(this);
        back.setAllCaps(false); back.setSingleLine(true); back.setText("‹  Back to PulseTV");
        back.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { finish(); } });
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setIndeterminate(true);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false); s.setUseWideViewPort(true); s.setLoadWithOverviewMode(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !"https".equalsIgnoreCase(r.getUrl().getScheme()); }
            @Override public void onPageStarted(WebView v, String url, Bitmap icon) { progress.setVisibility(View.VISIBLE); String host = Uri.parse(url).getHost(); back.setText("‹  Back to PulseTV" + (host == null ? "" : "   |   " + host)); }
            @Override public void onPageFinished(WebView v, String url) { progress.setVisibility(View.GONE); }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onShowCustomView(View v, CustomViewCallback cb) {
                if (full != null) { cb.onCustomViewHidden(); return; }
                full = v; fullCallback = cb;
                addContentView(v, new ViewGroup.LayoutParams(-1, -1));
                getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
            @Override public void onHideCustomView() {
                if (full == null) return;
                ((ViewGroup) full.getParent()).removeView(full);
                full = null; fullCallback.onCustomViewHidden();
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        });
        box.addView(back, -1, -2); box.addView(progress, -1, -2); box.addView(web, -1, -1);
        setContentView(box);
        web.loadUrl(uri.toString());
    }
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        if (full != null) web.getWebChromeClient().onHideCustomView(); else if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
    @Override protected void onDestroy() { if (web != null) { web.stopLoading(); ((ViewGroup) web.getParent()).removeView(web); web.destroy(); } super.onDestroy(); }
}
