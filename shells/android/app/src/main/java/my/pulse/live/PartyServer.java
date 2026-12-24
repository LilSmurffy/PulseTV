package my.pulse.live;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.SynchronousQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/**
 * A very small HTTP server for party control on the local network.
 * It serves one fixed page and forwards /api/ calls to the app, which checks the pairing code
 * and host approval. It has no file access. Plain Java, so it is tested on a desktop JVM.
 */
final class PartyServer {
    interface Handler { void request(String request, String method, String path, String token, String guest, String body); }
    private static final int MAX_HEAD = 8192, MAX_BODY = 4096;

    private final ServerSocket socket;
    private final byte[] page;
    private final long deadline;
    private final Handler handler;
    private final Map<String, BlockingQueue<Object[]>> waiting = new ConcurrentHashMap<String, BlockingQueue<Object[]>>();
    private final ThreadPoolExecutor pool = new ThreadPoolExecutor(0, 12, 20, TimeUnit.SECONDS, new SynchronousQueue<Runnable>());

    PartyServer(InetAddress address, String page, long lifetimeMs, Handler handler) throws IOException {
        this.page = page.getBytes("UTF-8");
        this.handler = handler;
        deadline = System.currentTimeMillis() + lifetimeMs;
        socket = new ServerSocket(0, 20, address);     // bound to the Wi-Fi address only
        socket.setSoTimeout(5000);
        Thread t = new Thread(new Runnable() { @Override public void run() { listen(); } }, "party");
        t.setDaemon(true);
        t.start();
    }
    int port() { return socket.getLocalPort(); }

    private void listen() {
        while (!socket.isClosed() && System.currentTimeMillis() < deadline) {
            final Socket s;
            try { s = socket.accept(); } catch (java.net.SocketTimeoutException e) { continue; } catch (IOException e) { break; }
            try {
                pool.execute(new Runnable() { @Override public void run() { try { serve(s); } catch (Exception ignored) { } finally { shut(s); } } });
            } catch (java.util.concurrent.RejectedExecutionException e) { shut(s); }
        }
        close();
    }
    private static void shut(Socket s) { try { s.close(); } catch (IOException ignored) { } }

    private void serve(Socket s) throws Exception {
        s.setSoTimeout(5000);
        InputStream in = new BufferedInputStream(s.getInputStream());
        ByteArrayOutputStream raw = new ByteArrayOutputStream();
        int end = 0;
        while (end != 0x0D0A0D0A) {
            int b = in.read();
            if (b < 0) return;
            raw.write(b); end = end << 8 | b;
            if (raw.size() > MAX_HEAD) { send(s, 431, "text/plain", new byte[0]); return; }
        }
        String[] lines = raw.toString("ISO-8859-1").split("\r\n");
        String[] first = lines[0].split(" ");
        if (first.length != 3) { send(s, 400, "text/plain", new byte[0]); return; }
        String token = "", guest = "", type = ""; int length = 0;
        for (int i = 1; i < lines.length; i++) {
            int c = lines[i].indexOf(':');
            if (c < 0) continue;
            String k = lines[i].substring(0, c).trim().toLowerCase(java.util.Locale.ROOT), v = lines[i].substring(c + 1).trim();
            if (k.equals("x-party")) token = v; else if (k.equals("x-guest")) guest = v; else if (k.equals("content-type")) type = v;
            else if (k.equals("content-length")) try { length = Integer.parseInt(v); } catch (NumberFormatException e) { length = -1; }
        }
        String method = first[0], path = first[1];
        if (method.equals("GET") && path.equals("/")) { send(s, 200, "text/html; charset=utf-8", page); return; }
        boolean post = method.equals("POST");
        if (!path.startsWith("/api/") || !(post || method.equals("GET"))) { send(s, 404, "text/plain", new byte[0]); return; }
        // Requiring JSON and custom headers stops other websites from posting here through a guest's browser.
        if (length < 0 || length > MAX_BODY || token.isEmpty() || post && !type.startsWith("application/json")) { send(s, 400, "text/plain", new byte[0]); return; }
        byte[] body = new byte[length];
        for (int at = 0; at < length; ) { int n = in.read(body, at, length - at); if (n < 0) return; at += n; }
        String id = UUID.randomUUID().toString();
        BlockingQueue<Object[]> reply = new ArrayBlockingQueue<Object[]>(1);
        waiting.put(id, reply);
        try {
            handler.request(id, method, path, token, guest, new String(body, "UTF-8"));
            Object[] r = reply.poll(8, TimeUnit.SECONDS);
            if (r == null) send(s, 504, "application/json", "{\"error\":\"timeout\"}".getBytes("UTF-8"));
            else send(s, (Integer) r[0], "application/json", ((String) r[1]).getBytes("UTF-8"));
        } finally { waiting.remove(id); }
    }

    void answer(String request, int status, String body) {
        BlockingQueue<Object[]> q = waiting.get(request);
        if (q != null) q.offer(new Object[]{status, body});
    }

    private static void send(Socket s, int status, String type, byte[] body) throws IOException {
        OutputStream o = s.getOutputStream();
        String head = "HTTP/1.1 " + status + " PulseTV\r\nContent-Type: " + type + "\r\nContent-Length: " + body.length
            + "\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nX-Frame-Options: DENY\r\nReferrer-Policy: no-referrer"
            + "\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'\r\nConnection: close\r\n\r\n";
        o.write(head.getBytes("ISO-8859-1")); o.write(body); o.flush();
    }

    void close() { shutServer(); pool.shutdownNow(); }
    private void shutServer() { try { socket.close(); } catch (IOException ignored) { } }
}
