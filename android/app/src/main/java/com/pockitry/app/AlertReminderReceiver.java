package com.pockitry.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.util.Calendar;
import org.json.JSONArray;
import org.json.JSONObject;

public class AlertReminderReceiver extends BroadcastReceiver {

    public static final String PREFS_NAME = "pockitry_notif_prefs";
    public static final String KEY_PENDING_ALERTS = "pending_alerts_json";
    public static final String KEY_LAST_REMINDER_DAY = "last_reminder_day";
    public static final String ACTION_DAILY_CHECK = "com.pockitry.app.ACTION_DAILY_ALERT_CHECK";
    public static final String CHANNEL_ID = "pockitry_alerts";
    private static final int ALARM_REQUEST_CODE = 4201;

    public static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && nm.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Pockitry Alerts & Summaries",
                    NotificationManager.IMPORTANCE_HIGH
                );
                channel.setDescription("Budget alerts, savings goal updates, and daily reminders");
                channel.enableVibration(true);
                nm.createNotificationChannel(channel);
            }
        }
    }

    public static void scheduleDailyAlarm(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        Intent intent = new Intent(ctx, AlertReminderReceiver.class);
        intent.setAction(ACTION_DAILY_CHECK);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getBroadcast(ctx, ALARM_REQUEST_CODE, intent, flags);

        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, 9);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (cal.getTimeInMillis() <= System.currentTimeMillis()) {
            cal.add(Calendar.DAY_OF_YEAR, 1);
        }

        am.setInexactRepeating(
            AlarmManager.RTC_WAKEUP,
            cal.getTimeInMillis(),
            AlarmManager.INTERVAL_DAY,
            pi
        );
    }

    private boolean canNotify(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return true;
        }
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)) {
            scheduleDailyAlarm(context);
            return;
        }

        if (!canNotify(context)) return;

        ensureChannel(context);
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);

        Calendar today = Calendar.getInstance();
        String todayKey = today.get(Calendar.YEAR) + "-" + (today.get(Calendar.MONTH) + 1) + "-" + today.get(Calendar.DAY_OF_MONTH);
        String lastDay = prefs.getString(KEY_LAST_REMINDER_DAY, "");
        if (todayKey.equals(lastDay)) {
            return;
        }

        String alertsJson = prefs.getString(KEY_PENDING_ALERTS, "[]");
        String notifTitle = "Pockitry Daily Check";
        String notifMessage = "Take a moment to log today's expenses and check your plan.";
        String notifTag = "daily-" + todayKey;

        try {
            JSONArray arr = new JSONArray(alertsJson);
            if (arr.length() > 0) {
                JSONObject first = arr.getJSONObject(0);
                notifTitle = first.optString("title", notifTitle);
                notifMessage = first.optString("message", notifMessage);
                notifTag = first.optString("id", notifTag);
            }
        } catch (Exception ignored) {
            // Fall back to gentle daily reminder
        }

        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
            context,
            notifTag.hashCode(),
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification_wallet)
            .setColor(Color.parseColor("#0F766E"))
            .setContentTitle(notifTitle)
            .setContentText(notifMessage)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(notifMessage))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(contentIntent);

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(notifTag.hashCode(), builder.build());
            prefs.edit().putString(KEY_LAST_REMINDER_DAY, todayKey).apply();
        }
    }
}
