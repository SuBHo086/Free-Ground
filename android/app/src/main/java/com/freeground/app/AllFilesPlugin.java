package com.freeground.app;

import android.Manifest;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayDeque;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Lets the app browse the phone's shared storage (Documents, Downloads, ...) after the user allows
 * "All files access" once. It reads files you tap. It deletes or moves a file ONLY when the user has picked it and
 * confirmed in the app's own dialog (trash / remove / restore below). It never sends anything anywhere.
 */
@CapacitorPlugin(
    name = "AllFiles",
    permissions = { @Permission(strings = { Manifest.permission.READ_EXTERNAL_STORAGE }, alias = "storage") }
)
public class AllFilesPlugin extends Plugin {

    private static final long MAX_READ = 60L * 1024 * 1024; // base64 over the bridge needs memory: keep low-end phones safe

    private boolean granted() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) return Environment.isExternalStorageManager();
        return getPermissionState("storage") == com.getcapacitor.PermissionState.GRANTED;
    }

    private File root() {
        return Environment.getExternalStorageDirectory();
    }

    /** Resolves a path and refuses anything outside shared storage (no "../" tricks). */
    private File inside(String path) throws IOException {
        File r = root().getCanonicalFile();
        File f = (path == null || path.isEmpty()) ? r : new File(path).getCanonicalFile();
        String p = f.getPath();
        if (!p.equals(r.getPath()) && !p.startsWith(r.getPath() + File.separator)) throw new IOException("Outside shared storage");
        return f;
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", granted());
        r.put("root", root().getPath());
        call.resolve(r);
    }

    @PluginMethod
    public void request(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Uri pkg = Uri.parse("package:" + getContext().getPackageName());
            Intent i = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, pkg);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                getContext().startActivity(i);
            } catch (Exception e) {
                Intent all = new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION);
                all.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(all);
            }
            call.resolve();
        } else {
            requestPermissionForAlias("storage", call, "afterRequest");
        }
    }

    @PermissionCallback
    private void afterRequest(PluginCall call) {
        call.resolve();
    }

    @PluginMethod
    public void list(PluginCall call) {
        if (!granted()) { call.reject("Access to files has not been allowed yet."); return; }
        try {
            File dir = inside(call.getString("path"));
            File[] kids = dir.listFiles();
            JSArray out = new JSArray();
            if (kids != null) {
                for (File k : kids) {
                    String n = k.getName();
                    if (n.startsWith(".")) continue;
                    JSObject o = new JSObject();
                    o.put("name", n);
                    o.put("dir", k.isDirectory());
                    o.put("size", k.length());
                    o.put("mtime", k.lastModified());
                    out.put(o);
                }
            }
            JSObject r = new JSObject();
            r.put("path", dir.getPath());
            r.put("atRoot", dir.getPath().equals(root().getCanonicalPath()));
            r.put("readable", kids != null); // Android keeps some folders (like Android/data) closed to every app
            r.put("entries", out);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("This folder could not be opened.");
        }
    }

    /** Finds every document on shared storage (files with one of the given extensions), whatever folder it is in. */
    @PluginMethod
    public void scan(PluginCall call) {
        if (!granted()) { call.reject("Access to files has not been allowed yet."); return; }
        try {
            Set<String> exts = new HashSet<>();
            JSArray wanted = call.getArray("exts");
            for (int i = 0; wanted != null && i < wanted.length(); i++) exts.add(wanted.getString(i).toLowerCase(Locale.ROOT));
            File r = root().getCanonicalFile();
            File androidDir = new File(r, "Android"); // other apps' private data: closed to every app anyway
            ArrayDeque<File> stack = new ArrayDeque<>();
            stack.push(r);
            JSArray out = new JSArray();
            int count = 0, max = 4000;
            long deadline = System.currentTimeMillis() + 25_000; // never leave a slow phone waiting forever
            boolean truncated = false;
            while (!stack.isEmpty() && !truncated) {
                File[] kids = stack.pop().listFiles();
                if (kids == null) continue;
                for (File k : kids) {
                    String n = k.getName();
                    if (n.startsWith(".")) continue;
                    if (k.isDirectory()) {
                        if (!k.equals(androidDir)) stack.push(k);
                        continue;
                    }
                    int dot = n.lastIndexOf('.');
                    if (dot < 0 || !exts.contains(n.substring(dot).toLowerCase(Locale.ROOT))) continue;
                    JSObject o = new JSObject();
                    o.put("path", k.getPath());
                    o.put("name", n);
                    o.put("size", k.length());
                    o.put("mtime", k.lastModified());
                    out.put(o);
                    if (++count >= max || System.currentTimeMillis() > deadline) { truncated = true; break; }
                }
            }
            JSObject res = new JSObject();
            res.put("files", out);
            res.put("truncated", truncated);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Documents could not be listed.");
        }
    }

    @PluginMethod
    public void read(PluginCall call) {
        if (!granted()) { call.reject("Access to files has not been allowed yet."); return; }
        try {
            File f = inside(call.getString("path"));
            if (!f.isFile()) { call.reject("This is not a file."); return; }
            if (f.length() > MAX_READ) { call.reject("This file is too big to open on this phone (over 60 MB)."); return; }
            byte[] buf = new byte[(int) f.length()];
            try (InputStream in = new FileInputStream(f)) {
                int off = 0, n;
                while (off < buf.length && (n = in.read(buf, off, buf.length - off)) > 0) off += n;
            }
            JSObject r = new JSObject();
            r.put("data", Base64.encodeToString(buf, Base64.NO_WRAP));
            call.resolve(r);
        } catch (Exception e) {
            call.reject("This file could not be read.");
        }
    }

    // ---- Trash: a hidden folder on the same storage. Moving a file there is a rename (instant, nothing copied). ----

    private File trashDir() {
        File d = new File(root(), ".FreeGroundTrash");
        d.mkdirs();
        return d;
    }

    private JSONArray readIndex() {
        File idx = new File(trashDir(), ".index.json");
        try (InputStream in = new FileInputStream(idx)) {
            byte[] b = new byte[(int) idx.length()];
            int off = 0, n;
            while (off < b.length && (n = in.read(b, off, b.length - off)) > 0) off += n;
            JSONArray all = new JSONArray(new String(b, StandardCharsets.UTF_8)), ok = new JSONArray();
            // The folder is on shared storage, so do not trust the list: an id may only name a file inside the trash.
            for (int i = 0; i < all.length(); i++) if (!all.getJSONObject(i).getString("id").contains("/")) ok.put(all.get(i));
            return ok;
        } catch (Exception e) {
            return new JSONArray(); // missing or damaged: addLost() below finds the files again
        }
    }

    /** Writes the list to a temporary file first, then swaps it in, so a crash never leaves a half-written list. */
    private void writeIndex(JSONArray a) throws IOException {
        File dir = trashDir();
        File tmp = new File(dir, ".index.tmp");
        try (FileOutputStream out = new FileOutputStream(tmp)) {
            out.write(a.toString().getBytes(StandardCharsets.UTF_8));
            out.getFD().sync();
        }
        if (!tmp.renameTo(new File(dir, ".index.json"))) {
            new File(dir, ".index.json").delete();
            if (!tmp.renameTo(new File(dir, ".index.json"))) throw new IOException("Could not update the trash list");
        }
    }

    /** The name a trashed file is stored under. It carries the real name, so the file can be recognised even without the list. */
    private String trashId(int i, String name) {
        String plain = System.currentTimeMillis() + "-" + i;
        return name.getBytes(StandardCharsets.UTF_8).length > 200 ? plain : plain + "-" + name; // Android allows 255 bytes
    }

    /** Files in the trash that the list does not know (the list was damaged or lost): add them, to be restored into Download. */
    private void addLost(JSONArray index) throws org.json.JSONException {
        Set<String> known = new HashSet<>();
        for (int i = 0; i < index.length(); i++) known.add(index.getJSONObject(i).getString("id"));
        File[] kids = trashDir().listFiles();
        if (kids == null) return;
        for (File k : kids) {
            String id = k.getName();
            if (id.startsWith(".") || !k.isFile() || known.contains(id)) continue;
            String name = id.replaceFirst("^\\d+-\\d+-", "");
            if (name.equals(id)) name = "Recovered file " + id;
            JSONObject e = new JSONObject();
            e.put("id", id); e.put("name", name); e.put("orig", new File(new File(root(), "Download"), name).getPath());
            e.put("size", k.length()); e.put("deleted", k.lastModified());
            index.put(e);
        }
    }

    private boolean inTrash(File f) {
        return f.getPath().startsWith(trashDir().getPath() + File.separator);
    }

    private JSObject failure(String path, String why) throws org.json.JSONException {
        JSObject o = new JSObject();
        o.put("path", path);
        o.put("reason", why);
        return o;
    }

    private JSArray pathsOf(PluginCall call, String key) {
        JSArray a = call.getArray(key);
        return a == null ? new JSArray() : a;
    }

    /** Moves the chosen files into the trash (restorable). Files only, never folders. */
    @PluginMethod
    public void trash(PluginCall call) {
        if (!granted()) { call.reject("Access to files has not been allowed yet."); return; }
        try {
            JSONArray index = readIndex();
            JSArray done = new JSArray(), failed = new JSArray(), moved = new JSArray();
            JSArray paths = pathsOf(call, "paths");
            java.util.List<Object[]> todo = new java.util.ArrayList<>(); // path, file, id
            for (int i = 0; i < paths.length(); i++) {
                String p = paths.getString(i);
                try {
                    File f = inside(p);
                    if (inTrash(f)) { failed.put(failure(p, "It is already in the trash.")); continue; }
                    if (!f.isFile()) { failed.put(failure(p, "It is not a file.")); continue; }
                    String id = trashId(i, f.getName());
                    JSONObject e = new JSONObject();
                    e.put("id", id); e.put("name", f.getName()); e.put("orig", f.getPath()); e.put("size", f.length()); e.put("deleted", System.currentTimeMillis());
                    index.put(e);
                    todo.add(new Object[] { p, f, id });
                } catch (Exception e) {
                    failed.put(failure(p, "It could not be moved."));
                }
            }
            // The list is written BEFORE anything moves: if the phone stops half way, nothing is in the trash unlisted.
            // An entry whose file never arrived is dropped again by trashList.
            if (!todo.isEmpty()) writeIndex(index);
            for (Object[] t : todo) {
                String p = (String) t[0], id = (String) t[2];
                if (!((File) t[1]).renameTo(new File(trashDir(), id))) { failed.put(failure(p, "Android would not let the app move it.")); continue; }
                done.put(p);
                JSObject m = new JSObject();
                m.put("path", p);
                m.put("id", id);
                moved.put(m);
            }
            JSObject r = new JSObject();
            r.put("done", done);
            r.put("failed", failed);
            r.put("moved", moved);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("The trash could not be used.");
        }
    }

    /** Deletes the chosen files for good. There is no way back from this. */
    @PluginMethod
    public void remove(PluginCall call) {
        if (!granted()) { call.reject("Access to files has not been allowed yet."); return; }
        try {
            JSArray done = new JSArray(), failed = new JSArray();
            JSArray paths = pathsOf(call, "paths");
            for (int i = 0; i < paths.length(); i++) {
                String p = paths.getString(i);
                try {
                    File f = inside(p);
                    if (inTrash(f)) { failed.put(failure(p, "Use the Trash screen for this one.")); continue; }
                    if (!f.isFile()) { failed.put(failure(p, "It is not a file.")); continue; }
                    if (f.delete()) done.put(p); else failed.put(failure(p, "Android would not let the app delete it."));
                } catch (Exception e) {
                    failed.put(failure(p, "It could not be deleted."));
                }
            }
            JSObject r = new JSObject();
            r.put("done", done);
            r.put("failed", failed);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("The files could not be deleted.");
        }
    }

    @PluginMethod
    public void trashList(PluginCall call) {
        if (!granted()) { call.reject("Access to files has not been allowed yet."); return; }
        try {
            JSONArray index = readIndex(), keep = new JSONArray();
            int listed = index.length();
            addLost(index);
            JSArray items = new JSArray();
            for (int i = 0; i < index.length(); i++) {
                JSONObject e = index.getJSONObject(i);
                if (!new File(trashDir(), e.getString("id")).isFile()) continue; // gone from the folder: forget it
                keep.put(e);
                items.put(e);
            }
            if (keep.length() != listed || index.length() != listed) writeIndex(keep);
            JSObject r = new JSObject();
            r.put("items", items);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("The trash could not be read.");
        }
    }

    /** Puts trashed files back where they were. A file that is in the way is never overwritten: the restored one gets "(restored)" added. */
    @PluginMethod
    public void restore(PluginCall call) {
        if (!granted()) { call.reject("Access to files has not been allowed yet."); return; }
        try {
            JSONArray index = readIndex(), keep = new JSONArray();
            Set<String> ids = new HashSet<>();
            JSArray want = pathsOf(call, "ids");
            for (int i = 0; i < want.length(); i++) ids.add(want.getString(i));
            JSArray done = new JSArray(), failed = new JSArray();
            for (int i = 0; i < index.length(); i++) {
                JSONObject e = index.getJSONObject(i);
                String id = e.getString("id");
                if (!ids.contains(id)) { keep.put(e); continue; }
                try {
                    File from = new File(trashDir(), id);
                    File dest = inside(e.getString("orig"));
                    File dir = dest.getParentFile();
                    if (dir != null) dir.mkdirs();
                    int n = 0;
                    String name = dest.getName();
                    int dot = name.lastIndexOf('.');
                    String base = dot > 0 ? name.substring(0, dot) : name, ext = dot > 0 ? name.substring(dot) : "";
                    while (dest.exists()) dest = new File(dir, base + " (restored" + (n++ == 0 ? "" : " " + n) + ")" + ext);
                    if (from.renameTo(dest)) done.put(id); else { keep.put(e); failed.put(failure(e.getString("name"), "It could not be put back.")); }
                } catch (Exception ex) {
                    keep.put(e);
                    failed.put(failure(e.getString("name"), "It could not be put back."));
                }
            }
            writeIndex(keep);
            JSObject r = new JSObject();
            r.put("done", done);
            r.put("failed", failed);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("The files could not be restored.");
        }
    }

    /** Deletes trashed files for good (the ones in "ids"). */
    @PluginMethod
    public void emptyTrash(PluginCall call) {
        if (!granted()) { call.reject("Access to files has not been allowed yet."); return; }
        try {
            JSONArray index = readIndex(), keep = new JSONArray();
            Set<String> ids = new HashSet<>();
            JSArray want = pathsOf(call, "ids");
            for (int i = 0; i < want.length(); i++) ids.add(want.getString(i));
            JSArray done = new JSArray(), failed = new JSArray();
            for (int i = 0; i < index.length(); i++) {
                JSONObject e = index.getJSONObject(i);
                String id = e.getString("id");
                if (!ids.contains(id)) { keep.put(e); continue; }
                File f = new File(trashDir(), id);
                if (!f.exists() || f.delete()) done.put(id); else { keep.put(e); failed.put(failure(e.getString("name"), "Android would not let the app delete it.")); }
            }
            writeIndex(keep);
            JSObject r = new JSObject();
            r.put("done", done);
            r.put("failed", failed);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("The trash could not be emptied.");
        }
    }
}
