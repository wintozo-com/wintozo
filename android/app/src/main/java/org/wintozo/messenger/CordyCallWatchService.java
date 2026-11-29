package org.wintozo.messenger;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;
import java.util.UUID;

/**
 * Следит за таблицей call_signals, когда приложение свёрнуто или закрыто.
 * Показывает системный входящий звонок с кнопками «Ответить» и «Сбросить».
 * Сам WebRTC остаётся в WebView: ответ просто открывает приложение и пишет
 * call_accepted, после чего JS подхватывает offer и соединяется.
 */
public class CordyCallWatchService extends Service {

    private static final String TAG = "CordyCall";

    static final String ACTION_START = "org.wintozo.messenger.CALL_WATCH_START";
    static final String ACTION_STOP = "org.wintozo.messenger.CALL_WATCH_STOP";
    static final String ACTION_ACCEPT = "org.wintozo.messenger.CALL_ACCEPT";
    static final String ACTION_DECLINE = "org.wintozo.messenger.CALL_DECLINE";

    static final String EXTRA_CALL_ID = "call_id";
    static final String EXTRA_CHAT_ID = "chat_id";
    static final String EXTRA_CALLER_ID = "caller_id";

    private static final String CALLS_REST =
            "https://aldaxgqrzargwjmmhfqp.supabase.co/rest/v1/call_signals";
    private static final String CALLS_KEY =
            "sb_publishable_UJdsiEttWw7QvoXpwCl-Vw_MIJybEFw";
    private static final String PROFILES_REST =
            "https://iksgubxxxspkjwsazrwq.supabase.co/rest/v1/profiles";
    private static final String PROFILES_KEY =
            "sb_publishable_uEwTj3pmRCCbVg4HaQFeOg_GFmVoaHl";

    private static final String CHANNEL_ID = "cordy_calls";
    private static final int SERVICE_NOTIFICATION_ID = 9101;
    private static final int INCOMING_NOTIFICATION_ID = 9102;
    private static final long POLL_MS = 2000L;
    private static final long LOOKBACK_MS = 60_000L;

    private static volatile boolean appForeground = false;
    private static volatile String activeCallId = null;
    private static final Handler main = new Handler(Looper.getMainLooper());

    private volatile boolean running = false;
    private Thread worker;
    private String userId;
    private String deviceId;
    private final Set<String> seen = new HashSet<>();
    private final java.util.Map<String, String> names = new java.util.HashMap<>();

    static void setAppForeground(boolean value) {
        appForeground = value;
    }

    static String deviceId(Context context) {
        SharedPreferences prefs = context.getSharedPreferences("cordy_native_call", MODE_PRIVATE);
        String id = prefs.getString("device_id", "");
        if (id == null || id.isEmpty()) {
            id = "native:" + UUID.randomUUID();
            prefs.edit().putString("device_id", id).apply();
        }
        return id;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        String newUserId = intent == null ? null : intent.getStringExtra("userId");
        if (newUserId != null && !newUserId.isEmpty()) {
            userId = newUserId;
            getSharedPreferences("cordy_native_call", MODE_PRIVATE)
                    .edit().putString("user_id", userId).apply();
        }
        if (userId == null || userId.isEmpty()) {
            userId = getSharedPreferences("cordy_native_call", MODE_PRIVATE)
                    .getString("user_id", "");
        }
        deviceId = deviceId(this);
        if (userId == null || userId.isEmpty()) {
            stopSelf();
            return START_NOT_STICKY;
        }
        startForeground(SERVICE_NOTIFICATION_ID, serviceNotification());
        if (!running) {
            running = true;
            worker = new Thread(this::pollLoop, "cordy-call-watch");
            worker.start();
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        if (worker != null) worker.interrupt();
        activeCallId = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void pollLoop() {
        String since = iso(System.currentTimeMillis() - LOOKBACK_MS);
        while (running) {
            try {
                String url = CALLS_REST
                        + "?to_user=eq." + enc(userId)
                        + "&created_at=gte." + enc(since)
                        + "&order=created_at.asc"
                        + "&limit=100";
                String body = get(url, CALLS_KEY);
                JSONArray rows = new JSONArray(body);
                for (int i = 0; i < rows.length(); i++) {
                    JSONObject row = rows.getJSONObject(i);
                    String created = row.optString("created_at", "");
                    if (!created.isEmpty() && created.compareTo(since) > 0) since = created;
                    String id = row.optString("id", "");
                    if (id.isEmpty() || seen.contains(id)) continue;
                    seen.add(id);
                    handle(row);
                }
            } catch (InterruptedException e) {
                break;
            } catch (Exception e) {
                Log.w(TAG, "poll failed: " + e.getMessage());
            }
            try {
                Thread.sleep(POLL_MS);
            } catch (InterruptedException e) {
                break;
            }
        }
    }

    private void handle(JSONObject row) {
        String event = row.optString("event", "");
        String callId = row.optString("call_id", "");
        String from = row.optString("from_user", "");
        if (callId.isEmpty()) return;

        if ("call_offer".equals(event)) {
            if (from.isEmpty() || from.equals(userId)) return;
            if ("otveter".equals(row.optString("role", ""))) return;
            if (callId.equals(activeCallId)) return;
            final String chatId = row.optString("chat_id", "");
            final String caller = from;
            activeCallId = callId;
            if (appForeground) {
                Log.d(TAG, "incoming offer while app is foreground — WebView handles it");
                return;
            }
            String name = names.get(caller);
            if (name == null) {
                name = loadName(caller);
                names.put(caller, name);
            }
            final String displayName = name;
            main.post(() -> showIncoming(callId, chatId, caller, displayName));
            return;
        }

        if (callId.equals(activeCallId)
                && ("call_end".equals(event) || "call_accepted".equals(event))) {
            final String id = callId;
            main.post(() -> {
                if (id.equals(activeCallId)) cancelIncoming(CordyCallWatchService.this);
            });
        }
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Входящие звонки Cordy",
                NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Звонки Cordy, даже когда приложение закрыто");
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(channel);
    }

    private Notification serviceNotification() {
        Intent open = new Intent(this, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(
                this, 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_phone_call)
                .setContentTitle("Cordy")
                .setContentText("Ожидание входящих звонков")
                .setContentIntent(pi)
                .setOngoing(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .build();
    }

    private void showIncoming(String callId, String chatId, String caller, String displayName) {
        if (appForeground) return;
        Intent fullScreen = new Intent(this, MainActivity.class);
        fullScreen.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        fullScreen.putExtra(EXTRA_CALL_ID, callId);
        fullScreen.putExtra(EXTRA_CHAT_ID, chatId);
        fullScreen.putExtra(EXTRA_CALLER_ID, caller);
        PendingIntent fullPi = PendingIntent.getActivity(
                this, 2, fullScreen, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        PendingIntent accept = actionPi(ACTION_ACCEPT, callId, chatId, caller, 3);
        PendingIntent decline = actionPi(ACTION_DECLINE, callId, chatId, caller, 4);

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_phone_call)
                .setContentTitle(displayName)
                .setContentText("Входящий голосовой звонок")
                .setContentIntent(fullPi)
                .setFullScreenIntent(fullPi, true)
                .setCategory(Notification.CATEGORY_CALL)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setOngoing(true)
                .setAutoCancel(false)
                .addAction(android.R.drawable.ic_menu_call, "Ответить", accept)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Сбросить", decline)
                .build();
        try {
            NotificationManagerCompat.from(this).notify(INCOMING_NOTIFICATION_ID, notification);
        } catch (SecurityException e) {
            // Android 13+: пользователь не дал POST_NOTIFICATIONS.
            Log.w(TAG, "incoming notification blocked: " + e.getMessage());
        }
    }

    private PendingIntent actionPi(
            String action, String callId, String chatId, String caller, int requestCode) {
        Intent intent = new Intent(this, CordyCallActionReceiver.class);
        intent.setAction(action);
        intent.putExtra(EXTRA_CALL_ID, callId);
        intent.putExtra(EXTRA_CHAT_ID, chatId);
        intent.putExtra(EXTRA_CALLER_ID, caller);
        return PendingIntent.getBroadcast(
                this, requestCode, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void cancelIncoming(Context context) {
        activeCallId = null;
        NotificationManagerCompat.from(context).cancel(INCOMING_NOTIFICATION_ID);
    }

    /** Отправить сигнал от имени нативного экрана звонка. */
    static void postSignal(
            Context context,
            String event,
            String callId,
            String chatId,
            String from,
            String to,
            String reason) {
        final String device = deviceId(context);
        new Thread(() -> {
            try {
                JSONObject body = new JSONObject();
                body.put("chat_id", chatId == null ? "" : chatId);
                body.put("event", event);
                body.put("call_id", callId);
                body.put("from_user", from);
                body.put("to_user", to);
                body.put("device_id", device);
                body.put("kind", "voice");
                body.put("role", "otveter");
                body.put("source", "native");
                body.put("sdp", JSONObject.NULL);
                body.put("candidate", JSONObject.NULL);
                body.put("reason", reason == null ? JSONObject.NULL : reason);
                post(CALLS_REST, CALLS_KEY, body.toString());
                Log.d(TAG, "native signal sent: " + event);
            } catch (Exception e) {
                Log.w(TAG, "native signal failed: " + e.getMessage());
            }
        }, "cordy-call-signal").start();
    }

    private static String loadName(String userId) {
        try {
            String url = PROFILES_REST
                    + "?id=eq." + enc(userId)
                    + "&select=nickname,username";
            JSONArray rows = new JSONArray(get(url, PROFILES_KEY));
            if (rows.length() > 0) {
                JSONObject p = rows.getJSONObject(0);
                String nickname = p.optString("nickname", "");
                if (!nickname.isEmpty()) return nickname;
                String username = p.optString("username", "");
                if (!username.isEmpty()) return "@" + username;
            }
        } catch (Exception ignored) {
            /* сеть не должна блокировать звонок */
        }
        return userId;
    }

    private static String get(String urlString, String key) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(urlString).openConnection();
        connection.setConnectTimeout(5000);
        connection.setReadTimeout(5000);
        connection.setRequestMethod("GET");
        connection.setRequestProperty("apikey", key);
        connection.setRequestProperty("Authorization", "Bearer " + key);
        connection.setRequestProperty("Accept", "application/json");
        int code = connection.getResponseCode();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                code >= 200 && code < 300 ? connection.getInputStream() : connection.getErrorStream(),
                StandardCharsets.UTF_8))) {
            StringBuilder out = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) out.append(line);
            if (code < 200 || code >= 300) throw new Exception("HTTP " + code + " " + out);
            return out.toString();
        }
    }

    private static void post(String urlString, String key, String body) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(urlString).openConnection();
        connection.setConnectTimeout(5000);
        connection.setReadTimeout(5000);
        connection.setRequestMethod("POST");
        connection.setDoOutput(true);
        connection.setRequestProperty("apikey", key);
        connection.setRequestProperty("Authorization", "Bearer " + key);
        connection.setRequestProperty("Content-Type", "application/json");
        connection.setRequestProperty("Prefer", "return=minimal");
        try (OutputStream os = connection.getOutputStream()) {
            os.write(body.getBytes(StandardCharsets.UTF_8));
        }
        int code = connection.getResponseCode();
        if (code < 200 || code >= 300) throw new Exception("HTTP " + code);
    }

    private static String enc(String value) throws Exception {
        return URLEncoder.encode(value, StandardCharsets.UTF_8.name());
    }

    private static String iso(long millis) {
        SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        format.setTimeZone(TimeZone.getTimeZone("UTC"));
        return format.format(new Date(millis));
    }
}
