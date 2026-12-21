package com.pockitry.app;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.ViewParent;
import android.view.Window;
import android.view.WindowManager;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

@CapacitorPlugin(name = "PockitryBars")
public class PockitryBarsPlugin extends Plugin {

    private static final String CHANNEL_ID = "pockitry_alerts";
    private static final int REQ_POST_NOTIFICATIONS = 4101;
    private static Boolean lastIsDark = null;

    private void ensureNotificationChannel() {
        AlertReminderReceiver.ensureChannel(getContext());
    }

    @PluginMethod
    public void scheduleDailyCheck(PluginCall call) {
        AlertReminderReceiver.scheduleDailyAlarm(getContext());
        JSObject ret = new JSObject();
        ret.put("scheduled", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void syncPendingAlerts(PluginCall call) {
        String alertsJson = call.getString("alertsJson", "[]");
        SharedPreferences prefs = getContext().getSharedPreferences(
            AlertReminderReceiver.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        prefs.edit().putString(AlertReminderReceiver.KEY_PENDING_ALERTS, alertsJson).apply();
        AlertReminderReceiver.scheduleDailyAlarm(getContext());
        JSObject ret = new JSObject();
        ret.put("synced", true);
        call.resolve(ret);
    }

    private boolean hasNotificationPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return true;
        }
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !hasNotificationPermission()) {
            Activity activity = getActivity();
            if (activity != null) {
                ActivityCompat.requestPermissions(
                    activity,
                    new String[] { Manifest.permission.POST_NOTIFICATIONS },
                    REQ_POST_NOTIFICATIONS
                );
            }
        }
        JSObject ret = new JSObject();
        ret.put("granted", hasNotificationPermission());
        call.resolve(ret);
    }

    @PluginMethod
    public void showNotification(PluginCall call) {
        String id = call.getString("id", "alert");
        String title = call.getString("title", "Pockitry");
        String message = call.getString("message", "");

        if (!hasNotificationPermission()) {
            Activity activity = getActivity();
            if (activity != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                ActivityCompat.requestPermissions(
                    activity,
                    new String[] { Manifest.permission.POST_NOTIFICATIONS },
                    REQ_POST_NOTIFICATIONS
                );
            }
            JSObject ret = new JSObject();
            ret.put("shown", false);
            call.resolve(ret);
            return;
        }

        ensureNotificationChannel();
        Context ctx = getContext();
        Intent launchIntent = new Intent(ctx, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pendingIntent = PendingIntent.getActivity(ctx, id.hashCode(), launchIntent, flags);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification_wallet)
            .setColor(Color.parseColor("#0F766E"))
            .setContentTitle(title)
            .setContentText(message)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(message))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent);

        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(id.hashCode(), builder.build());
        }

        JSObject ret = new JSObject();
        ret.put("shown", true);
        call.resolve(ret);
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        reapplyIfSet();
    }

    @Override
    protected void handleOnConfigurationChanged(Configuration newConfig) {
        super.handleOnConfigurationChanged(newConfig);
        reapplyIfSet();
        JSObject data = new JSObject();
        data.put("isDark", (newConfig.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES);
        notifyListeners("systemThemeChanged", data);
    }

    @PluginMethod
    public void getSystemDark(PluginCall call) {
        int nightFlags = getContext().getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        JSObject ret = new JSObject();
        ret.put("isDark", nightFlags == Configuration.UI_MODE_NIGHT_YES);
        call.resolve(ret);
    }

    private void reapplyIfSet() {
        Activity activity = getActivity();
        if (activity != null && lastIsDark != null) {
            boolean dark = lastIsDark;
            activity.runOnUiThread(() -> {
                View webView = getBridge() != null ? getBridge().getWebView() : null;
                applyBars(activity, webView, dark);
            });
        }
    }

    @PluginMethod
    public void setDarkBars(PluginCall call) {
        boolean isDark = Boolean.TRUE.equals(call.getBoolean("isDark", false));
        if (lastIsDark != null && lastIsDark == isDark) {
            call.resolve();
            return;
        }
        lastIsDark = isDark;
        Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> {
                View webView = getBridge() != null ? getBridge().getWebView() : null;
                applyBars(activity, webView, isDark);
                call.resolve();
            });
        } else {
            call.resolve();
        }
    }

    @PluginMethod
    public void saveFile(PluginCall call) {
        String filename = call.getString("filename");
        String mimeType = call.getString("mimeType", "application/octet-stream");
        String base64Data = call.getString("base64Data");

        if (filename == null || filename.isEmpty() || base64Data == null) {
            call.reject("Missing filename or file data");
            return;
        }

        try {
            byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
            Uri savedUri = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = getContext().getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
                values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                values.put(MediaStore.Downloads.IS_PENDING, 1);
                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    // Fallback with generic MIME type in case device rejects custom MIME like text/csv
                    values.put(MediaStore.Downloads.MIME_TYPE, "application/octet-stream");
                    uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                }
                if (uri == null) {
                    call.reject("Could not create file in Downloads");
                    return;
                }
                try (OutputStream out = resolver.openOutputStream(uri)) {
                    if (out == null) {
                        call.reject("Could not open Downloads output stream");
                        return;
                    }
                    out.write(bytes);
                }
                ContentValues doneValues = new ContentValues();
                doneValues.put(MediaStore.Downloads.IS_PENDING, 0);
                resolver.update(uri, doneValues, null, null);
                savedUri = uri;
            } else {
                File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                if (!dir.exists()) {
                    dir.mkdirs();
                }
                File target = new File(dir, filename);
                try (FileOutputStream fos = new FileOutputStream(target)) {
                    fos.write(bytes);
                }
            }

            if (savedUri != null && hasNotificationPermission()) {
                ensureNotificationChannel();
                Context ctx = getContext();
                Intent viewIntent = new Intent(Intent.ACTION_VIEW);
                viewIntent.setDataAndType(savedUri, mimeType);
                viewIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                PendingIntent pi = PendingIntent.getActivity(
                    ctx,
                    filename.hashCode(),
                    Intent.createChooser(viewIntent, "Open " + filename),
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                    .setSmallIcon(R.drawable.ic_notification_wallet)
                    .setColor(Color.parseColor("#0F766E"))
                    .setContentTitle("Saved to Downloads")
                    .setContentText(filename)
                    .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                    .setAutoCancel(true)
                    .setContentIntent(pi);
                NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
                    nm.notify(filename.hashCode(), builder.build());
                }
            }

            JSObject ret = new JSObject();
            ret.put("saved", true);
            ret.put("filename", filename);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to save file: " + e.getMessage(), e);
        }
    }

    public static void applyBars(Activity activity, View webView, boolean isDark) {
        Window window = activity.getWindow();
        if (window == null) return;

        int bgColor = Color.parseColor(isDark ? "#090D16" : "#F6F8F7");

        window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS | WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);

        window.setBackgroundDrawable(new ColorDrawable(bgColor));
        View decor = window.getDecorView();
        decor.setBackgroundColor(bgColor);

        View content = activity.findViewById(android.R.id.content);
        if (content != null) {
            content.setBackgroundColor(bgColor);
        }

        if (webView != null) {
            webView.setBackgroundColor(bgColor);
            ViewParent parent = webView.getParent();
            while (parent instanceof View) {
                ((View) parent).setBackgroundColor(bgColor);
                parent = parent.getParent();
            }
        }

        // Disable Android 10-16 forced white translucent scrim on 3-button nav & status bar
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setStatusBarContrastEnforced(false);
            window.setNavigationBarContrastEnforced(false);
        }

        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.setNavigationBarDividerColor(Color.TRANSPARENT);
        }

        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decor);
        if (controller != null) {
            controller.setAppearanceLightStatusBars(!isDark);
            controller.setAppearanceLightNavigationBars(!isDark);
        }
    }
}
