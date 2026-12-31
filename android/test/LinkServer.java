package th.coopone.app;

import com.sun.net.httpserver.*;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.util.ArrayList;
import java.util.List;

/** ใช้ทดสอบ: เปิด LinkProtocol ตัวจริงผ่าน HTTP แทนคลื่นบลูทูธ (ดู e2e.js) */
public class LinkServer {
    static LinkProtocol link;
    static final List<String> events = new ArrayList<>();

    static void event(String k, String v) { synchronized (events) { events.add(k + "\t" + v); } }

    public static void main(String[] a) throws IOException {
        HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", Integer.parseInt(a[0])), 0);
        s.createContext("/", new HttpHandler() {
            @Override public void handle(HttpExchange x) throws IOException {
                byte[] in = x.getRequestBody().readAllBytes(), out = new byte[0];
                int code = 200;
                switch (x.getRequestURI().getPath()) {
                    case "/start": link = new LinkProtocol(in, new LinkProtocol.Listener() {
                        public void onState(String v) { event("state", v); }
                        public void onCode(String v) { event("code", v); }
                        public void onData(byte[] v) { event("data", new String(v)); }
                    }); break;
                    case "/connect": link.reset(); break;
                    case "/cmd": if (!link.command(in)) code = 400; break;
                    case "/status": out = link.status(); break;
                    case "/data": out = link.data(); break;
                    case "/events": synchronized (events) { out = String.join("\n", events).getBytes(); events.clear(); } break;
                    default: code = 404;
                }
                x.sendResponseHeaders(code, out.length == 0 ? -1 : out.length);
                if (out.length > 0) x.getResponseBody().write(out);
                x.close();
            }
        });
        s.start();
    }
}
