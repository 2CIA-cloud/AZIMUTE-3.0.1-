package br.com.azimute.app;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.accessibility.AccessibilityEvent;
import com.google.android.gms.location.FusedLocationProviderClient;
import com.google.android.gms.location.LocationServices;
import org.json.JSONObject;

public class AzimuteKeyAccessibilityService extends AccessibilityService {
    public static final String PREFS_KEY_SHORTCUT = "az_key_shortcut_v1";

    private static final long SIMULTANEOUS_WINDOW_MS = 200L;
    private static final long SHORT_PULSE_MAX_MS = 450L;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private long volUpDownAt = 0L;
    private long volDownDownAt = 0L;
    private boolean volUpPressed = false;
    private boolean volDownPressed = false;

    private boolean comboActive = false;
    private boolean comboFiredHold = false;
    private long comboDownAt = 0L;
    private int pulseCount = 0;
    private long lastActionAt = 0L;

    private volatile double capturedLat = Double.NaN;
    private volatile double capturedLng = Double.NaN;
    private volatile double capturedAcc = 20.0;
    private volatile long capturedTs = 0L;

    private FusedLocationProviderClient fusedClient;

    private final Runnable holdCheckRunnable = () -> {
        if (!comboActive || comboFiredHold) return;
        comboFiredHold = true;
        pulseCount = 0;
        handler.removeCallbacks(singlePulseRunnable);
        AzimuteShortcutsConfig cfg = AzimuteShortcutsConfig.load(getApplicationContext());
        lastActionAt = SystemClock.elapsedRealtime();
        if (cfg.volSegurarEnabled && !"none".equals(cfg.volSegurar)) {
            dispatchWithCapture(cfg.volSegurar, "vol_segurar");
        }
    };

    private final Runnable singlePulseRunnable = () -> {
        if (pulseCount == 1) {
            pulseCount = 0;
            AzimuteShortcutsConfig cfg = AzimuteShortcutsConfig.load(getApplicationContext());
            lastActionAt = SystemClock.elapsedRealtime();
            if (cfg.vol1PulsoEnabled && !"none".equals(cfg.vol1Pulso)) {
                dispatchWithCapture(cfg.vol1Pulso, "vol_1_pulso");
            }
        }
    };

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        try {
            fusedClient = LocationServices.getFusedLocationProviderClient(this);
        } catch (Throwable ignored) {}
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {}

    @Override
    public void onInterrupt() {}

    @Override
    protected boolean onKeyEvent(KeyEvent event) {
        if (event == null) return false;
        int code = event.getKeyCode();
        if (code != KeyEvent.KEYCODE_VOLUME_UP && code != KeyEvent.KEYCODE_VOLUME_DOWN) {
            return false;
        }

        long now = SystemClock.elapsedRealtime();
        int act = event.getAction();
        AzimuteShortcutsConfig cfg = AzimuteShortcutsConfig.load(getApplicationContext());

        if (act == KeyEvent.ACTION_DOWN) {
            if (event.getRepeatCount() > 0) {
                return comboActive;
            }
            if (code == KeyEvent.KEYCODE_VOLUME_UP) {
                volUpPressed = true;
                volUpDownAt = now;
            } else {
                volDownPressed = true;
                volDownDownAt = now;
            }

            if (volUpPressed && volDownPressed && Math.abs(volUpDownAt - volDownDownAt) <= SIMULTANEOUS_WINDOW_MS) {
                if (!comboActive) {
                    if (now - lastActionAt < cfg.antiRepiqueMs) {
                        return true;
                    }
                    comboActive = true;
                    comboFiredHold = false;
                    comboDownAt = now;
                    captureFixNow();
                    handler.removeCallbacks(holdCheckRunnable);
                    handler.postDelayed(holdCheckRunnable, cfg.segurarMs);
                }
                return true;
            }
            return false;
        }

        if (act == KeyEvent.ACTION_UP) {
            if (code == KeyEvent.KEYCODE_VOLUME_UP) volUpPressed = false;
            else volDownPressed = false;

            if (comboActive && !volUpPressed && !volDownPressed) {
                comboActive = false;
                handler.removeCallbacks(holdCheckRunnable);
                if (comboFiredHold) {
                    comboFiredHold = false;
                    return true;
                }
                long duration = now - comboDownAt;
                if (duration < SHORT_PULSE_MAX_MS) {
                    if (AzimuteBgMqttService.isAnoteListening()) {
                        pulseCount = 0;
                        handler.removeCallbacks(singlePulseRunnable);
                        lastActionAt = now;
                        try {
                            Intent stopAnote = new Intent(this, AzimuteBgMqttService.class);
                            stopAnote.setAction(AzimuteBgMqttService.ACTION_ANOTE_STOP);
                            startService(stopAnote);
                        } catch (Throwable ignored) {}
                        return true;
                    }
                    pulseCount++;
                    if (pulseCount == 1) {
                        handler.removeCallbacks(singlePulseRunnable);
                        handler.postDelayed(singlePulseRunnable, cfg.duploPulsoMs);
                    } else if (pulseCount >= 2) {
                        handler.removeCallbacks(singlePulseRunnable);
                        pulseCount = 0;
                        lastActionAt = now;
                        if (cfg.vol2PulsosEnabled && !"none".equals(cfg.vol2Pulsos)) {
                            dispatchWithCapture(cfg.vol2Pulsos, "vol_2_pulsos");
                        }
                    }
                }
                return true;
            }
            return comboActive;
        }
        return false;
    }

    private void captureFixNow() {
        capturedTs = System.currentTimeMillis();
        try {
            JSONObject last = AzimuteBgMqttService.getLastFixJson(this);
            if (last.has("lat") && last.has("lng")) {
                capturedLat = last.optDouble("lat", Double.NaN);
                capturedLng = last.optDouble("lng", Double.NaN);
                capturedAcc = last.optDouble("accuracy", 20.0);
            }
        } catch (Throwable ignored) {}
        try {
            if (fusedClient != null) {
                fusedClient.getLastLocation().addOnSuccessListener(loc -> {
                    if (loc != null) {
                        capturedLat = loc.getLatitude();
                        capturedLng = loc.getLongitude();
                        capturedAcc = loc.hasAccuracy() ? loc.getAccuracy() : 15.0;
                        capturedTs = System.currentTimeMillis();
                    }
                });
            }
        } catch (SecurityException | Throwable ignored) {}
    }

    private void dispatchWithCapture(String actionId, String source) {
        try {
            Intent intent = new Intent(this, AzimuteBgMqttService.class);
            intent.setAction(AzimuteBgMqttService.ACTION_TRIGGER_CATALOG_ACTION);
            intent.putExtra("action", actionId);
            intent.putExtra("source", source);
            if (!Double.isNaN(capturedLat) && !Double.isNaN(capturedLng)) {
                intent.putExtra("lat", capturedLat);
                intent.putExtra("lng", capturedLng);
                intent.putExtra("acc", capturedAcc);
                intent.putExtra("ts", capturedTs);
            }
            androidx.core.content.ContextCompat.startForegroundService(this, intent);
        } catch (Throwable ignored) {}
    }
}
