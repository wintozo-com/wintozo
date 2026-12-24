package org.wintozo.messenger;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Локальные уведомления WinChat: новые сообщения, пропущенные звонки. */
@CapacitorPlugin(name = "WinChatNotify")
public class WinChatNotifyPlugin extends Plugin {

    private static final String CHANNEL_ID = "winchat_messages";
    private static final String CHANNEL_NAME = "Сообщения WinChat";
    private static final int REQUEST_NOTIFICATIONS = 3003;

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager =
                (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        NotificationChannel existing = manager.getNotificationChannel(CHANNEL_ID);
        if (existing != null) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                CHANNEL_NAME,
                NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Новые сообщения и пропущенные звонки WinChat");
        channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        manager.createNotificationChannel(channel);
    }

    private boolean hasPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true;
        return ContextCompat.checkSelfPermission(
                getContext(),
                Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        JSObject ret = new JSObject();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !hasPermission()) {
            try {
                ActivityCompat.requestPermissions(
                        getActivity(),
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        REQUEST_NOTIFICATIONS
                );
            } catch (Exception ignored) {
                /* ниже вернём текущее состояние */
            }
        }
        ret.put("granted", hasPermission());
        call.resolve(ret);
    }

    @PluginMethod
    public void notify(PluginCall call) {
        String title = call.getString("title", "WinChat");
        String body = call.getString("body", "");
        String tag = call.getString("tag", "winchat-message");
        String chatId = call.getString("chatId");
        Integer customId = call.getInt("id");
        int id = customId != null ? customId : (tag != null ? tag.hashCode() : 1);

        ensureChannel();

        Intent open = new Intent(getContext(), MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (chatId != null && !chatId.isEmpty()) {
            open.putExtra("winchat_chat_id", chatId);
            open.putExtra("winchat_open_chat", true);
        }
        PendingIntent contentIntent = PendingIntent.getActivity(
                getContext(),
                id,
                open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification notification = new NotificationCompat.Builder(getContext(), CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_notify_chat)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setContentIntent(contentIntent)
                .setAutoCancel(true)
                .setCategory(Notification.CATEGORY_MESSAGE)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .build();

        try {
            NotificationManagerCompat.from(getContext()).notify(id, notification);
        } catch (SecurityException ignored) {
            /* пользователь запретил уведомления — молча пропускаем */
        }
        call.resolve();
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        Integer id = call.getInt("id");
        if (id != null) {
            NotificationManagerCompat.from(getContext()).cancel(id);
        }
        call.resolve();
    }
}
