package my.pulse.live;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.util.Iterator;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/** The messages the bundled page may send. Anything else is ignored. */
final class Bridge {
    private final Home home;
    private final ExecutorService work = Executors.newFixedThreadPool(3);
    private final Vault vault;
    private PartyServer party;
    private byte[] saving;
    private int savingId;

    Bridge(Home home) { this.home = home; vault = new Vault(home); }

    @JavascriptInterface public String info() {
        return "{\"platform\":\"android\",\"features\":[\"fetch\",\"secrets\",\"openPage\",\"systemPlayer\",\"fullscreen\",\"pip\",\"saveFile\",\"haptic\",\"party\"]}";
    }

    @JavascriptInterface public void post(String text) {
        final JSONObject m;
        try { m = new JSONObject(text); } catch (JSONException e) { return; }
        final String type = m.optString("type");
        final int id = m.optInt("id");
        switch (type) {
            case "fetch": work.execute(new Runnable() { @Override public void run() { fetch(id, m); } }); break;
            case "secretGet": case "secretSet": case "secretRemove":
                work.execute(new Runnable() { @Override public void run() { secret(id, type, m); } }); break;
            case "partyStart": work.execute(new Runnable() { @Override public void run() { startParty(id, m); } }); break;
            case "partyStop": work.execute(new Runnable() { @Override public void run() { stopParty(); reply(id, true, null); } }); break;
            case "partyReply": { PartyServer p = party; if (p != null) p.answer(m.optString("request"), m.optInt("status", 500), m.optString("body")); break; }
            case "haptic": haptic(); break;
            default: home.runOnUiThread(new Runnable() { @Override public void run() { onMain(id, type, m); } });
        }
    }

    private void onMain(int id, String type, JSONObject m) {
        switch (type) {
            case "openPage": openHttps(Provider.class, m.optString("url")); break;
            case "systemPlayer": openHttps(Player.class, m.optString("url")); break;
            case "fullscreen": case "stage": home.immersive(m.optBoolean("on")); break;
            case "pip": home.pip(); break;
            case "chrome": home.setChrome(m.optBoolean("dark", true)); break;
            case "nowPlaying":
                home.keepAwake(m.optBoolean("playing") && m.optBoolean("video"));
                PlaybackService.update(home, m);
                break;
            case "saveFile":
                try { saving = Base64.decode(m.optString("data"), Base64.DEFAULT); } catch (IllegalArgumentException e) { reply(id, null, "The file could not be read"); return; }
                savingId = id;
                home.saveFile(m.optString("name", "PulseTV"), m.optString("mime", "application/octet-stream"));
                break;
            case "ready": android.util.Log.i("PulseTV", "page ready"); break;
            case "exit": android.util.Log.i("PulseTV", "page asked to close"); home.moveTaskToBack(true); break;
            default: break;
        }
    }

    private void openHttps(Class<?> target, String url) {
        Uri uri = Uri.parse(url);
        if ("https".equalsIgnoreCase(uri.getScheme())) home.startActivity(new Intent(home, target).setData(uri));
    }

    private void reply(int id, Object value, String error) {
        try { home.send("reply", new JSONObject().put("id", id).put("value", value == null ? JSONObject.NULL : value).put("error", error)); } catch (JSONException ignored) { }
    }

    private void secret(int id, String type, JSONObject m) {
        try {
            String key = m.getString("key");
            if (type.equals("secretGet")) reply(id, vault.get(key), null);
            else { if (type.equals("secretSet")) vault.set(key, m.getString("value")); else vault.remove(key); reply(id, true, null); }
        } catch (Exception e) { reply(id, null, "Secure storage is not available"); }
    }

    /** HTTPS anywhere, or HTTP when the host is a private address. */
    static boolean allowed(URL url) {
        if (url.getUserInfo() != null) return false;
        if ("https".equals(url.getProtocol())) return true;
        if (!"http".equals(url.getProtocol())) return false;
        try { InetAddress a = InetAddress.getByName(url.getHost()); return a.isSiteLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress(); } catch (java.io.IOException e) { return false; }
    }

    private void fetch(int id, JSONObject m) {
        HttpURLConnection c = null;
        try {
            URL url = new URL(m.getString("url"));
            int max = Math.min(m.optInt("maxBytes", 30000000), 100000000), timeout = m.optInt("timeout", 20000);
            for (int hop = 0; ; hop++) {
                if (!allowed(url)) throw new java.io.IOException("address");
                c = (HttpURLConnection) url.openConnection();
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(timeout); c.setReadTimeout(timeout);
                c.setRequestMethod(m.optString("method", "GET"));
                JSONObject headers = m.optJSONObject("headers");
                if (headers != null && hop == 0) for (Iterator<String> i = headers.keys(); i.hasNext(); ) { String k = i.next(); c.setRequestProperty(k, headers.getString(k)); }
                if (hop == 0 && !m.isNull("body") && m.has("body")) { c.setDoOutput(true); OutputStream o = c.getOutputStream(); o.write(m.getString("body").getBytes("UTF-8")); o.close(); }
                int code = c.getResponseCode();
                if (code >= 300 && code < 400 && c.getHeaderField("Location") != null && hop < 5) { url = new URL(url, c.getHeaderField("Location")); c.disconnect(); continue; }
                if (code >= 400) { reply(id, null, "The server answered " + code); return; }
                break;
            }
            InputStream in = c.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[65536];
            for (int n; (n = in.read(buffer)) > 0; ) { out.write(buffer, 0, n); if (out.size() > max) { reply(id, null, "The file is too large"); return; } }
            reply(id, out.toString("UTF-8"), null);
        } catch (Exception e) { reply(id, null, "Could not reach the stream"); } finally { if (c != null) c.disconnect(); }
    }

    void saveTo(final Uri uri) {
        final byte[] bytes = saving; final int id = savingId; saving = null;
        if (uri == null || bytes == null) { reply(id, false, null); return; }
        work.execute(new Runnable() { @Override public void run() {
            try { OutputStream o = home.getContentResolver().openOutputStream(uri); o.write(bytes); o.close(); reply(id, true, null); } catch (Exception e) { reply(id, null, "The file could not be saved"); }
        } });
    }

    @SuppressWarnings("deprecation")
    private void haptic() {
        Vibrator v = (Vibrator) home.getSystemService(Context.VIBRATOR_SERVICE);
        if (v != null && v.hasVibrator()) v.vibrate(VibrationEffect.createOneShot(12, 60));
    }

    @SuppressWarnings("deprecation")
    private String wifiAddress() {
        WifiManager w = (WifiManager) home.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        int ip = w == null || w.getConnectionInfo() == null ? 0 : w.getConnectionInfo().getIpAddress();
        return ip == 0 ? null : (ip & 255) + "." + (ip >> 8 & 255) + "." + (ip >> 16 & 255) + "." + (ip >> 24 & 255);
    }

    private synchronized void startParty(int id, JSONObject m) {
        stopParty();
        String ip = wifiAddress();
        if (ip == null) { reply(id, null, "Connect this device to Wi-Fi first"); return; }
        try {
            party = new PartyServer(InetAddress.getByName(ip), m.getString("page"), m.optLong("seconds", 14400) * 1000, new PartyServer.Handler() {
                @Override public void request(String request, String method, String path, String token, String guest, String body) {
                    try {
                        JSONObject b; try { b = new JSONObject(body); } catch (JSONException e) { b = new JSONObject(); }
                        home.send("party", new JSONObject().put("request", request).put("method", method).put("path", path).put("token", token).put("guest", guest).put("body", b));
                    } catch (JSONException ignored) { }
                }
            });
            reply(id, "http://" + ip + ":" + party.port() + "/", null);
        } catch (Exception e) { reply(id, null, "The party could not start"); }
    }
    private synchronized void stopParty() { if (party != null) party.close(); party = null; }

    void close() { stopParty(); work.shutdownNow(); }
}
