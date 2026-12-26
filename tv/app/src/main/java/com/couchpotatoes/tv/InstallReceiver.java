package com.couchpotatoes.tv;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;
import android.util.Log;

/** What Android says about an update it was given (Updater.java). */
public class InstallReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        int status = intent.getIntExtra(
                PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        Log.i(MainActivity.TAG, "update: status " + status + " "
                + intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
        if (status != PackageInstaller.STATUS_PENDING_USER_ACTION) return;
        // From now on it is asked for when the app opens, in front of the viewer.
        SharedPreferences kept = context.getSharedPreferences("updates", 0);
        kept.edit().putInt(Updater.MUST_ASK, BuildConfig.VERSION_CODE).apply();
        Intent ask = intent.getParcelableExtra(Intent.EXTRA_INTENT);
        if (ask == null) return;
        try {
            context.startActivity(ask.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (RuntimeException e) {
            Log.w(MainActivity.TAG, "update: " + e);
        }
    }
}
