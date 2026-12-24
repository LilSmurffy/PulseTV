package my.pulse.live;

import java.io.*;
import java.net.*;

/** Runs the real party server on this computer. No test library needed. */
public class PartyServerTest {
    static String raw(int port, String text) throws Exception {
        Socket s = new Socket("127.0.0.1", port); s.setSoTimeout(9000);
        s.getOutputStream().write(text.getBytes("UTF-8")); s.getOutputStream().flush();
        ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[4096];
        try { for (int n; (n = s.getInputStream().read(b)) > 0; ) o.write(b, 0, n); } catch (SocketException e) { /* closed early */ }
        s.close(); return o.toString("UTF-8");
    }
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); System.out.println("ok " + what); }
    public static void main(String[] a) throws Exception {
        final PartyServer[] box = new PartyServer[1]; final String[] seen = new String[1];
        PartyServer p = box[0] = new PartyServer(InetAddress.getByName("127.0.0.1"), "<h1>é</h1>", 60000, new PartyServer.Handler() {
            public void request(String id, String m, String path, String token, String guest, String body) { seen[0] = m + path + token + guest + body; box[0].answer(id, token.equals("good") ? 200 : 401, "{\"ok\":1}"); }
        });
        int port = p.port();
        String page = raw(port, "GET / HTTP/1.1\r\nHost: x\r\n\r\n");
        check(page.startsWith("HTTP/1.1 200") && page.endsWith("<h1>é</h1>") && page.contains("Content-Security-Policy"), "serves the page");
        check(raw(port, "GET /../../etc/passwd HTTP/1.1\r\n\r\n").startsWith("HTTP/1.1 404"), "has no file access");
        check(raw(port, "POST /api/add HTTP/1.1\r\nX-Party: good\r\nX-Guest: g\r\nContent-Type: application/json\r\nContent-Length: 10\r\n\r\n{\"song\":1}").contains("200") && seen[0].equals("POST/api/addgoodg{\"song\":1}"), "forwards a request");
        check(raw(port, "GET /api/state HTTP/1.1\r\nX-Party: bad\r\n\r\n").startsWith("HTTP/1.1 401"), "passes on a refusal");
        check(raw(port, "GET /api/state HTTP/1.1\r\n\r\n").startsWith("HTTP/1.1 400"), "needs a pairing code");
        check(raw(port, "POST /api/add HTTP/1.1\r\nX-Party: good\r\nContent-Type: text/plain\r\nContent-Length: 2\r\n\r\n{}").startsWith("HTTP/1.1 400"), "refuses cross-site form posts");
        check(raw(port, "POST /api/add HTTP/1.1\r\nX-Party: good\r\nContent-Type: application/json\r\nContent-Length: 99999\r\n\r\n").startsWith("HTTP/1.1 400"), "limits body size");
        StringBuilder big = new StringBuilder("GET / HTTP/1.1\r\n"); for (int i = 0; i < 900; i++) big.append("A: bbbbbbbbbb\r\n");
        String large = raw(port, big + "\r\n"); check(large.isEmpty() || large.startsWith("HTTP/1.1 431"), "limits header size");
        p.close(); boolean closed = false; for (int i = 0; i < 30 && !closed; i++) { try { new Socket("127.0.0.1", port).close(); Thread.sleep(100); } catch (IOException e) { closed = true; } } check(closed, "stops listening when the party ends");
        System.exit(0);
    }
}
