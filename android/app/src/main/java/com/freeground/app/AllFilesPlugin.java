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
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayDeque;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Lets the app browse the phone's shared storage (Documents, Downloads, ...) after the user allows
 * "All files access" once. Only reads: it never writes, deletes or sends anything anywhere.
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
}
