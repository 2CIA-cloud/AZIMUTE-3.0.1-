package br.com.azimute.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.KeyEvent;
import androidx.core.content.ContextCompat;

public class AzimuteMediaButtonReceiver extends BroadcastReceiver {
    public static boolean isSupportedP2Key(int keyCode) {
        return keyCode == KeyEvent.KEYCODE_HEADSETHOOK
            || keyCode == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
            || keyCode == KeyEvent.KEYCODE_MEDIA_PLAY
            || keyCode == KeyEvent.KEYCODE_MEDIA_PAUSE
            || keyCode == KeyEvent.KEYCODE_MEDIA_STOP
            || keyCode == KeyEvent.KEYCODE_MEDIA_NEXT
            || keyCode == KeyEvent.KEYCODE_MEDIA_PREVIOUS
            || keyCode == KeyEvent.KEYCODE_CALL;
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        if (!Intent.ACTION_MEDIA_BUTTON.equals(intent.getAction())) return;

        KeyEvent ke = intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
        if (ke == null || !isSupportedP2Key(ke.getKeyCode())) return;

        int action = ke.getAction();
        int code = ke.getKeyCode();
        if (action == KeyEvent.ACTION_DOWN && ke.getRepeatCount() > 0) {
            if (isOrderedBroadcast()) {
                try { abortBroadcast(); } catch (Exception ignored) {}
            }
            return;
        }

        boolean handled = false;
        if (AzimuteOverlayService.isRunning()) {
            if (AzimuteOverlayService.dispatchExternalP2Key(action, code)) {
                handled = true;
            } else {
                try {
                    Intent svc = new Intent(context, AzimuteOverlayService.class);
                    svc.setAction(AzimuteOverlayService.ACTION_MEDIA_KEY);
                    svc.putExtra("az_p2_action", action);
                    svc.putExtra("az_p2_keycode", code);
                    ContextCompat.startForegroundService(context, svc);
                    handled = true;
                } catch (Exception ignored) {}
            }
        } else if (MainActivity.forwardExternalP2MediaKey(action, code)) {
            handled = true;
        } else {
            SharedPreferences sp = context.getSharedPreferences(MainActivity.NATIVE_PREFS, Context.MODE_PRIVATE);
            if (sp.getBoolean(MainActivity.KEY_OVERLAY_SESSION_ACTIVE, false)) {
                try {
                    Intent actIntent = new Intent(context, MainActivity.class);
                    actIntent.setAction("br.com.azimute.app.P2_MEDIA_KEY");
                    actIntent.putExtra("az_p2_action", action);
                    actIntent.putExtra("az_p2_keycode", code);
                    actIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                    context.startActivity(actIntent);
                    handled = true;
                } catch (Exception ignored) {}
            }
        }

        if (handled && isOrderedBroadcast()) {
            try { abortBroadcast(); } catch (Exception ignored) {}
        }
    }
}
