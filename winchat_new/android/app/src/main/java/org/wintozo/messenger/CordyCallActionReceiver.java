package org.wintozo.messenger;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

/** Кнопки «Ответить» / «Сбросить» на системном экране входящего звонка. */
public class CordyCallActionReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        String action = intent.getAction();
        String callId = intent.getStringExtra(CordyCallWatchService.EXTRA_CALL_ID);
        String chatId = intent.getStringExtra(CordyCallWatchService.EXTRA_CHAT_ID);
        String caller = intent.getStringExtra(CordyCallWatchService.EXTRA_CALLER_ID);
        SharedPreferences prefs = context.getSharedPreferences("cordy_native_call", Context.MODE_PRIVATE);
        String me = prefs.getString("user_id", "");
        if (callId == null || caller == null || me.isEmpty()) {
            CordyCallWatchService.cancelIncoming(context);
            return;
        }

        if (CordyCallWatchService.ACTION_DECLINE.equals(action)) {
            CordyCallWatchService.postSignal(
                    context, "call_end", callId, chatId, me, caller, "decline");
        } else if (CordyCallWatchService.ACTION_ACCEPT.equals(action)) {
            // accepted должен прийти раньше, чем WebView начнёт отвечать на offer.
            CordyCallWatchService.postSignal(
                    context, "call_accepted", callId, chatId, me, caller, null);
            Intent open = new Intent(context, MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_CLEAR_TOP
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            open.putExtra(CordyCallWatchService.EXTRA_CALL_ID, callId);
            open.putExtra(CordyCallWatchService.EXTRA_CHAT_ID, chatId);
            open.putExtra(CordyCallWatchService.EXTRA_CALLER_ID, caller);
            context.startActivity(open);
        }
        CordyCallWatchService.cancelIncoming(context);
    }
}
