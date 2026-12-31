package th.coopone.app;

import java.nio.ByteBuffer;
import java.util.Arrays;
import java.util.zip.CRC32;

/**
 * โปรโตคอลบลูทูธฝั่งมือถือ (ไม่พึ่ง Android จึงทดสอบบน JVM ได้) คู่กับ BleLink ใน app.js
 * ข้อมูลอ่านและเขียนได้หลังใส่รหัส 6 หลักถูกต้องเท่านั้น
 */
public class LinkProtocol {
    public interface Listener {
        void onState(String state);
        void onCode(String code);
        void onData(byte[] data);
    }

    static final int CHUNK = 480, MAX_IN = 4 * 1024 * 1024, MAX_TRIES = 5;
    private final java.security.SecureRandom rnd = new java.security.SecureRandom();
    private final Listener out;
    private final byte[] payload;
    private String code;
    private boolean ok, got;
    private int tries, offset, inLen;
    private byte[] in = new byte[0];

    public LinkProtocol(byte[] payload, Listener out) {
        this.payload = payload;
        this.out = out;
        newCode();
    }

    private void newCode() {
        code = String.format(java.util.Locale.ROOT, "%06d", rnd.nextInt(1000000));
        tries = 0;
        out.onCode(code);
    }

    /** เรียกเมื่อเครื่องแม่เชื่อมใหม่หรือหลุด: ต้องใส่รหัสใหม่ทุกครั้ง */
    public synchronized void reset() {
        ok = false; got = false; offset = 0; inLen = 0; in = new byte[0];
    }

    /** คืน false = คำสั่งไม่ถูกต้องหรือยังไม่ผ่านรหัส */
    public synchronized boolean command(byte[] b) {
        if (b == null || b.length == 0) return false;
        ByteBuffer v = ByteBuffer.wrap(b, 1, b.length - 1);
        if (b[0] == 'A') {
            ok = code.equals(new String(b, 1, b.length - 1, java.nio.charset.StandardCharsets.US_ASCII));
            if (ok) { tries = 0; out.onState("auth"); }
            else if (++tries >= MAX_TRIES) { newCode(); out.onState("retry"); }
            return true;
        }
        if (!ok) return false;
        if (b[0] == 'O' && b.length == 5) {
            int o = v.getInt();
            if (o < 0 || o > payload.length) return false;
            offset = o;
            return true;
        }
        if (b[0] == 'P' && b.length > 5) {
            int o = v.getInt(), n = b.length - 5;
            if (o == 0) { inLen = 0; got = false; }
            if (o != inLen || o + n > MAX_IN) return false;
            if (in.length < o + n) in = Arrays.copyOf(in, Math.max(o + n, in.length * 2));
            System.arraycopy(b, 5, in, o, n);
            inLen = o + n;
            return true;
        }
        if (b[0] == 'E' && b.length == 9) {
            int len = v.getInt(), crc = v.getInt();
            got = len == inLen && crc == crc(in, inLen);
            if (got) out.onData(Arrays.copyOf(in, inLen));
            inLen = 0;
            return true;
        }
        return false;
    }

    public synchronized byte[] status() {
        ByteBuffer b = ByteBuffer.allocate(11);
        b.put((byte) 1).put((byte) (ok ? 1 : 0));
        b.putInt(ok ? payload.length : 0).putInt(ok ? crc(payload, payload.length) : 0);
        b.put((byte) (got ? 1 : 0));
        return b.array();
    }

    public synchronized byte[] data() {
        if (!ok) return new byte[0];
        return Arrays.copyOfRange(payload, offset, Math.min(payload.length, offset + CHUNK));
    }

    private static int crc(byte[] b, int n) {
        CRC32 c = new CRC32();
        c.update(b, 0, n);
        return (int) c.getValue();
    }
}
