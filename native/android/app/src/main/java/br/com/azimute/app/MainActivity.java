package br.com.azimute.app;

import android.content.Intent;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private MediaSession pttMediaSession;
    private long lastHwPttDispatchMs = 0L;
    private int lastHwPttKeyCode = -1;
    private int lastHwPttAction = -1;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AzimuteNativePlugin.class);
        super.onCreate(savedInstanceState);
        initPttMediaSession();
    }

    @Override
    public void onResume() {
        super.onResume();
        if (pttMediaSession != null) {
            try {
                pttMediaSession.setActive(true);
            } catch (Exception ignored) {}
        }
    }

    @Override
    public void onDestroy() {
        if (pttMediaSession != null) {
            try {
                pttMediaSession.setActive(false);
                pttMediaSession.release();
            } catch (Exception ignored) {}
            pttMediaSession = null;
        }
        super.onDestroy();
    }

    private void initPttMediaSession() {
        try {
            pttMediaSession = new MediaSession(this, "AZIMUTE_PTT_SESSION");
            pttMediaSession.setFlags(
                MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS
            );
            PlaybackState state = new PlaybackState.Builder()
                .setActions(
                    PlaybackState.ACTION_PLAY
                        | PlaybackState.ACTION_PAUSE
                        | PlaybackState.ACTION_PLAY_PAUSE
                        | PlaybackState.ACTION_STOP
                )
                .setState(PlaybackState.STATE_PAUSED, 0L, 1.0f)
                .build();
            pttMediaSession.setPlaybackState(state);
            pttMediaSession.setCallback(new MediaSession.Callback() {
                @Override
                public boolean onMediaButtonEvent(Intent mediaButtonIntent) {
                    if (mediaButtonIntent != null) {
                        KeyEvent ke = mediaButtonIntent.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
                        if (ke != null && handleP2KeyEvent(ke)) {
                            return true;
                        }
                    }
                    return super.onMediaButtonEvent(mediaButtonIntent);
                }

                @Override
                public void onPlay() {
                    dispatchHardwarePttToJs("toggle", KeyEvent.KEYCODE_MEDIA_PLAY);
                }

                @Override
                public void onPause() {
                    dispatchHardwarePttToJs("toggle", KeyEvent.KEYCODE_MEDIA_PAUSE);
                }

                @Override
                public void onStop() {
                    dispatchHardwarePttToJs("up", KeyEvent.KEYCODE_MEDIA_STOP);
                }
            });
            pttMediaSession.setActive(true);
        } catch (Exception ignored) {}
    }

    private boolean isP2PttKeyCode(int keyCode) {
        return keyCode == KeyEvent.KEYCODE_HEADSETHOOK
            || keyCode == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
            || keyCode == KeyEvent.KEYCODE_MEDIA_PLAY
            || keyCode == KeyEvent.KEYCODE_MEDIA_PAUSE
            || keyCode == KeyEvent.KEYCODE_MEDIA_STOP;
    }

    private boolean handleP2KeyEvent(KeyEvent event) {
        if (event == null || !isP2PttKeyCode(event.getKeyCode())) return false;
        int code = event.getKeyCode();
        int action = event.getAction();
        if (action == KeyEvent.ACTION_DOWN) {
            if (event.getRepeatCount() == 0) {
                dispatchHardwarePttToJs("down", code);
            }
            return true;
        }
        if (action == KeyEvent.ACTION_UP) {
            dispatchHardwarePttToJs("up", code);
            return true;
        }
        return true;
    }

    private void dispatchHardwarePttToJs(final String type, final int keyCode) {
        long now = SystemClock.uptimeMillis();
        int actionKey = "down".equals(type) ? 1 : ("up".equals(type) ? 2 : 3);
        if (actionKey == lastHwPttAction && keyCode == lastHwPttKeyCode && (now - lastHwPttDispatchMs) < 40L) {
            return;
        }
        lastHwPttDispatchMs = now;
        lastHwPttKeyCode = keyCode;
        lastHwPttAction = actionKey;

        runOnUiThread(() -> {
            try {
                if (getBridge() == null) return;
                WebView webView = getBridge().getWebView();
                if (webView == null) return;
                String js = "window.dispatchEvent(new CustomEvent('az:hardware-ptt',{detail:{source:'android-native',type:'"
                    + type + "',keyCode:" + keyCode + "}}));";
                webView.evaluateJavascript(js, null);
            } catch (Exception ignored) {}
        });
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (handleP2KeyEvent(event)) {
            return true;
        }
        return super.dispatchKeyEvent(event);
    }
}
