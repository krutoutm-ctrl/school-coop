package th.coopone.app;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;

/** ให้แอปอื่นอ่านไฟล์ที่แชร์ และให้กล้องเขียนรูปบิล (เฉพาะโฟลเดอร์ cache/files และเฉพาะลิงก์ที่ให้สิทธิ์) */
public class FilesProvider extends ContentProvider {
    static File dir(Context c) { File d = new File(c.getCacheDir(), "files"); d.mkdirs(); return d; }

    static Uri uri(File f) { return new Uri.Builder().scheme("content").authority("th.coopone.app.files").appendPath(f.getName()).build(); }

    private File file(Uri u) throws FileNotFoundException {
        String n = u.getLastPathSegment();
        if (n == null || n.contains("/") || n.startsWith(".")) throw new FileNotFoundException();
        return new File(dir(getContext()), n);
    }

    @Override public boolean onCreate() { return true; }

    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        return ParcelFileDescriptor.open(file(u), ParcelFileDescriptor.parseMode(mode));
    }

    @Override public Cursor query(Uri u, String[] cols, String s, String[] a, String o) {
        File f;
        try { f = file(u); } catch (FileNotFoundException e) { return null; }
        if (cols == null) cols = new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE };
        Object[] row = new Object[cols.length];
        for (int i = 0; i < cols.length; i++) row[i] = OpenableColumns.DISPLAY_NAME.equals(cols[i]) ? f.getName() : OpenableColumns.SIZE.equals(cols[i]) ? (Object) f.length() : null;
        MatrixCursor c = new MatrixCursor(cols, 1);
        c.addRow(row);
        return c;
    }

    @Override public String getType(Uri u) {
        String n = String.valueOf(u.getLastPathSegment());
        return n.endsWith(".csv") ? "text/csv" : n.endsWith(".jpg") ? "image/jpeg" : n.endsWith(".json") ? "application/json" : "application/octet-stream";
    }

    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
