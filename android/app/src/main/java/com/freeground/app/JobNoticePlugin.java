package com.freeground.app;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** "Your files are ready", shown by the phone itself when a job ends while another app is open. Nothing goes over the internet. */
@CapacitorPlugin(name = "JobNotice", permissions = { @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notices") })
public class JobNoticePlugin extends Plugin {

    private static final String CHANNEL = "jobs";
    private static final int ID = 1; // always the same one: a new notice replaces the old

    private void answer(PluginCall call) {
        JSObject r = new JSObject();
        r.put("allowed", NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
        call.resolve(r);
    }

    @PluginMethod
    public void allowed(PluginCall call) {
        answer(call);
    }

    /** Asks for permission (Android 13 and newer; older phones allow notifications from the start). */
    @PluginMethod
    public void ask(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && getPermissionState("notices") != PermissionState.GRANTED) {
            requestPermissionForAlias("notices", call, "asked");
        } else {
            answer(call);
        }
    }

    @PermissionCallback
    private void asked(PluginCall call) {
        answer(call);
    }

    @PluginMethod
    public void show(PluginCall call) {
        NotificationManagerCompat nm = NotificationManagerCompat.from(getContext());
        if (!nm.areNotificationsEnabled()) { call.resolve(); return; }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Finished jobs", NotificationManager.IMPORTANCE_DEFAULT));
        }
        String text = call.getString("text", "");
        // MainActivity is singleTask, so this brings back the app as it was left: on the result.
        PendingIntent open = PendingIntent.getActivity(getContext(), 0, new Intent(getContext(), MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        try {
            nm.notify(ID, new NotificationCompat.Builder(getContext(), CHANNEL)
                .setSmallIcon(R.drawable.ic_notice)
                .setColor(0xFF534AB7)
                .setContentTitle(call.getString("title", ""))
                .setContentText(text.replace("\n", " · "))
                .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
                .setContentIntent(open)
                .setAutoCancel(true)
                .build());
        } catch (SecurityException e) {
            // Permission taken away in this very moment: no notice, the result is still in the app.
        }
        call.resolve();
    }

    /** Back in the app: the notice has done its work. */
    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        NotificationManagerCompat.from(getContext()).cancel(ID);
    }
}
