package org.wintozo.messenger;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;

public class MainActivity extends BridgeActivity {

    private static final int REQUEST_CODE_PERMISSIONS = 1001;
    /** Если JS не ответил за это время, back работает обычным образом. */
    private static final long BACK_BRIDGE_TIMEOUT_MS = 350L;
    private static final String[] REQUIRED_PERMISSIONS = {
        Manifest.permission.RECORD_AUDIO,
        Manifest.permission.CAMERA,
        Manifest.permission.MODIFY_AUDIO_SETTINGS
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Локальный плагин OTA (скачивание APK + системный установщик).
        registerPlugin(WinChatOtaPlugin.class);
        registerPlugin(WinChatStoragePlugin.class);
        registerPlugin(CordyCallPlugin.class);
        super.onCreate(savedInstanceState);

        // Сразу создаём DCIM/WinChat/Photos, DCIM/WinChat/Video
        // и /winchat/account_settings/ — ещё до первого входа в чат.
        try {
            WinChatStoragePlugin.ensureFoldersStatic(this);
            // /sdcard/WinChat/oobe/files/media — превью звонков.
            WinChatStoragePlugin.ensureOobeFoldersStatic(this);
        } catch (Exception ignored) {
            // Папки будут созданы при первом сохранении.
        }

        checkAndRequestPermissions();
    }

    private void checkAndRequestPermissions() {
        List<String> required = new ArrayList<>();
        for (String permission : REQUIRED_PERMISSIONS) required.add(permission);
        // Android 13+: без этого системный экран входящего звонка не появится.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            required.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        // На Android 9 и ниже запись в общую галерею и /sdcard/WinChat требует runtime-разрешения.
        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.Q) {
            required.add(Manifest.permission.WRITE_EXTERNAL_STORAGE);
        }

        boolean permissionsGranted = true;
        for (String permission : required) {
            if (ContextCompat.checkSelfPermission(this, permission) != PackageManager.PERMISSION_GRANTED) {
                permissionsGranted = false;
                break;
            }
        }
        if (!permissionsGranted) {
            ActivityCompat.requestPermissions(
                this,
                required.toArray(new String[0]),
                REQUEST_CODE_PERMISSIONS
            );
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        // Capacitor WebView сам обработает последующие getUserMedia запросы
    }

    @Override
    public void onResume() {
        super.onResume();
        // Пока приложение на экране, входящий звонок рисует WebView —
        // нативный сервис не должен показывать дублирующее уведомление.
        CordyCallWatchService.setAppForeground(true);
    }

    @Override
    public void onPause() {
        CordyCallWatchService.setAppForeground(false);
        super.onPause();
    }

    /* ------------------------------------------------------------
       Аппаратная кнопка «Назад».

       Сначала событие уходит в JS: оверлеи и настройки могут закрыться
       сами. Если никто не вызвал preventDefault — закрываем экран
       стандартным способом. Так мы не добавляем @capacitor/app и не
       трогаем package.json.
       ------------------------------------------------------------ */

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (!dispatchBackToWeb()) {
            performDefaultBack();
        }
    }

    @SuppressWarnings("deprecation")
    private void performDefaultBack() {
        super.onBackPressed();
    }

    private boolean dispatchBackToWeb() {
        if (bridge == null || bridge.getWebView() == null) return false;

        WebView webView = bridge.getWebView();
        AtomicBoolean resolved = new AtomicBoolean(false);
        Handler handler = new Handler(Looper.getMainLooper());
        Runnable fallback = () -> {
            if (resolved.compareAndSet(false, true)) performDefaultBack();
        };

        handler.postDelayed(fallback, BACK_BRIDGE_TIMEOUT_MS);

        String js =
            "(function(){" +
            "var e=new CustomEvent('cordy:androidback',{cancelable:true});" +
            "window.dispatchEvent(e);" +
            "return e.defaultPrevented?'true':'false';" +
            "})()";

        try {
            webView.evaluateJavascript(js, value -> {
                if (resolved.compareAndSet(false, true)) {
                    handler.removeCallbacks(fallback);
                    // WebView возвращает JSON-строку: "\"true\"" или "true".
                    boolean handled = value != null && value.replace("\"", "").contains("true");
                    if (!handled) performDefaultBack();
                }
            });
            return true;
        } catch (Exception e) {
            if (resolved.compareAndSet(false, true)) {
                handler.removeCallbacks(fallback);
                return false;
            }
            return true;
        }
    }
}
