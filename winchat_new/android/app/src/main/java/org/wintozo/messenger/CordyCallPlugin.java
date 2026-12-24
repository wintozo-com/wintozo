package org.wintozo.messenger;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** JS API для нативного приёма входящих звонков. */
@CapacitorPlugin(name = "CordyCall")
public class CordyCallPlugin extends Plugin {

    private static final int REQUEST_NOTIFICATIONS = 2002;

    @PluginMethod
    public void startWatch(PluginCall call) {
        String userId = call.getString("userId");
        if (userId == null || userId.isEmpty()) {
            call.reject("userId required");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                        getActivity(),
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        REQUEST_NOTIFICATIONS);
            }
        }
        Intent intent = new Intent(getContext(), CordyCallWatchService.class);
        intent.setAction(CordyCallWatchService.ACTION_START);
        intent.putExtra("userId", userId);
        ContextCompat.startForegroundService(getContext(), intent);
        call.resolve();
    }

    @PluginMethod
    public void stopWatch(PluginCall call) {
        Intent intent = new Intent(getContext(), CordyCallWatchService.class);
        intent.setAction(CordyCallWatchService.ACTION_STOP);
        getContext().startService(intent);
        call.resolve();
    }

    @PluginMethod
    public void setAppForeground(PluginCall call) {
        CordyCallWatchService.setAppForeground(call.getBoolean("active", false));
        call.resolve();
    }
}
