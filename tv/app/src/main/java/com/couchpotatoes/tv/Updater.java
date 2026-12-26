package com.couchpotatoes.tv;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Keeps the app up to date. (What it shows is the site, always the latest: this is for the app
 * around it.) A new version is downloaded while the app is in use. From Android 12 on it goes in
 * by itself once the viewer leaves; before that, Android asks for an OK, the next time it opens.
 */
final class Updater {
    private static final String TAG = MainActivity.TAG;
    private static final long CHECK_MS = 30 * 60 * 1000L;
    /** Coming back to the app, asked again if the last time is older than this. */
    private static final long AGAIN_MS = 2 * 60 * 1000L;
    private static final long ASK_MS = 20 * 60 * 60 * 1000L;
    /** Android would not install without asking: the version it is about. */
    static final String MUST_ASK = "mustAsk";
    private static final String ASKED_AT = "askedAt";

    private final Activity app;
    private final SharedPreferences kept;
    private final File folder;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());

    private volatile long checkedAt;

    Updater(Activity app) {
        this.app = app;
        kept = app.getSharedPreferences("updates", 0);
        folder = new File(app.getCacheDir(), "update");
        main.postDelayed(check, 20_000); // the first pages go first
    }

    private final Runnable check = new Runnable() {
        @Override
        public void run() {
            worker.execute(Updater.this::fetch);
            main.postDelayed(this, CHECK_MS);
        }
    };

    /** The app came to the front: the moment to ask, before anything plays. */
    void opened() {
        long now = System.currentTimeMillis();
        // Leaving the app doesn't close it: coming back is when to look again.
        if (checkedAt > 0 && now - checkedAt > AGAIN_MS) worker.execute(this::fetch);
        if (!mustAsk() || now - kept.getLong(ASKED_AT, 0) < ASK_MS) return;
        worker.execute(() -> {
            File apk = ready();
            if (apk == null) return;
            kept.edit().putLong(ASKED_AT, now).apply();
            install(apk);
        });
    }

    void left() {
        if (mustAsk()) return;
        worker.execute(() -> {
            File apk = ready();
            if (apk != null) install(apk);
        });
    }

    void close() {
        main.removeCallbacksAndMessages(null);
        worker.shutdown();
    }

    private boolean mustAsk() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.S
                || kept.getInt(MUST_ASK, 0) >= BuildConfig.VERSION_CODE;
    }

    /** A version newer than this one, already here and whole. */
    private File ready() {
        File[] files = folder.listFiles();
        if (files == null) return null;
        for (File f : files) {
            String name = f.getName();
            if (!name.endsWith(".apk")) continue;
            if (Integer.parseInt(name.replace(".apk", "")) > BuildConfig.VERSION_CODE) return f;
            // Installed already.
            if (!f.delete()) Log.w(TAG, "update: could not delete " + name);
        }
        return null;
    }

    private void fetch() {
        checkedAt = System.currentTimeMillis();
        try {
            ByteArrayOutputStream text = new ByteArrayOutputStream();
            download("version.json", text);
            JSONObject latest = new JSONObject(text.toString("UTF-8"));
            int code = latest.getInt("code");
            File apk = new File(folder, code + ".apk");
            if (code <= BuildConfig.VERSION_CODE || apk.exists()) return;
            if (!folder.isDirectory() && !folder.mkdirs()) return;
            File[] old = folder.listFiles();
            if (old != null) for (File f : old) if (!f.delete()) return;

            File part = new File(folder, code + ".part");
            try (OutputStream out = new FileOutputStream(part)) {
                download("Couch-Potatoes-TV.apk", out);
            }
            if (!latest.getString("sha256").equals(sha256(part))) {
                Log.w(TAG, "update: not the file announced");
                if (!part.delete()) Log.w(TAG, "update: could not delete it");
                return;
            }
            if (part.renameTo(apk)) {
                Log.i(TAG, "update: " + code + " is here");
                main.post(() ->
                        Toast.makeText(app, R.string.update_ready, Toast.LENGTH_LONG).show());
            }
        } catch (Exception e) {
            // No connection, most likely: there is another try later.
            Log.w(TAG, "update: " + e);
        }
    }

    private static void download(String name, OutputStream to) throws IOException {
        HttpURLConnection c =
                (HttpURLConnection) new URL(BuildConfig.UPDATES + name).openConnection();
        c.setConnectTimeout(15_000);
        c.setReadTimeout(30_000);
        try {
            if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
            try (InputStream in = c.getInputStream()) {
                copy(in, to);
            }
        } finally {
            c.disconnect();
        }
    }

    private static void copy(InputStream in, OutputStream to) throws IOException {
        byte[] piece = new byte[64 * 1024];
        for (int n; (n = in.read(piece)) > 0; ) to.write(piece, 0, n);
    }

    private static String sha256(File file) throws Exception {
        MessageDigest sum = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] piece = new byte[64 * 1024];
            for (int n; (n = in.read(piece)) > 0; ) sum.update(piece, 0, n);
        }
        StringBuilder text = new StringBuilder();
        for (byte b : sum.digest()) text.append(String.format("%02x", b));
        return text.toString();
    }

    /** Android itself refuses a file that isn't signed with the same key as this app. */
    private void install(File apk) {
        PackageInstaller installer = app.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams how = new PackageInstaller.SessionParams(
                PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        how.setAppPackageName(app.getPackageName());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S)
            how.setRequireUserAction(
                    PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        try {
            int id = installer.createSession(how);
            try (PackageInstaller.Session session = installer.openSession(id)) {
                try (InputStream in = new FileInputStream(apk);
                        OutputStream out = session.openWrite("app", 0, apk.length())) {
                    copy(in, out);
                    session.fsync(out);
                }
                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S)
                    flags |= PendingIntent.FLAG_MUTABLE;
                Intent answer = new Intent(app, InstallReceiver.class);
                session.commit(
                        PendingIntent.getBroadcast(app, id, answer, flags).getIntentSender());
            }
        } catch (IOException | RuntimeException e) {
            Log.w(TAG, "update: " + e);
        }
    }
}
