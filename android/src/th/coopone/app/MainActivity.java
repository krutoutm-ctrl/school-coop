package th.coopone.app;

import android.Manifest;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.*;
import android.print.*;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.JSONObject;

/** CoopOne สำหรับ Android: เปิดเว็บแอปชุดเดียวกับเครื่องแม่จากในตัวแอป (ไม่โหลดอะไรจากอินเทอร์เน็ต) */
public class MainActivity extends Activity {
    // โดเมนที่ Google สงวนไว้ให้เนื้อหาในแอป ใช้ https เพื่อให้กล้องและฐานข้อมูลทำงาน ห้ามเปลี่ยน เพราะข้อมูลผูกกับโดเมนนี้
    private static final String HOST = "appassets.androidplatform.net", HOME = "https://" + HOST + "/index.html";
    private static final int R_FILE = 1, R_BT_ON = 2, P_CAMERA = 1, P_BT = 2, P_PHOTO = 3;

    private WebView web;
    private ValueCallback<Uri[]> fileCb;
    private Uri photo;
    private PermissionRequest camReq;
    private BleHost ble;
    private byte[] blePayload;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.addJavascriptInterface(new Bridge(), "CoopNative");
        web.loadUrl(HOME);
    }

    @Override protected void onDestroy() {
        bleStop();
        web.destroy();
        super.onDestroy();
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("!!(window.coopBack && coopBack())", new ValueCallback<String>() {
            @Override public void onReceiveValue(String v) { if (!"true".equals(v)) moveTaskToBack(true); }
        });
    }

    private void js(final String event, final String value) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                if (!isDestroyed()) web.evaluateJavascript("window.coopBle && coopBle(" + JSONObject.quote(event) + "," + JSONObject.quote(value) + ")", null);
            }
        });
    }

    private void toast(final String t) {
        runOnUiThread(new Runnable() { @Override public void run() { Toast.makeText(MainActivity.this, t, Toast.LENGTH_LONG).show(); } });
    }

    private boolean has(String p) { return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }

    // ---------- หน้าเว็บ ----------
    private class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            String scheme = u.getScheme();
            if ("blob".equals(scheme) || "data".equals(scheme)) return null;
            String path = u.getPath() == null || u.getPath().equals("/") ? "/index.html" : u.getPath();
            if (HOST.equals(u.getHost()) && !path.contains("..")) {
                try {
                    Map<String, String> h = new HashMap<String, String>();
                    h.put("Cache-Control", "no-store"); // อัปเดตแอปแล้วต้องได้ไฟล์ใหม่ทันที
                    return new WebResourceResponse(mime(path), "UTF-8", 200, "OK", h, getAssets().open("www" + path));
                } catch (IOException ignored) { }
            }
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        }

        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (HOST.equals(u.getHost())) return false;
            if ("https".equals(u.getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException ignored) { }
            return true;
        }

        // ระบบปิดตัวแสดงผลเพื่อคืนหน่วยความจำ: เปิดหน้าใหม่ ข้อมูลอยู่ในฐานข้อมูลแล้ว
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
    }

    private static String mime(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".ttf")) return "font/ttf";
        if (p.endsWith(".webmanifest")) return "application/manifest+json";
        return "application/octet-stream";
    }

    private class Chrome extends WebChromeClient {
        @Override public void onPermissionRequest(PermissionRequest r) {
            if (!HOST.equals(r.getOrigin().getHost()) || !Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) { r.deny(); return; }
            if (has(Manifest.permission.CAMERA)) grantCam(r);
            else { camReq = r; requestPermissions(new String[] { Manifest.permission.CAMERA }, P_CAMERA); }
        }

        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (fileCb != null) fileCb.onReceiveValue(null);
            fileCb = cb;
            boolean image = p.getAcceptTypes().length > 0 && p.getAcceptTypes()[0].startsWith("image/");
            if (image && !has(Manifest.permission.CAMERA)) requestPermissions(new String[] { Manifest.permission.CAMERA }, P_PHOTO);
            else pick(image);
            return true;
        }
    }

    private static void grantCam(PermissionRequest r) { r.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE }); }

    private void pick(boolean image) {
        photo = null;
        Intent get = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(image ? "image/*" : "*/*");
        Intent ch = Intent.createChooser(get, image ? "แนบรูปบิล" : "เลือกไฟล์");
        if (image && has(Manifest.permission.CAMERA)) {
            File f = new File(FilesProvider.dir(this), "bill-" + System.currentTimeMillis() + ".jpg");
            photo = FilesProvider.uri(f);
            Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, photo);
            cam.setClipData(ClipData.newRawUri("", photo));
            cam.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            ch.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[] { cam });
        }
        try { startActivityForResult(ch, R_FILE); }
        catch (ActivityNotFoundException e) { fileResult(null); }
    }

    private void fileResult(Uri u) {
        if (fileCb != null) fileCb.onReceiveValue(u == null ? null : new Uri[] { u });
        fileCb = null;
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        if (req == R_FILE) {
            Uri u = res != RESULT_OK ? null : data != null && data.getData() != null ? data.getData() : photo;
            fileResult(u);
        } else if (req == R_BT_ON) {
            if (res == RESULT_OK) bleOpen(); else js("error", "ต้องเปิดบลูทูธก่อนจึงจะเชื่อมกับเครื่องแม่ได้");
        }
    }

    @Override public void onRequestPermissionsResult(int req, String[] ps, int[] rs) {
        if (req == P_CAMERA && camReq != null) {
            if (has(Manifest.permission.CAMERA)) grantCam(camReq); else camReq.deny();
            camReq = null;
        } else if (req == P_PHOTO) pick(true);
        else if (req == P_BT) {
            if (btAllowed()) bleOpen(); else js("error", "ต้องอนุญาต \"อุปกรณ์ใกล้เคียง\" ก่อน: ตั้งค่ามือถือ > แอป > CoopOne > สิทธิ์");
        }
    }

    // ---------- บลูทูธ ----------
    private boolean btAllowed() {
        return Build.VERSION.SDK_INT < 31 || (has(Manifest.permission.BLUETOOTH_ADVERTISE) && has(Manifest.permission.BLUETOOTH_CONNECT));
    }

    private void bleOpen() {
        if (blePayload == null) return;
        if (!btAllowed()) { requestPermissions(new String[] { Manifest.permission.BLUETOOTH_ADVERTISE, Manifest.permission.BLUETOOTH_CONNECT }, P_BT); return; }
        BluetoothManager bm = (BluetoothManager) getSystemService(BLUETOOTH_SERVICE);
        BluetoothAdapter a = bm == null ? null : bm.getAdapter();
        if (a == null) { js("error", "มือถือเครื่องนี้ไม่มีบลูทูธ"); return; }
        if (!a.isEnabled()) { startActivityForResult(new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), R_BT_ON); return; }
        if (ble != null) ble.stop();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        ble = new BleHost(this, blePayload, new BleHost.Events() {
            @Override public void onState(String s) { js("state", s); }
            @Override public void onCode(String c) { js("code", c); }
            @Override public void onData(byte[] d) { js("data", new String(d, StandardCharsets.UTF_8)); }
            @Override public void onError(String m) { js("error", m); }
        });
        ble.start();
    }

    private void bleStop() {
        blePayload = null;
        if (ble != null) ble.stop();
        ble = null;
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    // ---------- คำสั่งที่หน้าเว็บเรียกได้ (window.CoopNative) ----------
    private class Bridge {
        @JavascriptInterface public void saveFile(String name, String type, String b64) {
            byte[] d = Base64.decode(b64, Base64.DEFAULT);
            if (Build.VERSION.SDK_INT < 29) { share(name, type, d); return; }
            try {
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, clean(name));
                v.put(MediaStore.MediaColumns.MIME_TYPE, type);
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/CoopOne");
                Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (u == null) throw new IOException("insert");
                try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(d); }
                toast("บันทึกแล้วที่ ดาวน์โหลด/CoopOne/" + clean(name));
            } catch (IOException | RuntimeException e) { share(name, type, d); }
        }

        @JavascriptInterface public void shareFile(String name, String type, String b64) { share(name, type, Base64.decode(b64, Base64.DEFAULT)); }

        @JavascriptInterface public void print(final String title) {
            runOnUiThread(new Runnable() { @Override public void run() { doPrint(title); } });
        }

        @JavascriptInterface public void bleStart(final String payload) {
            runOnUiThread(new Runnable() { @Override public void run() { blePayload = payload.getBytes(StandardCharsets.UTF_8); bleOpen(); } });
        }

        @JavascriptInterface public void bleStop() {
            runOnUiThread(new Runnable() { @Override public void run() { MainActivity.this.bleStop(); } });
        }
    }

    private static String clean(String n) { return n.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]", "-"); }

    private void share(String name, String type, byte[] d) {
        try {
            // เก็บไว้เฉพาะไฟล์ล่าสุดของแต่ละวัน แอปที่รับอาจยังอ่านอยู่จึงไม่ลบทันที
            File[] old = FilesProvider.dir(this).listFiles();
            if (old != null) for (File f : old) if (f.lastModified() < System.currentTimeMillis() - 86400000L) f.delete();
            File f = new File(FilesProvider.dir(this), clean(name));
            try (FileOutputStream o = new FileOutputStream(f)) { o.write(d); }
            Uri u = FilesProvider.uri(f);
            Intent i = new Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, u);
            i.setClipData(ClipData.newRawUri(name, u));
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(Intent.createChooser(i, "ส่งไฟล์ " + name));
        } catch (IOException | RuntimeException e) { toast("ส่งไฟล์ไม่สำเร็จ: " + e.getMessage()); }
    }

    private void doPrint(String title) {
        final PrintDocumentAdapter in = web.createPrintDocumentAdapter(title);
        PrintDocumentAdapter a = new PrintDocumentAdapter() {
            @Override public void onStart() { in.onStart(); }
            @Override public void onLayout(PrintAttributes o, PrintAttributes n, CancellationSignal c, LayoutResultCallback cb, Bundle x) { in.onLayout(o, n, c, cb, x); }
            @Override public void onWrite(PageRange[] p, ParcelFileDescriptor d, CancellationSignal c, WriteResultCallback cb) { in.onWrite(p, d, c, cb); }
            @Override public void onFinish() { in.onFinish(); web.evaluateJavascript("window.coopPrintDone && coopPrintDone()", null); }
        };
        ((PrintManager) getSystemService(PRINT_SERVICE)).print(title, a, new PrintAttributes.Builder()
            .setMediaSize(PrintAttributes.MediaSize.ISO_A4).setMinMargins(PrintAttributes.Margins.NO_MARGINS).build());
    }
}
