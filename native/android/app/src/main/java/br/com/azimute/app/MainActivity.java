package br.com.azimute.app;

import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {
    public static final String NATIVE_PREFS = "az_native_ui_prefs";
    public static final String KEY_IMMERSIVE = "immersive_fullscreen";
    public static final String KEY_BLOCK_NOTIFS = "block_external_notifs";

    private MediaSession pttMediaSession;
    private long lastHwPttDispatchMs = 0L;
    private int lastHwPttKeyCode = -1;
    private int lastHwPttAction = -1;
    private Integer savedInterruptionFilter = null;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AzimuteNativePlugin.class);
        super.onCreate(savedInstanceState);
        applyNativeWindowUi();
        setupExternalUriWebViewBridge();
        initPttMediaSession();
        syncExternalNotificationPolicyFromPrefs();
    }

    @Override
    public void onResume() {
        super.onResume();
        applyNativeWindowUi();
        syncExternalNotificationPolicyFromPrefs();
        if (pttMediaSession != null) {
            try {
                pttMediaSession.setActive(true);
            } catch (Exception ignored) {}
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyNativeWindowUi();
        }
    }

    @Override
    public void onDestroy() {
        restoreInterruptionFilterIfApplied();
        if (pttMediaSession != null) {
            try {
                pttMediaSession.setActive(false);
                pttMediaSession.release();
            } catch (Exception ignored) {}
            pttMediaSession = null;
        }
        super.onDestroy();
    }

    public boolean isImmersiveFullscreenEnabled() {
        SharedPreferences sp = getSharedPreferences(NATIVE_PREFS, Context.MODE_PRIVATE);
        return sp.getBoolean(KEY_IMMERSIVE, true);
    }

    public void setImmersiveFullscreenPref(boolean enabled) {
        getSharedPreferences(NATIVE_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_IMMERSIVE, enabled)
            .apply();
        runOnUiThread(this::applyNativeWindowUi);
    }

    public boolean isBlockExternalNotificationsEnabled() {
        SharedPreferences sp = getSharedPreferences(NATIVE_PREFS, Context.MODE_PRIVATE);
        return sp.getBoolean(KEY_BLOCK_NOTIFS, false);
    }

    public void setBlockExternalNotificationsPref(boolean enabled) {
        getSharedPreferences(NATIVE_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_BLOCK_NOTIFS, enabled)
            .apply();
        applyExternalNotificationPolicy(enabled);
    }

    public boolean applyExternalNotificationPolicy(boolean enable) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return false;
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null || !nm.isNotificationPolicyAccessGranted()) {
                return false;
            }
            if (enable) {
                if (savedInterruptionFilter == null) {
                    int current = nm.getCurrentInterruptionFilter();
                    if (current != NotificationManager.INTERRUPTION_FILTER_ALARMS) {
                        savedInterruptionFilter = current;
                    }
                }
                nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALARMS);
            } else {
                restoreInterruptionFilterIfApplied();
            }
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private void syncExternalNotificationPolicyFromPrefs() {
        if (isBlockExternalNotificationsEnabled()) {
            applyExternalNotificationPolicy(true);
        } else {
            restoreInterruptionFilterIfApplied();
        }
    }

    private void restoreInterruptionFilterIfApplied() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M || savedInterruptionFilter == null) return;
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && nm.isNotificationPolicyAccessGranted()) {
                nm.setInterruptionFilter(savedInterruptionFilter);
            }
        } catch (Exception ignored) {}
        savedInterruptionFilter = null;
    }

    public void applyNativeWindowUi() {
        try {
            Window window = getWindow();
            if (window == null) return;
            final int deepBlack = Color.parseColor("#010101");
            window.getDecorView().setBackgroundColor(deepBlack);
            WindowCompat.setDecorFitsSystemWindows(window, false);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
                window.setStatusBarColor(deepBlack);
                window.setNavigationBarColor(deepBlack);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                window.setNavigationBarContrastEnforced(false);
                window.setStatusBarContrastEnforced(false);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                WindowManager.LayoutParams lp = window.getAttributes();
                lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                window.setAttributes(lp);
            }

            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().setBackgroundColor(deepBlack);
            }

            WindowInsetsControllerCompat ctrl = WindowCompat.getInsetsController(window, window.getDecorView());
            if (ctrl != null) {
                ctrl.setAppearanceLightStatusBars(false);
                ctrl.setAppearanceLightNavigationBars(false);
                ctrl.setSystemBarsBehavior(
                    WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                );
                if (isImmersiveFullscreenEnabled()) {
                    ctrl.hide(WindowInsetsCompat.Type.systemBars());
                } else {
                    ctrl.show(WindowInsetsCompat.Type.systemBars());
                }
            }
        } catch (Exception ignored) {}
    }

    private void setupExternalUriWebViewBridge() {
        try {
            if (getBridge() == null || getBridge().getWebView() == null) return;
            WebView wv = getBridge().getWebView();
            wv.setBackgroundColor(Color.parseColor("#010101"));
            getBridge().setWebViewClient(new BridgeWebViewClient(getBridge()) {
                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    if (request != null && request.getUrl() != null && tryHandleExternalMapUri(request.getUrl())) {
                        return true;
                    }
                    return super.shouldOverrideUrlLoading(view, request);
                }

                @Override
                @SuppressWarnings("deprecation")
                public boolean shouldOverrideUrlLoading(WebView view, String url) {
                    if (url != null && tryHandleExternalMapUri(Uri.parse(url))) {
                        return true;
                    }
                    return super.shouldOverrideUrlLoading(view, url);
                }
            });
        } catch (Exception ignored) {}
    }

    private boolean tryHandleExternalMapUri(Uri uri) {
        if (uri == null || uri.getScheme() == null) return false;
        String scheme = uri.getScheme().toLowerCase();
        if (!"geo".equals(scheme)
            && !"google.navigation".equals(scheme)
            && !"waze".equals(scheme)
            && !"maps".equals(scheme)) {
            return false;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
            return true;
        } catch (Exception ignored) {
            return false;
        }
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