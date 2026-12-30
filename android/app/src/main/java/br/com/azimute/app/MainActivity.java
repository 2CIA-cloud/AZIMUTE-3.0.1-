package br.com.azimute.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.List;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.KeyEvent;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {
    public static final String NATIVE_PREFS = "az_native_ui_prefs";
    public static final String KEY_IMMERSIVE = "immersive_fullscreen";
    public static final String KEY_BLOCK_NOTIFS = "block_external_notifs";
    public static final String KEY_RECORDING_DND = "recording_dnd_active";
    public static final String KEY_SAVED_FILTER = "saved_interruption_filter";
    public static final String KEY_OVERLAY_SESSION_ACTIVE = "overlay_session_active";

    private static volatile WeakReference<MainActivity> activeInstance = new WeakReference<>(null);
    private static volatile String pendingIncomingPackUri = "";
    private static volatile String pendingEditQuickPinId = "";
    private static volatile String pendingTriggerAction = "";

    public static String consumePendingIncomingPackUri() {
        String uri = pendingIncomingPackUri;
        pendingIncomingPackUri = "";
        return uri != null ? uri : "";
    }

    public static String consumePendingEditQuickPinId() {
        String id = pendingEditQuickPinId;
        pendingEditQuickPinId = "";
        return id != null ? id : "";
    }

    public static String consumePendingTriggerAction() {
        String act = pendingTriggerAction;
        pendingTriggerAction = "";
        return act != null ? act : "";
    }
    private MediaSession pttMediaSession;
    private AudioManager pttAudioManager;
    private AudioFocusRequest pttAudioFocusRequest;
    private volatile boolean p2AudioArmed = false;
    private OnBackPressedCallback azBackCallback;
    private BroadcastReceiver watchAlertReceiver;
    private BroadcastReceiver nativeQthReceiver;
    private BroadcastReceiver shake3xReceiver;
    private BroadcastReceiver bgGpsFixReceiver;
    private long lastHwPttDispatchMs = 0L;
    private int lastHwPttKeyCode = -1;
    private int lastHwPttAction = -1;

    private static final String DEFAULT_BROKER_HOST = "gff110ff.aka.us-east-1.emqxsl.com";
    private static final int DEFAULT_BROKER_PORT = 8883;
    private static final String DEFAULT_BROKER_USER = "azimute_op";
    private static final String DEFAULT_BROKER_PASS = "BLACKLIST1";

    private volatile boolean overlaySessionActive = false;
    private volatile String overlayRoomCode = "";
    private volatile String overlaySecretKey = "";
    private volatile String overlayUid = "";
    private volatile String overlayQra = "OPERADOR";
    private volatile String overlayBrokerHost = DEFAULT_BROKER_HOST;
    private volatile int overlayBrokerPort = DEFAULT_BROKER_PORT;
    private volatile String overlayBrokerUser = DEFAULT_BROKER_USER;
    private volatile String overlayBrokerPass = DEFAULT_BROKER_PASS;
    private volatile String overlayTenantPrefix = "azimute/v3";
    private volatile String overlayColorId = "ouro";
    private volatile String overlayStatus = "EM PATRULHA";
    private volatile String overlayShape = "triangulo";
    private volatile String overlayCrewRole = "";
    private volatile String overlaySubroomId = "geral";
    private volatile String overlaySubroomName = "GERAL";
    private volatile boolean overlayEmergency = false;
    private volatile double overlayLat = Double.NaN;
    private volatile double overlayLng = Double.NaN;
    private volatile boolean overlayAutoStarted = false;
    private volatile boolean manualPilotOverlayActive = false;
    private volatile int lastCssInsetTop = 0;
    private volatile int lastCssInsetRight = 0;
    private volatile int lastCssInsetBottom = 0;
    private volatile int lastCssInsetLeft = 0;
    private PermissionRequest pendingWebPermissionRequest;
    private ActivityResultLauncher<String[]> webPermissionLauncher;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        activeInstance = new WeakReference<>(this);
        initWebPermissionLauncher();
        registerPlugin(AzimuteNativePlugin.class);
        super.onCreate(savedInstanceState);
        applyNativeWindowUi();
        setupExternalUriWebViewBridge();
        initPttMediaSession();
        initBackNavigationCallback();
        syncExternalNotificationPolicyFromPrefs();
        initWatchSafetyReceiver();
        handleWatchIntentExtras(getIntent());
    }

    @Override
    public void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleWatchIntentExtras(intent);
    }

    @Override
    public void onStart() {
        super.onStart();
        if (overlayAutoStarted && !manualPilotOverlayActive && AzimuteOverlayService.isRunning()) {
            try {
                Intent stopSvc = new Intent(this, AzimuteOverlayService.class);
                stopSvc.setAction(AzimuteOverlayService.ACTION_STOP);
                startService(stopSvc);
            } catch (Exception ignored) {}
            overlayAutoStarted = false;
        }
        if (overlaySessionActive && !overlayRoomCode.isEmpty() && hasLocationPermission()) {
            try {
                if (AzimuteBgMqttService.isRunning()) {
                    Intent fgInt = new Intent(this, AzimuteBgMqttService.class);
                    fgInt.setAction(AzimuteBgMqttService.ACTION_SET_APP_STATE);
                    fgInt.putExtra("inForeground", true);
                    startService(fgInt);
                } else {
                    ContextCompat.startForegroundService(this, buildBgMqttIntent(AzimuteBgMqttService.ACTION_START, true));
                }
            } catch (Exception ignored) {}
            if (AzimuteBgMqttService.getLatestFixTs() > 0L
                && !Double.isNaN(AzimuteBgMqttService.getLatestLat())
                && !Double.isNaN(AzimuteBgMqttService.getLatestLng())) {
                dispatchBgGpsFixToJs(
                    AzimuteBgMqttService.getLatestLat(),
                    AzimuteBgMqttService.getLatestLng(),
                    AzimuteBgMqttService.getLatestAcc(),
                    AzimuteBgMqttService.getLatestFixTs()
                );
            }
        }
    }

    @Override
    public void onStop() {
        super.onStop();
        boolean canOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this);
        if (!isChangingConfigurations()
            && overlaySessionActive
            && !overlayRoomCode.isEmpty()) {
            if (canOverlay && !AzimuteOverlayService.isRunning()) {
                try {
                    Intent svc = new Intent(this, AzimuteOverlayService.class);
                    svc.setAction(AzimuteOverlayService.ACTION_START);
                    svc.putExtra("roomCode", overlayRoomCode);
                    svc.putExtra("secretKey", overlaySecretKey.isEmpty() ? overlayRoomCode : overlaySecretKey);
                    svc.putExtra("uid", overlayUid);
                    svc.putExtra("qra", overlayQra);
                    svc.putExtra("brokerHost", overlayBrokerHost);
                    svc.putExtra("brokerPort", overlayBrokerPort);
                    svc.putExtra("brokerUser", overlayBrokerUser);
                    svc.putExtra("brokerPass", overlayBrokerPass);
                    svc.putExtra("tenantPrefix", overlayTenantPrefix);
                    if (!Double.isNaN(overlayLat) && !Double.isNaN(overlayLng)) {
                        svc.putExtra("lat", overlayLat);
                        svc.putExtra("lng", overlayLng);
                    }
                    ContextCompat.startForegroundService(this, svc);
                    overlayAutoStarted = true;
                } catch (Exception ignored) {}
            }
            if (hasLocationPermission()) {
                try {
                    if (AzimuteBgMqttService.isRunning()) {
                        Intent bgState = new Intent(this, AzimuteBgMqttService.class);
                        bgState.setAction(AzimuteBgMqttService.ACTION_SET_APP_STATE);
                        bgState.putExtra("inForeground", false);
                        startService(bgState);
                    } else {
                        ContextCompat.startForegroundService(this, buildBgMqttIntent(AzimuteBgMqttService.ACTION_START, false));
                    }
                } catch (Exception ignored) {}
            }
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        activeInstance = new WeakReference<>(this);
        applyNativeWindowUi();
        syncExternalNotificationPolicyFromPrefs();
        if (pttMediaSession != null) {
            try {
                pttMediaSession.setActive(true);
            } catch (Exception ignored) {}
        }
        if (overlaySessionActive) {
            armP2AudioFocusAndSession();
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
        if (watchAlertReceiver != null) {
            try {
                unregisterReceiver(watchAlertReceiver);
            } catch (Exception ignored) {}
            watchAlertReceiver = null;
        }
        if (nativeQthReceiver != null) {
            try {
                unregisterReceiver(nativeQthReceiver);
            } catch (Exception ignored) {}
            nativeQthReceiver = null;
        }
        if (shake3xReceiver != null) {
            try {
                unregisterReceiver(shake3xReceiver);
            } catch (Exception ignored) {}
            shake3xReceiver = null;
        }
        if (bgGpsFixReceiver != null) {
            try {
                unregisterReceiver(bgGpsFixReceiver);
            } catch (Exception ignored) {}
            bgGpsFixReceiver = null;
        }
        getSharedPreferences(NATIVE_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_RECORDING_DND, false)
            .apply();
        restoreInterruptionFilterIfApplied();
        releaseP2AudioFocus();
        if (pendingWebPermissionRequest != null) {
            try { pendingWebPermissionRequest.deny(); } catch (Exception ignored) {}
            pendingWebPermissionRequest = null;
        }
        MainActivity curRef = activeInstance != null ? activeInstance.get() : null;
        if (curRef == this) activeInstance = new WeakReference<>(null);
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

    private boolean hasLocationPermission() {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    public String getBackgroundReadinessJson() {
        try {
            boolean fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
            boolean coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
            boolean bgLoc = Build.VERSION.SDK_INT < Build.VERSION_CODES.Q
                || ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED;
            boolean postNotif = Build.VERSION.SDK_INT < 33
                || ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
            boolean ignoringBattery = true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                ignoringBattery = pm != null && pm.isIgnoringBatteryOptimizations(getPackageName());
            }
            boolean exactAlarm = true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
                exactAlarm = am != null && am.canScheduleExactAlarms();
            }
            boolean gpsSystemEnabled = false;
            try {
                android.location.LocationManager lm = (android.location.LocationManager) getSystemService(Context.LOCATION_SERVICE);
                if (lm != null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        gpsSystemEnabled = lm.isLocationEnabled();
                    } else {
                        gpsSystemEnabled = lm.isProviderEnabled(android.location.LocationManager.GPS_PROVIDER)
                            || lm.isProviderEnabled(android.location.LocationManager.NETWORK_PROVIDER);
                    }
                }
            } catch (Throwable ignored) {}
            boolean hasCamera = ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
            boolean hasMicrophone = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
            org.json.JSONObject obj = new org.json.JSONObject();
            obj.put("hasFineLocation", fine);
            obj.put("hasCoarseLocation", coarse);
            obj.put("hasBackgroundLocation", bgLoc);
            obj.put("hasPostNotifications", postNotif);
            obj.put("ignoringBattery", ignoringBattery);
            obj.put("isIgnoringBatteryOptimizations", ignoringBattery);
            obj.put("canScheduleExactAlarms", exactAlarm);
            obj.put("gpsSystemEnabled", gpsSystemEnabled);
            obj.put("hasCamera", hasCamera);
            obj.put("hasMicrophone", hasMicrophone);
            obj.put("serviceRunning", AzimuteBgMqttService.isRunning());
            obj.put("webSocketReady", AzimuteBgMqttService.isWebSocketReady());
            obj.put("isOffline", AzimuteBgMqttService.isOfflineState());
            obj.put("pendingQueueCount", AzimuteBgMqttService.getPendingQueueCount());
            obj.put("lastFixTs", AzimuteBgMqttService.getLatestFixTs());
            obj.put("activeProvider", AzimuteBgMqttService.getActiveProvider());
            return obj.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    public boolean requestBatteryExemption() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null && pm.isIgnoringBatteryOptimizations(getPackageName())) return true;
            Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
            intent.setData(Uri.parse("package:" + getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
            return true;
        } catch (Exception e) {
            try {
                Intent fb = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                fb.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(fb);
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }
    }

    public boolean requestBackgroundLocationSettings() {
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.parse("package:" + getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    public boolean openNotificationSettings() {
        try {
            Intent intent = new Intent();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                intent.setAction(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
            } else {
                intent.setAction(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.parse("package:" + getPackageName()));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
            return true;
        } catch (Exception ignored) {
            return requestBackgroundLocationSettings();
        }
    }

    public boolean openLocationSourceSettings() {
        try {
            Intent intent = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    public boolean openExactAlarmSettings() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                intent.setData(Uri.parse("package:" + getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
                return true;
            }
            return true;
        } catch (Exception ignored) {
            return requestBackgroundLocationSettings();
        }
    }

    public boolean requestRuntimePermForDiag(String permKey) {
        try {
            if ("fine_location".equals(permKey)) {
                androidx.core.app.ActivityCompat.requestPermissions(this, new String[]{ Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }, 4101);
                return true;
            }
            if ("camera".equals(permKey)) {
                androidx.core.app.ActivityCompat.requestPermissions(this, new String[]{ Manifest.permission.CAMERA }, 4102);
                return true;
            }
            if ("microphone".equals(permKey)) {
                androidx.core.app.ActivityCompat.requestPermissions(this, new String[]{ Manifest.permission.RECORD_AUDIO }, 4103);
                return true;
            }
            if ("notifications".equals(permKey) && Build.VERSION.SDK_INT >= 33) {
                androidx.core.app.ActivityCompat.requestPermissions(this, new String[]{ Manifest.permission.POST_NOTIFICATIONS }, 4104);
                return true;
            }
        } catch (Exception ignored) {}
        return requestBackgroundLocationSettings();
    }

    public void notifyWebSocketReady(boolean ready) {
        try {
            if (!AzimuteBgMqttService.isRunning()) return;
            Intent wsInt = new Intent(this, AzimuteBgMqttService.class);
            wsInt.setAction(AzimuteBgMqttService.ACTION_WS_STATE);
            wsInt.putExtra(AzimuteBgMqttService.EXTRA_WS_READY, ready);
            startService(wsInt);
        } catch (Exception ignored) {}
    }

    private Intent buildBgMqttIntent(String action, boolean inForeground) {
        Intent bgSvc = new Intent(this, AzimuteBgMqttService.class);
        bgSvc.setAction(action);
        bgSvc.putExtra("inForeground", inForeground);
        bgSvc.putExtra("roomCode", overlayRoomCode);
        bgSvc.putExtra("secretKey", overlaySecretKey.isEmpty() ? overlayRoomCode : overlaySecretKey);
        bgSvc.putExtra("uid", overlayUid);
        bgSvc.putExtra("qra", overlayQra);
        bgSvc.putExtra("colorId", overlayColorId);
        bgSvc.putExtra("status", overlayStatus);
        bgSvc.putExtra("shape", overlayShape);
        bgSvc.putExtra("crewRole", overlayCrewRole);
        bgSvc.putExtra("subroomId", overlaySubroomId);
        bgSvc.putExtra("subroomName", overlaySubroomName);
        bgSvc.putExtra("emergency", overlayEmergency);
        bgSvc.putExtra("brokerHost", overlayBrokerHost);
        bgSvc.putExtra("brokerPort", overlayBrokerPort);
        bgSvc.putExtra("brokerUser", overlayBrokerUser);
        bgSvc.putExtra("brokerPass", overlayBrokerPass);
        bgSvc.putExtra("tenantPrefix", overlayTenantPrefix);
        return bgSvc;
    }

    public void setOverlaySessionState(
        boolean active,
        String room,
        String secretKey,
        String uid,
        String qra,
        String brokerHost,
        int brokerPort,
        String brokerUser,
        String brokerPass,
        String tenantPrefix,
        double lat,
        double lng,
        String colorId,
        String status,
        String shape,
        String crewRole,
        String subroomId,
        String subroomName,
        boolean emergency
    ) {
        this.overlaySessionActive = active && room != null && !room.trim().isEmpty();
        this.overlayRoomCode = room != null ? room.trim() : "";
        this.overlaySecretKey = (secretKey != null && !secretKey.trim().isEmpty()) ? secretKey.trim() : this.overlayRoomCode;
        this.overlayUid = uid != null ? uid.trim() : "";
        this.overlayQra = (qra != null && !qra.trim().isEmpty()) ? qra.trim() : "OPERADOR";
        this.overlayColorId = (colorId != null && !colorId.trim().isEmpty()) ? colorId.trim() : "ouro";
        this.overlayStatus = (status != null && !status.trim().isEmpty()) ? status.trim() : "EM PATRULHA";
        this.overlayShape = (shape != null && !shape.trim().isEmpty()) ? shape.trim() : "triangulo";
        this.overlayCrewRole = crewRole != null ? crewRole.trim() : "";
        this.overlaySubroomId = (subroomId != null && !subroomId.trim().isEmpty()) ? subroomId.trim() : "geral";
        this.overlaySubroomName = (subroomName != null && !subroomName.trim().isEmpty()) ? subroomName.trim() : "GERAL";
        this.overlayEmergency = emergency;
        String cleanHost = brokerHost != null ? brokerHost.trim() : "";
        this.overlayBrokerHost = (!cleanHost.isEmpty() && !"broker.emqx.io".equalsIgnoreCase(cleanHost))
            ? cleanHost
            : DEFAULT_BROKER_HOST;
        this.overlayBrokerPort = brokerPort > 0 ? brokerPort : DEFAULT_BROKER_PORT;
        String cleanUser = brokerUser != null ? brokerUser.trim() : "";
        this.overlayBrokerUser = !cleanUser.isEmpty() ? cleanUser : DEFAULT_BROKER_USER;
        this.overlayBrokerPass = (brokerPass != null && !brokerPass.isEmpty())
            ? brokerPass
            : (DEFAULT_BROKER_USER.equals(this.overlayBrokerUser) ? DEFAULT_BROKER_PASS : "");
        this.overlayTenantPrefix = (tenantPrefix != null && !tenantPrefix.trim().isEmpty()) ? tenantPrefix.trim() : "azimute/v3";
        this.overlayLat = lat;
        this.overlayLng = lng;
        getSharedPreferences(NATIVE_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_OVERLAY_SESSION_ACTIVE, this.overlaySessionActive)
            .apply();
        if (this.overlaySessionActive) {
            armP2AudioFocusAndSession();
            if (hasLocationPermission()) {
                try {
                    ContextCompat.startForegroundService(this, buildBgMqttIntent(AzimuteBgMqttService.ACTION_START, true));
                } catch (Exception ignored) {}
            }
        } else {
            releaseP2AudioFocus();
        }
        if (!this.overlaySessionActive && overlayAutoStarted && !manualPilotOverlayActive && AzimuteOverlayService.isRunning()) {
            try {
                Intent stopSvc = new Intent(this, AzimuteOverlayService.class);
                stopSvc.setAction(AzimuteOverlayService.ACTION_STOP);
                startService(stopSvc);
            } catch (Exception ignored) {}
            overlayAutoStarted = false;
        }
        if (!this.overlaySessionActive && AzimuteBgMqttService.isRunning()) {
            try {
                Intent stopBg = new Intent(this, AzimuteBgMqttService.class);
                stopBg.setAction(AzimuteBgMqttService.ACTION_STOP);
                stopBg.putExtra("clearSession", true);
                startService(stopBg);
            } catch (Exception ignored) {}
        }
    }

    public void setManualPilotOverlayActive(boolean active) {
        this.manualPilotOverlayActive = active;
        if (!active) this.overlayAutoStarted = false;
    }

    private void initBackNavigationCallback() {
        azBackCallback = new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView wv = (getBridge() != null) ? getBridge().getWebView() : null;
                if (wv == null) {
                    azBackCallback.setEnabled(false);
                    try {
                        getOnBackPressedDispatcher().onBackPressed();
                    } finally {
                        azBackCallback.setEnabled(true);
                    }
                    return;
                }
                wv.evaluateJavascript(
                    "(function(){try{return (typeof window.azHandleAndroidBack==='function'&&window.azHandleAndroidBack())?'1':'0';}catch(_){return '0';}})()",
                    val -> {
                        if ("\"1\"".equals(val) || "1".equals(val)) return;
                        azBackCallback.setEnabled(false);
                        try {
                            getOnBackPressedDispatcher().onBackPressed();
                        } finally {
                            azBackCallback.setEnabled(true);
                        }
                    }
                );
            }
        };
        getOnBackPressedDispatcher().addCallback(this, azBackCallback);
    }

    public boolean applyExternalNotificationPolicy(boolean enable) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return false;
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null || !nm.isNotificationPolicyAccessGranted()) {
                return false;
            }
            SharedPreferences sp = getSharedPreferences(NATIVE_PREFS, Context.MODE_PRIVATE);
            if (enable) {
                if (sp.getInt(KEY_SAVED_FILTER, -1) == -1) {
                    int current = nm.getCurrentInterruptionFilter();
                    if (current != NotificationManager.INTERRUPTION_FILTER_ALARMS) {
                        sp.edit().putInt(KEY_SAVED_FILTER, current).apply();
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

    public boolean setRecordingDndActive(boolean active) {
        getSharedPreferences(NATIVE_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_RECORDING_DND, active)
            .apply();
        if (active) {
            return applyExternalNotificationPolicy(true);
        }
        if (isBlockExternalNotificationsEnabled()) {
            return applyExternalNotificationPolicy(true);
        }
        return applyExternalNotificationPolicy(false);
    }

    private void syncExternalNotificationPolicyFromPrefs() {
        SharedPreferences sp = getSharedPreferences(NATIVE_PREFS, Context.MODE_PRIVATE);
        boolean recDnd = sp.getBoolean(KEY_RECORDING_DND, false);
        if (isBlockExternalNotificationsEnabled() || recDnd) {
            applyExternalNotificationPolicy(true);
        } else {
            restoreInterruptionFilterIfApplied();
        }
    }

    private void restoreInterruptionFilterIfApplied() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
        SharedPreferences sp = getSharedPreferences(NATIVE_PREFS, Context.MODE_PRIVATE);
        int saved = sp.getInt(KEY_SAVED_FILTER, -1);
        if (saved == -1) return;
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && nm.isNotificationPolicyAccessGranted()) {
                nm.setInterruptionFilter(saved);
                sp.edit().putInt(KEY_SAVED_FILTER, -1).apply();
            }
        } catch (Exception ignored) {}
    }

    private void pushNativeInsetsToWebView(final WebView wv, int topPx, int rightPx, int bottomPx, int leftPx) {
        try {
            final float density = Math.max(1.0f, getResources().getDisplayMetrics().density);
            final int topCss = topPx > 0 ? Math.max(1, Math.round(topPx / density)) : 0;
            final int rightCss = rightPx > 0 ? Math.max(1, Math.round(rightPx / density)) : 0;
            final int bottomCss = bottomPx > 0 ? Math.max(1, Math.round(bottomPx / density)) : 0;
            final int leftCss = leftPx > 0 ? Math.max(1, Math.round(leftPx / density)) : 0;
            lastCssInsetTop = topCss;
            lastCssInsetRight = rightCss;
            lastCssInsetBottom = bottomCss;
            lastCssInsetLeft = leftCss;
            if (wv == null) return;
            final String js = "(function(){"
                + "var r=document.documentElement;"
                + "if(r){"
                + "r.style.setProperty('--az-native-top','" + topCss + "px');"
                + "r.style.setProperty('--az-native-right','" + rightCss + "px');"
                + "r.style.setProperty('--az-native-bottom','" + bottomCss + "px');"
                + "r.style.setProperty('--az-native-left','" + leftCss + "px');"
                + "}"
                + "window.__azNativeInsets={top:" + topCss + ",right:" + rightCss + ",bottom:" + bottomCss + ",left:" + leftCss + "};"
                + "if(typeof window.azSyncExpandedViewportVars==='function')window.azSyncExpandedViewportVars();"
                + "})();";
            wv.post(() -> {
                try {
                    wv.evaluateJavascript(js, null);
                } catch (Exception ignored) {}
            });
        } catch (Exception ignored) {}
    }

    public void applyNativeWindowUi() {
        try {
            Window window = getWindow();
            if (window == null) return;
            final int deepBlack = Color.parseColor("#010101");
            window.getDecorView().setBackgroundColor(deepBlack);
            window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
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
                final WebView wvUi = getBridge().getWebView();
                wvUi.setBackgroundColor(deepBlack);
                ViewCompat.setOnApplyWindowInsetsListener(wvUi, (v, insets) -> {
                    Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
                    Insets sys = insets.getInsets(WindowInsetsCompat.Type.systemBars());
                    Insets cutout = insets.getInsets(WindowInsetsCompat.Type.displayCutout());
                    boolean immersive = isImmersiveFullscreenEnabled();
                    if (!immersive) {
                        int padLeft = Math.max(0, Math.max(sys.left, cutout.left));
                        int padTop = Math.max(0, Math.max(sys.top, cutout.top));
                        int padRight = Math.max(0, Math.max(sys.right, cutout.right));
                        int padBottom = Math.max(0, Math.max(Math.max(sys.bottom, cutout.bottom), ime.bottom));
                        v.setPadding(padLeft, padTop, padRight, padBottom);
                        pushNativeInsetsToWebView(wvUi, 0, 0, 0, 0);
                    } else {
                        v.setPadding(0, 0, 0, Math.max(0, ime.bottom));
                        int cssTop = Math.max(0, Math.max(sys.top, cutout.top));
                        int cssRight = Math.max(0, Math.max(sys.right, cutout.right));
                        int cssBottom = ime.bottom > 0 ? 0 : Math.max(0, Math.max(sys.bottom, cutout.bottom));
                        int cssLeft = Math.max(0, Math.max(sys.left, cutout.left));
                        pushNativeInsetsToWebView(wvUi, cssTop, cssRight, cssBottom, cssLeft);
                    }
                    return insets;
                });
                ViewCompat.requestApplyInsets(wvUi);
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
            try {
                wv.setLayerType(android.view.View.LAYER_TYPE_HARDWARE, null);
                wv.getSettings().setDomStorageEnabled(true);
                wv.getSettings().setDatabaseEnabled(true);
                wv.getSettings().setTextZoom(100);
            } catch (Exception ignored) {}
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

                @Override
                public void onPageFinished(WebView view, String url) {
                    super.onPageFinished(view, url);
                    if (view != null) {
                        float density = Math.max(1.0f, getResources().getDisplayMetrics().density);
                        pushNativeInsetsToWebView(
                            view,
                            Math.round(lastCssInsetTop * density),
                            Math.round(lastCssInsetRight * density),
                            Math.round(lastCssInsetBottom * density),
                            Math.round(lastCssInsetLeft * density)
                        );
                        ViewCompat.requestApplyInsets(view);
                    }
                }
            });
            wv.setWebChromeClient(new BridgeWebChromeClient(getBridge()) {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    if (request == null) return;
                    runOnUiThread(() -> {
                        try {
                            if (resolveWebPermissionRequest(request, false)) {
                                return;
                            }
                        } catch (Exception ignored) {}
                        try {
                            super.onPermissionRequest(request);
                        } catch (Exception ignored) {
                            try { request.deny(); } catch (Exception ignored2) {}
                        }
                    });
                }
            });
        } catch (Exception ignored) {}
    }

    private void initWebPermissionLauncher() {
        webPermissionLauncher = registerForActivityResult(
            new ActivityResultContracts.RequestMultiplePermissions(),
            grants -> runOnUiThread(() -> {
                PermissionRequest pending = pendingWebPermissionRequest;
                pendingWebPermissionRequest = null;
                if (pending == null) return;
                resolveWebPermissionRequest(pending, true);
            })
        );
    }

    private boolean resolveWebPermissionRequest(final PermissionRequest request, final boolean fromCallback) {
        if (request == null) return true;
        try {
            String[] reqRes = request.getResources();
            if (reqRes == null || reqRes.length == 0) {
                return false;
            }
            boolean wantsAudio = false;
            boolean wantsVideo = false;
            for (String r : reqRes) {
                if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) wantsAudio = true;
                else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) wantsVideo = true;
            }
            if (!wantsAudio && !wantsVideo) {
                return false;
            }
            boolean hasAudio = ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO)
                == PackageManager.PERMISSION_GRANTED;
            boolean hasCamera = ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA)
                == PackageManager.PERMISSION_GRANTED;

            List<String> missing = new ArrayList<>();
            if (wantsAudio && !hasAudio) missing.add(Manifest.permission.RECORD_AUDIO);
            if (wantsVideo && !hasCamera) missing.add(Manifest.permission.CAMERA);

            if (missing.isEmpty()) {
                List<String> grantedResources = new ArrayList<>();
                if (wantsAudio) grantedResources.add(PermissionRequest.RESOURCE_AUDIO_CAPTURE);
                if (wantsVideo) grantedResources.add(PermissionRequest.RESOURCE_VIDEO_CAPTURE);
                request.grant(grantedResources.toArray(new String[0]));
                return true;
            }
            if (!fromCallback && webPermissionLauncher != null) {
                if (pendingWebPermissionRequest != null && pendingWebPermissionRequest != request) {
                    try { pendingWebPermissionRequest.deny(); } catch (Exception ignored) {}
                }
                pendingWebPermissionRequest = request;
                webPermissionLauncher.launch(missing.toArray(new String[0]));
                return true;
            }
            try { request.deny(); } catch (Exception ignored) {}
            return true;
        } catch (Exception ignored) {
            if (fromCallback) {
                try { request.deny(); } catch (Exception ignored2) {}
                return true;
            }
            return false;
        }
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
            if (getPackageManager() != null && intent.resolveActivity(getPackageManager()) != null) {
                startActivity(intent);
                return true;
            }
            // Fallback seguro via HTTPS universal link se app de mapa dedicado nao estiver instalado
            String q = uri.getQueryParameter("q");
            if (q == null || q.isEmpty()) q = uri.getQueryParameter("ll");
            if (q == null || q.isEmpty()) q = uri.getSchemeSpecificPart();
            if (q != null && !q.isEmpty()) {
                String cleanQ = Uri.encode(q.replaceAll("^/+", ""));
                String webUrl = "waze".equals(scheme)
                    ? ("https://waze.com/ul?ll=" + cleanQ + "&navigate=yes")
                    : ("https://www.google.com/maps/search/?api=1&query=" + cleanQ);
                Intent webIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(webUrl));
                webIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                if (getPackageManager() != null && webIntent.resolveActivity(getPackageManager()) != null) {
                    startActivity(webIntent);
                    return true;
                }
            }
            return false;
        } catch (Exception ignored) {
            return false;
        }
    }

    private void initPttMediaSession() {
        try {
            pttAudioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            pttMediaSession = new MediaSession(this, "AZIMUTE_PTT_SESSION");
            pttMediaSession.setFlags(
                MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS
            );
            try {
                Intent mbIntent = new Intent(Intent.ACTION_MEDIA_BUTTON);
                mbIntent.setComponent(new ComponentName(this, AzimuteMediaButtonReceiver.class));
                int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                    ? (PendingIntent.FLAG_MUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)
                    : PendingIntent.FLAG_UPDATE_CURRENT;
                PendingIntent mbPi = PendingIntent.getBroadcast(this, 7901, mbIntent, piFlags);
                pttMediaSession.setMediaButtonReceiver(mbPi);
            } catch (Exception ignored) {}
            PlaybackState state = new PlaybackState.Builder()
                .setActions(
                    PlaybackState.ACTION_PLAY
                        | PlaybackState.ACTION_PAUSE
                        | PlaybackState.ACTION_PLAY_PAUSE
                        | PlaybackState.ACTION_STOP
                        | PlaybackState.ACTION_SKIP_TO_NEXT
                        | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                )
                .setState(PlaybackState.STATE_PAUSED, 0L, 1.0f, SystemClock.elapsedRealtime())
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

                @Override
                public void onSkipToNext() {
                    dispatchHardwarePttToJs("toggle", KeyEvent.KEYCODE_MEDIA_NEXT);
                }

                @Override
                public void onSkipToPrevious() {
                    dispatchHardwarePttToJs("toggle", KeyEvent.KEYCODE_MEDIA_PREVIOUS);
                }
            });
            pttMediaSession.setActive(true);
        } catch (Exception ignored) {}
    }

    public void armP2AudioFocusAndSession() {
        try {
            if (pttMediaSession == null) initPttMediaSession();
            if (pttMediaSession != null) {
                PlaybackState st = new PlaybackState.Builder()
                    .setActions(
                        PlaybackState.ACTION_PLAY
                            | PlaybackState.ACTION_PAUSE
                            | PlaybackState.ACTION_PLAY_PAUSE
                            | PlaybackState.ACTION_STOP
                            | PlaybackState.ACTION_SKIP_TO_NEXT
                            | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                    )
                    .setState(PlaybackState.STATE_PLAYING, 0L, 1.0f, SystemClock.elapsedRealtime())
                    .build();
                pttMediaSession.setPlaybackState(st);
                pttMediaSession.setActive(true);
            }
            if (pttAudioManager == null) {
                pttAudioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            }
            if (pttAudioManager != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    if (pttAudioFocusRequest == null) {
                        AudioAttributes attrs = new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                            .build();
                        pttAudioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                            .setAudioAttributes(attrs)
                            .setAcceptsDelayedFocusGain(true)
                            .setOnAudioFocusChangeListener(fc -> {})
                            .build();
                    }
                    pttAudioManager.requestAudioFocus(pttAudioFocusRequest);
                } else {
                    pttAudioManager.requestAudioFocus(fc -> {}, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
                }
            }
            if (!p2AudioArmed) {
                p2AudioArmed = true;
                new Thread(() -> {
                    AudioTrack t = null;
                    try {
                        byte[] silence = new byte[1280]; // 40ms @ 16kHz 16-bit mono
                        t = new AudioTrack.Builder()
                            .setAudioAttributes(new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_MEDIA)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                                .build())
                            .setAudioFormat(new AudioFormat.Builder()
                                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                                .setSampleRate(16000)
                                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                                .build())
                            .setBufferSizeInBytes(silence.length * 2)
                            .setTransferMode(AudioTrack.MODE_STATIC)
                            .build();
                        t.write(silence, 0, silence.length);
                        t.play();
                        Thread.sleep(60);
                    } catch (Throwable ignored) {
                    } finally {
                        if (t != null) {
                            try { t.stop(); } catch (Exception ignored) {}
                            try { t.release(); } catch (Exception ignored) {}
                        }
                    }
                }, "AzimuteP2ArmSilence").start();
            }
        } catch (Exception ignored) {}
    }

    private void releaseP2AudioFocus() {
        p2AudioArmed = false;
        try {
            if (pttAudioManager != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && pttAudioFocusRequest != null) {
                    pttAudioManager.abandonAudioFocusRequest(pttAudioFocusRequest);
                }
            }
            if (pttMediaSession != null) {
                PlaybackState paused = new PlaybackState.Builder()
                    .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE)
                    .setState(PlaybackState.STATE_PAUSED, 0L, 1.0f, SystemClock.elapsedRealtime())
                    .build();
                pttMediaSession.setPlaybackState(paused);
            }
        } catch (Exception ignored) {}
    }

    public static boolean forwardExternalP2MediaKey(int action, int keyCode) {
        MainActivity inst = activeInstance != null ? activeInstance.get() : null;
        if (inst == null || !inst.overlaySessionActive) return false;
        if (!inst.isP2PttKeyCode(keyCode)) return false;
        if (action == KeyEvent.ACTION_DOWN) {
            inst.dispatchHardwarePttToJs("down", keyCode);
            return true;
        }
        if (action == KeyEvent.ACTION_UP) {
            inst.dispatchHardwarePttToJs("up", keyCode);
            return true;
        }
        return false;
    }

    private boolean isP2PttKeyCode(int keyCode) {
        return keyCode == KeyEvent.KEYCODE_HEADSETHOOK
            || keyCode == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
            || keyCode == KeyEvent.KEYCODE_MEDIA_PLAY
            || keyCode == KeyEvent.KEYCODE_MEDIA_PAUSE
            || keyCode == KeyEvent.KEYCODE_MEDIA_STOP
            || keyCode == KeyEvent.KEYCODE_MEDIA_NEXT
            || keyCode == KeyEvent.KEYCODE_MEDIA_PREVIOUS
            || keyCode == KeyEvent.KEYCODE_CALL;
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

    private void initWatchSafetyReceiver() {
        try {
            watchAlertReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    handleWatchIntentExtras(intent);
                }
            };
            IntentFilter filter = new IntentFilter("br.com.azimute.app.WATCH_ALERT");
            ContextCompat.registerReceiver(this, watchAlertReceiver, filter, ContextCompat.RECEIVER_EXPORTED);
        } catch (Exception ignored) {}
        try {
            nativeQthReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    if (intent == null) return;
                    final String road = intent.getStringExtra("road");
                    final String number = intent.getStringExtra("number");
                    final String suburb = intent.getStringExtra("suburb");
                    final String city = intent.getStringExtra("city");
                    final double lat = intent.getDoubleExtra("lat", Double.NaN);
                    final double lon = intent.getDoubleExtra("lon", Double.NaN);
                    if (road == null || road.trim().isEmpty()) return;
                    final String jsRoad = org.json.JSONObject.quote(road.trim());
                    final String jsNum = org.json.JSONObject.quote(number != null ? number.trim() : "");
                    final String jsSub = org.json.JSONObject.quote(suburb != null ? suburb.trim() : "");
                    final String jsCity = org.json.JSONObject.quote(city != null ? city.trim() : "");
                    runOnUiThread(() -> {
                        try {
                            if (getBridge() == null) return;
                            WebView wv = getBridge().getWebView();
                            if (wv == null) return;
                            String js = "window.dispatchEvent(new CustomEvent('az:native-qth',{detail:{road:" + jsRoad
                                + ",number:" + jsNum + ",suburb:" + jsSub + ",city:" + jsCity
                                + ",lat:" + (Double.isNaN(lat) ? "null" : lat)
                                + ",lon:" + (Double.isNaN(lon) ? "null" : lon) + "}}));";
                            wv.evaluateJavascript(js, null);
                        } catch (Exception ignored) {}
                    });
                }
            };
            IntentFilter qthFilter = new IntentFilter("br.com.azimute.app.NATIVE_QTH_RESOLVED");
            ContextCompat.registerReceiver(this, nativeQthReceiver, qthFilter, ContextCompat.RECEIVER_NOT_EXPORTED);
        } catch (Exception ignored) {}
        try {
            shake3xReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    dispatchTripleShakeToJs();
                }
            };
            IntentFilter shakeFilter = new IntentFilter(AzimuteQthService.ACTION_NATIVE_SHAKE_3X);
            ContextCompat.registerReceiver(this, shake3xReceiver, shakeFilter, ContextCompat.RECEIVER_NOT_EXPORTED);
        } catch (Exception ignored) {}
        try {
            bgGpsFixReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    if (intent == null) return;
                    double lat = intent.getDoubleExtra("lat", Double.NaN);
                    double lng = intent.getDoubleExtra("lng", Double.NaN);
                    double acc = intent.getDoubleExtra("accuracy", 0.0);
                    double speed = intent.getDoubleExtra("speed", 0.0);
                    double bearing = intent.getDoubleExtra("bearing", 0.0);
                    String provider = intent.getStringExtra("provider");
                    long ts = intent.getLongExtra("ts", System.currentTimeMillis());
                    if (!Double.isNaN(lat) && !Double.isNaN(lng)) {
                        dispatchBgGpsFixToJs(lat, lng, acc, speed, bearing, provider, ts);
                    }
                }
            };
            IntentFilter bgFixFilter = new IntentFilter(AzimuteBgMqttService.ACTION_BG_GPS_FIX);
            ContextCompat.registerReceiver(this, bgGpsFixReceiver, bgFixFilter, ContextCompat.RECEIVER_NOT_EXPORTED);
        } catch (Exception ignored) {}
    }

    private void dispatchBgGpsFixToJs(double lat, double lng, double acc, long ts) {
        dispatchBgGpsFixToJs(lat, lng, acc, 0.0, 0.0, "native-bg", ts);
    }

    private void dispatchBgGpsFixToJs(double lat, double lng, double acc, double speed, double bearing, String provider, long ts) {
        final String safeProv = (provider != null && !provider.trim().isEmpty()) ? provider.trim() : "native-bg";
        runOnUiThread(() -> {
            try {
                if (getBridge() == null) return;
                WebView webView = getBridge().getWebView();
                if (webView == null) return;
                String js = String.format(
                    java.util.Locale.US,
                    "if(window.AzRuntime&&window.AzRuntime.gps&&typeof window.AzRuntime.gps.pushExternalFix==='function'){window.AzRuntime.gps.pushExternalFix({latitude:%.7f,longitude:%.7f,accuracy:%.1f,speed:%.2f,heading:%.1f,provider:%s,timestamp:%d},'native-bg');}",
                    lat, lng, acc, speed, bearing, org.json.JSONObject.quote(safeProv), ts
                );
                webView.evaluateJavascript(js, null);
            } catch (Exception ignored) {}
        });
    }

    private void dispatchTripleShakeToJs() {
        runOnUiThread(() -> {
            try {
                if (getBridge() == null) return;
                WebView webView = getBridge().getWebView();
                if (webView == null) return;
                String js = "window.__azPendingNativeShake3x=true;window.dispatchEvent(new CustomEvent('az:native-shake-3x',{detail:{source:'android-service'}}));";
                webView.evaluateJavascript(js, null);
                webView.postDelayed(() -> {
                    try {
                        webView.evaluateJavascript(
                            "if(window.__azPendingNativeShake3x&&window.AzShakeAction){window.__azPendingNativeShake3x=false;window.dispatchEvent(new CustomEvent('az:native-shake-3x',{detail:{source:'android-service-delayed'}}));}",
                            null
                        );
                    } catch (Exception ignored) {}
                }, 1200L);
            } catch (Exception ignored) {}
        });
    }

    private void dispatchOpenGroupChatToJs() {
        runOnUiThread(() -> {
            try {
                if (getBridge() == null) return;
                WebView webView = getBridge().getWebView();
                if (webView == null) return;
                String js = "window.__azPendingOpenGroupChat=true;window.dispatchEvent(new CustomEvent('az:open-group-chat',{detail:{source:'android-notification'}}));";
                webView.evaluateJavascript(js, null);
                webView.postDelayed(() -> {
                    try {
                        webView.evaluateJavascript(
                            "if(window.__azPendingOpenGroupChat&&window.AzGroupComms){window.__azPendingOpenGroupChat=false;window.dispatchEvent(new CustomEvent('az:open-group-chat',{detail:{source:'android-notification-delayed'}}));}",
                            null
                        );
                    } catch (Exception ignored) {}
                }, 1200L);
            } catch (Exception ignored) {}
        });
    }

    private void handleWatchIntentExtras(Intent intent) {
        if (intent == null) return;
        if (Intent.ACTION_VIEW.equals(intent.getAction()) && intent.getData() != null) {
            final String uriStr = intent.getData().toString();
            pendingIncomingPackUri = uriStr;
            try { intent.setData(null); } catch (Exception ignored) {}
            runOnUiThread(() -> {
                try {
                    if (getBridge() == null) return;
                    WebView webView = getBridge().getWebView();
                    if (webView == null) return;
                    String quoted = org.json.JSONObject.quote(uriStr);
                    String js = "window.dispatchEvent(new CustomEvent('az:incoming-pack-uri',{detail:{uri:" + quoted + "}}));";
                    webView.evaluateJavascript(js, null);
                } catch (Exception ignored) {}
            });
        }
        if ("br.com.azimute.app.P2_MEDIA_KEY".equals(intent.getAction()) || intent.hasExtra("az_p2_keycode")) {
            int p2Action = intent.getIntExtra("az_p2_action", -1);
            int p2Code = intent.getIntExtra("az_p2_keycode", KeyEvent.KEYCODE_HEADSETHOOK);
            try { intent.removeExtra("az_p2_keycode"); } catch (Exception ignored) {}
            if (isP2PttKeyCode(p2Code)) {
                dispatchHardwarePttToJs(p2Action == KeyEvent.ACTION_UP ? "up" : "down", p2Code);
            }
        }
        if ("br.com.azimute.app.TRIGGER_CATALOG_ACTION".equals(intent.getAction()) || intent.hasExtra("az_trigger_action")) {
            final String trigAct = intent.getStringExtra("az_trigger_action");
            try { intent.removeExtra("az_trigger_action"); } catch (Exception ignored) {}
            if (trigAct != null && !trigAct.trim().isEmpty()) {
                pendingTriggerAction = trigAct.trim();
                runOnUiThread(() -> {
                    try {
                        if (getBridge() == null) return;
                        WebView webView = getBridge().getWebView();
                        if (webView == null) return;
                        String quoted = org.json.JSONObject.quote(trigAct.trim());
                        String js = "window.dispatchEvent(new CustomEvent('az:trigger-catalog-action',{detail:{action:" + quoted + "}}));";
                        webView.evaluateJavascript(js, null);
                    } catch (Exception ignored) {}
                });
            }
        }
        if ("br.com.azimute.app.EDIT_QUICK_PIN".equals(intent.getAction()) || intent.hasExtra("az_edit_quick_pin_id")) {
            final String pinId = intent.getStringExtra("az_edit_quick_pin_id");
            try { intent.removeExtra("az_edit_quick_pin_id"); } catch (Exception ignored) {}
            if (pinId != null && !pinId.trim().isEmpty()) {
                pendingEditQuickPinId = pinId.trim();
                runOnUiThread(() -> {
                    try {
                        if (getBridge() == null) return;
                        WebView webView = getBridge().getWebView();
                        if (webView == null) return;
                        String quoted = org.json.JSONObject.quote(pinId.trim());
                        String js = "window.dispatchEvent(new CustomEvent('az:edit-quick-pin',{detail:{id:" + quoted + "}}));";
                        webView.evaluateJavascript(js, null);
                    } catch (Exception ignored) {}
                });
            }
        }
        if ("br.com.azimute.app.OPEN_GROUP_CHAT".equals(intent.getAction()) || intent.getBooleanExtra("az_open_group_chat", false)) {
            try { intent.removeExtra("az_open_group_chat"); } catch (Exception ignored) {}
            dispatchOpenGroupChatToJs();
        }
        if (intent.getBooleanExtra("az_shake_3x", false)) {
            try { intent.removeExtra("az_shake_3x"); } catch (Exception ignored) {}
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                try {
                    setShowWhenLocked(true);
                    setTurnScreenOn(true);
                } catch (Exception ignored) {}
            }
            dispatchTripleShakeToJs();
        }
        String action = intent.getAction();
        boolean isWatchAction = "br.com.azimute.app.WATCH_ALERT".equals(action) || intent.hasExtra("az_watch_kind");
        if (!isWatchAction) return;
        String kind = intent.getStringExtra("az_watch_kind");
        if (kind == null || kind.isEmpty()) kind = intent.getStringExtra("kind");
        if (kind == null || kind.isEmpty()) kind = "fall";
        final String safeKind = "immobilization".equalsIgnoreCase(kind) ? "immobilization" : "fall";
        final int bpm = intent.getIntExtra("bpm", -1);
        final int stillnessSec = intent.getIntExtra("stillnessSec", 0);
        final boolean immediate = intent.getBooleanExtra("immediate", true);
        runOnUiThread(() -> {
            try {
                if (getBridge() == null) return;
                WebView webView = getBridge().getWebView();
                if (webView == null) return;
                String js = "window.dispatchEvent(new CustomEvent('az:watch-alert',{detail:{source:'android-watch',kind:'"
                    + safeKind + "',bpm:" + bpm + ",stillnessSec:" + stillnessSec + ",immediate:" + immediate + "}}));";
                webView.evaluateJavascript(js, null);
            } catch (Exception ignored) {}
        });
    }
}