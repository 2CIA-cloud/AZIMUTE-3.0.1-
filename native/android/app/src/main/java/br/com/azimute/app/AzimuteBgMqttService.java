package br.com.azimute.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Base64;
import android.widget.RemoteViews;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import androidx.core.content.ContextCompat;
import com.google.android.gms.location.FusedLocationProviderClient;
import com.google.android.gms.location.LocationCallback;
import com.google.android.gms.location.LocationRequest;
import com.google.android.gms.location.LocationResult;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.Priority;
import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.File;
import java.io.FileReader;
import java.io.FileWriter;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import javax.net.ssl.SNIHostName;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Servico em segundo plano persistente para manter conexao MQTT TLS 8883 ativa
 * enquanto o operador usa outros aplicativos, disparando notificacoes Heads-Up
 * e reproduzindo PTT apenas com fone de ouvido conectado.
 */
public class AzimuteBgMqttService extends Service {
    public static final String CHANNEL_BG_SVC = "azimute_bg_mqtt_svc_v1";
    public static final int NOTIF_ID_BG_SVC = 30109;
    public static final String ACTION_START = "br.com.azimute.app.ACTION_START_BG_MQTT";
    public static final String ACTION_STOP = "br.com.azimute.app.ACTION_STOP_BG_MQTT";
    public static final String ACTION_SET_APP_STATE = "br.com.azimute.app.ACTION_SET_BG_APP_STATE";
    public static final String ACTION_WS_STATE = "br.com.azimute.app.ACTION_WS_STATE";
    public static final String EXTRA_WS_READY = "wsReady";
    public static final String ACTION_WATCHDOG_PULSE = "br.com.azimute.app.ACTION_WATCHDOG_PULSE";
    public static final String ACTION_BG_GPS_FIX = "br.com.azimute.app.BG_GPS_FIX";
    public static final String ACTION_APRS_BG_START = "br.com.azimute.app.ACTION_APRS_BG_START";
    public static final String ACTION_APRS_BG_STOP = "br.com.azimute.app.ACTION_APRS_BG_STOP";
    public static final String ACTION_APRS_RX_PACKET = "br.com.azimute.app.APRS_RX_PACKET";
    public static final String ACTION_QUICK_PIN = "br.com.azimute.app.ACTION_QUICK_PIN";
    public static final String ACTION_MAPPER_TOGGLE = "br.com.azimute.app.ACTION_MAPPER_TOGGLE";
    public static final String ACTION_MAPPER_PAUSE_RESUME = "br.com.azimute.app.ACTION_MAPPER_PAUSE_RESUME";
    public static final String ACTION_MAPPER_STOP = "br.com.azimute.app.ACTION_MAPPER_STOP";
    public static final String ACTION_TRIGGER_CATALOG_ACTION = "br.com.azimute.app.ACTION_TRIGGER_CATALOG_ACTION";
    public static final String ACTION_LOCK_BTN_CLICK = "br.com.azimute.app.ACTION_LOCK_BTN_CLICK";
    public static final String ACTION_ANOTE_TOGGLE = "br.com.azimute.app.ACTION_ANOTE_TOGGLE";
    public static final String ACTION_ANOTE_STOP = "br.com.azimute.app.ACTION_ANOTE_STOP";
    public static final String ACTION_REFRESH_COMMANDS_CARD = "br.com.azimute.app.ACTION_REFRESH_COMMANDS_CARD";
    public static final String CHANNEL_QUICK_PIN = "azimute_quick_pin_ch_v1";
    public static final String CHANNEL_MAPPER_CARD = "azimute_mapper_card_ch_v1";
    public static final String CHANNEL_ANOTE_CARD = "azimute_anote_card_ch_v1";
    public static final int NOTIF_ID_QUICK_PIN = 30111;
    public static final int NOTIF_ID_MAPPER_CARD = 30112;
    public static final int NOTIF_ID_ANOTE_CARD = 30113;
    public static final int NOTIF_ID_ANOTE_SAVED = 30114;
    public static final String PREFS_QUICK_PINS = "az_pending_quick_pins_v1";
    public static final String PREFS_MAPPER_DRAFTS = "az_pending_mapper_drafts_v1";
    public static final String PREFS_ANOTE_NOTES = "az_pending_anote_notes_v1";

    private volatile int confirmSlotPending = 0;
    private volatile long confirmSlotExpiresAt = 0L;
    private volatile boolean torchOn = false;
    private static volatile boolean anoteListeningStatic = false;
    private volatile boolean anoteListening = false;
    private long anoteStartMs = 0L;
    private volatile long anoteLastSpeechMs = 0L;
    private File anoteAudioFile = null;
    private volatile String anoteTranscript = "";
    private Thread anoteRecThread = null;
    private SpeechRecognizer anoteSpeechRecognizer = null;
    private final Runnable anoteTickRunnable = new Runnable() {
        @Override
        public void run() {
            if (!anoteListening) return;
            updateAnoteCardNotification();
            AzimuteShortcutsConfig cfg = AzimuteShortcutsConfig.load(getApplicationContext());
            long now = System.currentTimeMillis();
            if (cfg.anoteSilencioMs > 0
                && (now - anoteStartMs) > 1800L
                && (now - anoteLastSpeechMs) >= cfg.anoteSilencioMs) {
                stopAnoteRecording();
                return;
            }
            if ((now - anoteStartMs) >= 60_000L) {
                stopAnoteRecording();
                return;
            }
            mainHandler.postDelayed(this, 400L);
        }
    };

    public static boolean isAnoteListening() {
        return anoteListeningStatic;
    }

    private volatile boolean mapperRecording = false;
    private volatile boolean mapperPaused = false;
    private long mapperStartMs = 0L;
    private long mapperPausedAccumMs = 0L;
    private long mapperPauseAtMs = 0L;
    private double mapperDistM = 0.0;
    private final java.util.List<double[]> mapperPoints = new java.util.ArrayList<>();
    private final Runnable mapperTickRunnable = new Runnable() {
        @Override
        public void run() {
            if (!mapperRecording) return;
            updateMapperCardNotification();
            mainHandler.postDelayed(this, 1000L);
        }
    };
    private volatile AzimuteAprsAudioBridge bgAprsBridge;
    private static final int WATCHDOG_REQ_CODE = 30119;
    private static final String PREFS_BG_SESSION = "az_bg_session_state";
    private static final String PREFS_LAST_FIX = "az_bg_last_fix_v1";
    private static final String POS_QUEUE_FILE = "az_bg_pos_queue.jsonl";
    private static final int MAX_QUEUE_POINTS = 750;
    private static final long MAX_QUEUE_BYTES = 512L * 1024L;
    private static final int DRAIN_BATCH_SIZE = 10;
    private static final long FUSED_STALL_FALLBACK_MS = 20_000L;
    private static final int[] MQTT_BACKOFF_STEPS_MS = new int[]{ 5000, 15000, 30000, 60000, 120000 };

    private static final String DEFAULT_BROKER_HOST = "gff110ff.aka.us-east-1.emqxsl.com";
    private static final int DEFAULT_BROKER_PORT = 8883;
    private static final String DEFAULT_BROKER_USER = "azimute_op";
    private static final String DEFAULT_BROKER_PASS = "BLACKLIST1";

    private static volatile boolean running = false;
    private static volatile boolean appInForeground = true;
    private static volatile boolean webSocketReady = false;
    private static volatile long foregroundEnteredAtMs = 0L;
    private static volatile double latestLat = Double.NaN;
    private static volatile double latestLng = Double.NaN;
    private static volatile float latestAcc = 0f;
    private static volatile float latestSpeed = 0f;
    private static volatile float latestBearing = 0f;
    private static volatile long latestFixTs = 0L;
    private static volatile String latestProvider = "";
    private static volatile boolean osNetworkAvailable = true;
    private static volatile boolean mqttConnected = false;
    private static final AtomicInteger pendingQueueCount = new AtomicInteger(0);
    private static final AtomicLong posSeqCounter = new AtomicLong(0L);

    private String roomCode = "";
    private String roomSecretKey = "";
    private String selfUid = "";
    private String selfQra = "OPERADOR";
    private String selfColorId = "ouro";
    private String selfStatus = "EM PATRULHA";
    private String selfShape = "triangulo";
    private String selfCrewRole = "";
    private String selfSubroomId = "geral";
    private String selfSubroomName = "GERAL";
    private boolean selfEmergency = false;
    private String brokerHost = DEFAULT_BROKER_HOST;
    private int brokerPort = DEFAULT_BROKER_PORT;
    private String brokerUser = DEFAULT_BROKER_USER;
    private String brokerPass = DEFAULT_BROKER_PASS;
    private String tenantPrefix = "azimute/v3";

    private volatile boolean workerStop = false;
    private Thread mqttThread;
    private SSLSocket activeSocket;
    private volatile OutputStream activeOut;
    private final Object mqttWriteLock = new Object();
    private SecretKeySpec aesRoomKey;
    private volatile AudioTrack rxAudioTrack;
    private volatile Ringtone activeRemoteRingtone;
    private PowerManager.WakeLock partialWakeLock;
    private WifiManager.WifiLock wifiLock;
    private FusedLocationProviderClient fusedClient;
    private LocationCallback fusedCallback;
    private volatile boolean fusedActive = false;
    private LocationManager bgLocationManager;
    private LocationListener bgLocationListener;
    private ConnectivityManager connectivityMgr;
    private ConnectivityManager.NetworkCallback networkCallback;
    private volatile long currentNetworkHandle = -1L;
    private volatile int mqttBackoffIndex = 0;
    private volatile boolean gpsFallbackActive = false;
    private volatile boolean drainingQueue = false;
    private final Object posQueueLock = new Object();
    private final Object mqttLoopWaitLock = new Object();
    private final ExecutorService bgPosPublishExec = Executors.newSingleThreadExecutor();
    private volatile double lastBgLat = Double.NaN;
    private volatile double lastBgLng = Double.NaN;
    private volatile float lastBgAcc = 0f;
    private volatile float lastBgSpeed = 0f;
    private volatile float lastBgBearing = 0f;
    private volatile String lastBgProvider = "";
    private volatile long lastBgPosPublishMs = 0L;
    private volatile long lastGpsFixAtMs = 0L;
    private volatile long lastFusedFixAtMs = 0L;
    private volatile long lastAccurateFixAtMs = 0L;
    private volatile long lastServerRxMs = 0L;
    private volatile long pingSentAtMs = 0L;
    private volatile long lastNotifUpdateMs = 0L;
    private final ConcurrentHashMap<String, Long> lastPttNotifByUid = new ConcurrentHashMap<>();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Runnable gnssFallbackWatchRunnable = new Runnable() {
        @Override
        public void run() {
            if (!running) return;
            ensureGnssFallbackIfFusedStalled();
            mainHandler.postDelayed(this, 20_000L);
        }
    };

    public static boolean isRunning() { return running; }
    public static boolean isWebSocketReady() { return webSocketReady; }
    public static double getLatestLat() { return latestLat; }
    public static double getLatestLng() { return latestLng; }
    public static float getLatestAcc() { return latestAcc; }
    public static long getLatestFixTs() { return latestFixTs; }
    public static String getActiveProvider() { return latestProvider != null ? latestProvider : ""; }
    public static int getPendingQueueCount() { return Math.max(0, pendingQueueCount.get()); }
    public static boolean isOfflineState() { return !osNetworkAvailable || !mqttConnected; }
    public static JSONObject getLastFixJson(Context ctx) {
        JSONObject obj = new JSONObject();
        try {
            double lat = latestLat;
            double lng = latestLng;
            float acc = latestAcc;
            float spd = latestSpeed;
            float brg = latestBearing;
            long ts = latestFixTs;
            String prov = latestProvider;
            if ((Double.isNaN(lat) || Double.isNaN(lng)) && ctx != null) {
                SharedPreferences sp = ctx.getSharedPreferences(PREFS_LAST_FIX, Context.MODE_PRIVATE);
                if (sp.contains("lat") && sp.contains("lng")) {
                    lat = Double.longBitsToDouble(sp.getLong("lat", 0L));
                    lng = Double.longBitsToDouble(sp.getLong("lng", 0L));
                    acc = sp.getFloat("accuracy", 0f);
                    spd = sp.getFloat("speed", 0f);
                    brg = sp.getFloat("bearing", 0f);
                    ts = sp.getLong("ts", 0L);
                    prov = sp.getString("provider", "");
                }
            }
            if (!Double.isNaN(lat) && !Double.isNaN(lng)) {
                obj.put("lat", lat);
                obj.put("lng", lng);
                obj.put("accuracy", acc);
                obj.put("speed", spd);
                obj.put("bearing", brg);
                obj.put("ts", ts);
                obj.put("provider", prov != null ? prov : "");
            }
        } catch (Throwable ignored) {}
        return obj;
    }

    private boolean shouldPublishNativelyNow() {
        if (!appInForeground) return true;
        long now = System.currentTimeMillis();
        return !webSocketReady && (now - foregroundEnteredAtMs) < 6000L;
    }

    private boolean startForegroundSafe(Notification notif, boolean isBackgroundRestart) {
        boolean hasFine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean hasCoarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        if (!hasFine && !hasCoarse) {
            teardown();
            stopSelf();
            return false;
        }
        if (isBackgroundRestart && Build.VERSION.SDK_INT >= 34) {
            boolean hasBg = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED;
            if (!hasBg) {
                teardown();
                stopSelf();
                return false;
            }
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                int fgsType = ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION;
                if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    fgsType |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
                }
                startForeground(NOTIF_ID_BG_SVC, notif, fgsType);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIF_ID_BG_SVC, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            } else {
                startForeground(NOTIF_ID_BG_SVC, notif);
            }
            return true;
        } catch (SecurityException | IllegalStateException ignored) {
            teardown();
            stopSelf();
            return false;
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : ACTION_START;
        boolean isBgRestart = (intent == null);
        if (ACTION_STOP.equals(action)) {
            if (intent == null || intent.getBooleanExtra("clearSession", true)) {
                try { getSharedPreferences(PREFS_BG_SESSION, Context.MODE_PRIVATE).edit().clear().apply(); } catch (Exception ignored) {}
            }
            teardown();
            stopSelf();
            return START_NOT_STICKY;
        }

        if (ACTION_WS_STATE.equals(action) && intent != null) {
            webSocketReady = intent.getBooleanExtra(EXTRA_WS_READY, false);
            return START_STICKY;
        }

        if (ACTION_APRS_BG_START.equals(action)) {
            ensureBgChannel();
            if (!running) {
                if (!startForegroundSafe(buildForegroundStatusNotification(), false)) return START_NOT_STICKY;
                running = true;
            }
            acquirePartialWakeLock();
            startBgAprsK1();
            return START_STICKY;
        }

        if (ACTION_APRS_BG_STOP.equals(action)) {
            stopBgAprsK1();
            return START_STICKY;
        }

        if (ACTION_QUICK_PIN.equals(action)) {
            ensureBgChannel();
            if (!running) {
                startForegroundSafe(buildForegroundStatusNotification(), true);
            }
            handleQuickPinAction(intent);
            return START_STICKY;
        }

        if (ACTION_MAPPER_TOGGLE.equals(action)) {
            ensureBgChannel();
            if (!running) {
                startForegroundSafe(buildForegroundStatusNotification(), true);
            }
            handleMapperToggle();
            return START_STICKY;
        }

        if (ACTION_MAPPER_PAUSE_RESUME.equals(action)) {
            handleMapperPauseResume();
            return START_STICKY;
        }

        if (ACTION_MAPPER_STOP.equals(action)) {
            handleMapperStop();
            return START_STICKY;
        }

        if (ACTION_TRIGGER_CATALOG_ACTION.equals(action)) {
            ensureBgChannel();
            if (!running) {
                startForegroundSafe(buildForegroundStatusNotification(), true);
            }
            String catAct = intent != null ? intent.getStringExtra("action") : "";
            executeCatalogAction(catAct, intent);
            return START_STICKY;
        }

        if (ACTION_LOCK_BTN_CLICK.equals(action)) {
            int slot = intent != null ? intent.getIntExtra("slot", 0) : 0;
            handleLockButtonClick(slot);
            return START_STICKY;
        }

        if (ACTION_ANOTE_TOGGLE.equals(action)) {
            ensureBgChannel();
            if (!running) {
                startForegroundSafe(buildForegroundStatusNotification(), true);
            }
            if (anoteListening) stopAnoteRecording();
            else startAnoteRecording(intent);
            return START_STICKY;
        }

        if (ACTION_ANOTE_STOP.equals(action)) {
            stopAnoteRecording();
            return START_STICKY;
        }

        if (ACTION_REFRESH_COMMANDS_CARD.equals(action)) {
            refreshCommandsCardNow();
            return START_STICKY;
        }

        if (ACTION_SET_APP_STATE.equals(action) && intent != null) {
            boolean nextFg = intent.getBooleanExtra("inForeground", true);
            boolean wasFg = appInForeground;
            appInForeground = nextFg;
            if (nextFg && !wasFg) {
                foregroundEnteredAtMs = System.currentTimeMillis();
            } else if (!nextFg) {
                webSocketReady = false;
            }
            if (running && wasFg && !nextFg && !Double.isNaN(lastBgLat) && !Double.isNaN(lastBgLng)) {
                publishNativeBackgroundPos(lastBgLat, lastBgLng, lastBgAcc);
            }
            return START_STICKY;
        }

        if (ACTION_WATCHDOG_PULSE.equals(action)) {
            if (roomCode == null || roomCode.isEmpty()) {
                restoreSessionFromPrefs();
            }
            if (roomCode == null || roomCode.isEmpty()) {
                teardown();
                stopSelf();
                return START_NOT_STICKY;
            }
            ensureBgChannel();
            if (!running) {
                if (!startForegroundSafe(buildForegroundStatusNotification(), true)) return START_NOT_STICKY;
                running = true;
            }
            acquirePartialWakeLock();
            scheduleWatchdogAlarm();
            ensureGnssFallbackIfFusedStalled();
            if (osNetworkAvailable && (activeSocket == null || activeSocket.isClosed() || (System.currentTimeMillis() - lastServerRxMs > 45000L))) {
                restartMqttWorker();
            }
            if (shouldPublishNativelyNow() && !Double.isNaN(lastBgLat) && !Double.isNaN(lastBgLng)
                && (System.currentTimeMillis() - lastBgPosPublishMs >= 10000L)) {
                publishNativeBackgroundPos(lastBgLat, lastBgLng, lastBgAcc);
            }
            refreshStatusNotificationThrottled();
            return START_STICKY;
        }

        if (intent == null) {
            restoreSessionFromPrefs();
        } else {
            boolean connChanged = false;
            if (intent.hasExtra("inForeground")) {
                appInForeground = intent.getBooleanExtra("inForeground", appInForeground);
            }
            String nextHost = intent.getStringExtra("brokerHost");
            if (nextHost != null) {
                String clean = nextHost.trim();
                String resolved = (!clean.isEmpty() && !"broker.emqx.io".equalsIgnoreCase(clean)) ? clean : DEFAULT_BROKER_HOST;
                if (!resolved.equals(brokerHost)) { brokerHost = resolved; connChanged = true; }
            }
            int nextPort = intent.getIntExtra("brokerPort", -1);
            if (nextPort > 0 && nextPort != brokerPort) {
                brokerPort = nextPort;
                connChanged = true;
            }
            String nextUser = intent.getStringExtra("brokerUser");
            if (nextUser != null) {
                String resolvedU = !nextUser.trim().isEmpty() ? nextUser.trim() : DEFAULT_BROKER_USER;
                if (!resolvedU.equals(brokerUser)) { brokerUser = resolvedU; connChanged = true; }
            }
            String nextPass = intent.getStringExtra("brokerPass");
            if (nextPass != null) {
                String resolvedP = !nextPass.isEmpty() ? nextPass : (DEFAULT_BROKER_USER.equals(brokerUser) ? DEFAULT_BROKER_PASS : "");
                if (!resolvedP.equals(brokerPass)) { brokerPass = resolvedP; connChanged = true; }
            }
            String nextNs = intent.getStringExtra("tenantPrefix");
            if (nextNs != null && !nextNs.trim().isEmpty()) {
                String cleanNs = nextNs.trim().replaceAll("^/+|/+$", "");
                if (!cleanNs.isEmpty() && !cleanNs.equals(tenantPrefix)) { tenantPrefix = cleanNs; connChanged = true; }
            }
            String nextUid = intent.getStringExtra("uid");
            if (nextUid != null) selfUid = nextUid.trim();
            String nextQra = intent.getStringExtra("qra");
            if (nextQra != null && !nextQra.trim().isEmpty()) selfQra = nextQra.trim();
            String nextCol = intent.getStringExtra("colorId");
            if (nextCol != null && !nextCol.trim().isEmpty()) selfColorId = nextCol.trim();
            String nextSt = intent.getStringExtra("status");
            if (nextSt != null && !nextSt.trim().isEmpty()) selfStatus = nextSt.trim();
            String nextShape = intent.getStringExtra("shape");
            if (nextShape != null && !nextShape.trim().isEmpty()) selfShape = nextShape.trim();
            String nextRole = intent.getStringExtra("crewRole");
            if (nextRole != null) selfCrewRole = nextRole.trim();
            String nextSubId = intent.getStringExtra("subroomId");
            if (nextSubId != null && !nextSubId.trim().isEmpty()) selfSubroomId = nextSubId.trim();
            String nextSubName = intent.getStringExtra("subroomName");
            if (nextSubName != null && !nextSubName.trim().isEmpty()) selfSubroomName = nextSubName.trim();
            if (intent.hasExtra("emergency")) selfEmergency = intent.getBooleanExtra("emergency", false);

            String nextRoom = intent.getStringExtra("roomCode");
            String nextSecret = intent.getStringExtra("secretKey");
            if (nextRoom != null && !nextRoom.trim().isEmpty()) {
                String cleanRoom = nextRoom.trim().toUpperCase(Locale.US);
                String cleanSecret = (nextSecret != null && !nextSecret.trim().isEmpty()) ? nextSecret.trim() : cleanRoom;
                boolean changed = !cleanRoom.equals(roomCode) || !cleanSecret.equals(roomSecretKey);
                roomCode = cleanRoom;
                roomSecretKey = cleanSecret;
                deriveAesKey(roomSecretKey);
                try {
                    getSharedPreferences(PREFS_BG_SESSION, Context.MODE_PRIVATE).edit()
                        .putString("roomCode", roomCode)
                        .putString("secretKey", roomSecretKey)
                        .putString("uid", selfUid)
                        .putString("qra", selfQra)
                        .putString("colorId", selfColorId)
                        .putString("status", selfStatus)
                        .putString("shape", selfShape)
                        .putString("crewRole", selfCrewRole)
                        .putString("subroomId", selfSubroomId)
                        .putString("subroomName", selfSubroomName)
                        .putBoolean("emergency", selfEmergency)
                        .putString("brokerHost", brokerHost)
                        .putInt("brokerPort", brokerPort)
                        .putString("brokerUser", brokerUser)
                        .putString("brokerPass", brokerPass)
                        .putString("tenantPrefix", tenantPrefix)
                        .apply();
                } catch (Exception ignored) {}
                if (changed || connChanged || mqttThread == null) {
                    restartMqttWorker();
                }
            }
        }

        if (roomCode == null || roomCode.isEmpty()) {
            teardown();
            stopSelf();
            return START_NOT_STICKY;
        }

        refreshPendingQueueCountFromDisk();
        ensureBgChannel();
        if (!startForegroundSafe(buildForegroundStatusNotification(), isBgRestart)) {
            return START_NOT_STICKY;
        }
        acquirePartialWakeLock();
        acquireWifiLock();
        registerNetworkWatcher();
        startBgLocationTracking();
        scheduleWatchdogAlarm();
        running = true;
        mainHandler.removeCallbacks(gnssFallbackWatchRunnable);
        mainHandler.postDelayed(gnssFallbackWatchRunnable, FUSED_STALL_FALLBACK_MS);
        return START_STICKY;
    }

    private void restoreSessionFromPrefs() {
        try {
            SharedPreferences sp = getSharedPreferences(PREFS_BG_SESSION, Context.MODE_PRIVATE);
            String savedRoom = sp.getString("roomCode", "");
            if (!savedRoom.isEmpty()) {
                roomCode = savedRoom;
                roomSecretKey = sp.getString("secretKey", savedRoom);
                selfUid = sp.getString("uid", "");
                selfQra = sp.getString("qra", "OPERADOR");
                selfColorId = sp.getString("colorId", "ouro");
                selfStatus = sp.getString("status", "EM PATRULHA");
                selfShape = sp.getString("shape", "triangulo");
                selfCrewRole = sp.getString("crewRole", "");
                selfSubroomId = sp.getString("subroomId", "geral");
                selfSubroomName = sp.getString("subroomName", "GERAL");
                selfEmergency = sp.getBoolean("emergency", false);
                brokerHost = sp.getString("brokerHost", DEFAULT_BROKER_HOST);
                brokerPort = sp.getInt("brokerPort", DEFAULT_BROKER_PORT);
                brokerUser = sp.getString("brokerUser", DEFAULT_BROKER_USER);
                brokerPass = sp.getString("brokerPass", DEFAULT_BROKER_PASS);
                tenantPrefix = sp.getString("tenantPrefix", "azimute/v3");
                deriveAesKey(roomSecretKey);
                if (mqttThread == null) restartMqttWorker();
            }
        } catch (Exception ignored) {}
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        if (running && roomCode != null && !roomCode.isEmpty()) {
            try {
                Intent restart = new Intent(getApplicationContext(), AzimuteBgMqttService.class);
                restart.setAction(ACTION_START);
                restart.putExtra("roomCode", roomCode);
                restart.putExtra("secretKey", roomSecretKey);
                restart.putExtra("uid", selfUid);
                restart.putExtra("brokerHost", brokerHost);
                restart.putExtra("brokerPort", brokerPort);
                restart.putExtra("brokerUser", brokerUser);
                restart.putExtra("brokerPass", brokerPass);
                restart.putExtra("tenantPrefix", tenantPrefix);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    startForegroundService(restart);
                } else {
                    startService(restart);
                }
            } catch (Exception ignored) {}
        }
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        teardown();
        super.onDestroy();
    }

    private void acquirePartialWakeLock() {
        try {
            if (partialWakeLock == null) {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    partialWakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "azimute:bg_mqtt_wake");
                    partialWakeLock.setReferenceCounted(false);
                }
            }
            if (partialWakeLock != null && !partialWakeLock.isHeld()) {
                partialWakeLock.acquire(10 * 60 * 1000L);
            }
        } catch (Throwable ignored) {}
    }

    private void releasePartialWakeLock() {
        try {
            if (partialWakeLock != null && partialWakeLock.isHeld()) {
                partialWakeLock.release();
            }
        } catch (Throwable ignored) {}
    }

    @SuppressWarnings("deprecation")
    private void acquireWifiLock() {
        try {
            if (wifiLock == null) {
                WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                if (wm != null) {
                    int mode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                        ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                        : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                    wifiLock = wm.createWifiLock(mode, "azimute:bg_wifi_lock");
                    wifiLock.setReferenceCounted(false);
                }
            }
            if (wifiLock != null && !wifiLock.isHeld()) {
                wifiLock.acquire();
            }
        } catch (Throwable ignored) {}
    }

    private void releaseWifiLock() {
        try {
            if (wifiLock != null && wifiLock.isHeld()) {
                wifiLock.release();
            }
        } catch (Throwable ignored) {}
    }

    private void persistLastValidFix(double lat, double lng, float acc, float speed, float bearing, long ts, String provider) {
        try {
            getSharedPreferences(PREFS_LAST_FIX, Context.MODE_PRIVATE).edit()
                .putLong("lat", Double.doubleToRawLongBits(lat))
                .putLong("lng", Double.doubleToRawLongBits(lng))
                .putFloat("accuracy", acc)
                .putFloat("speed", speed)
                .putFloat("bearing", bearing)
                .putLong("ts", ts)
                .putString("provider", provider != null ? provider : "")
                .apply();
        } catch (Throwable ignored) {}
    }

    private void handleIncomingNativeLocation(Location loc, String sourceTag) {
        if (loc == null) return;
        long now = System.currentTimeMillis();
        long fixTs = loc.getTime() > 0L ? loc.getTime() : now;
        String provider = loc.getProvider() != null ? loc.getProvider() : sourceTag;
        boolean isNet = LocationManager.NETWORK_PROVIDER.equalsIgnoreCase(provider);
        float acc = loc.hasAccuracy() ? loc.getAccuracy() : 0f;
        float speed = loc.hasSpeed() ? loc.getSpeed() : 0f;
        float bearing = loc.hasBearing() ? loc.getBearing() : 0f;

        if (isNet && lastGpsFixAtMs > 0L && (now - lastGpsFixAtMs) < 15000L) {
            return;
        }
        if (acc > 35f && lastAccurateFixAtMs > 0L && (now - lastAccurateFixAtMs) < 30000L) {
            return;
        }
        if (!isNet) {
            lastGpsFixAtMs = now;
        }
        if ("fused".equalsIgnoreCase(sourceTag) || "fused".equalsIgnoreCase(provider)) {
            lastFusedFixAtMs = now;
        }
        if (acc > 0f && acc <= 35f) {
            lastAccurateFixAtMs = now;
        }

        lastBgLat = loc.getLatitude();
        lastBgLng = loc.getLongitude();
        lastBgAcc = acc;
        lastBgSpeed = speed;
        lastBgBearing = bearing;
        lastBgProvider = provider;
        latestLat = lastBgLat;
        latestLng = lastBgLng;
        latestAcc = lastBgAcc;
        latestSpeed = speed;
        latestBearing = bearing;
        latestFixTs = fixTs;
        latestProvider = provider;

        // 1. Grava localmente antes de qualquer tentativa de envio MQTT
        persistLastValidFix(lastBgLat, lastBgLng, lastBgAcc, speed, bearing, fixTs, provider);
        refreshStatusNotificationThrottled();

        // 2. Emite evento para a MainActivity imediatamente
        try {
            Intent fxBr = new Intent(ACTION_BG_GPS_FIX);
            fxBr.setPackage(getPackageName());
            fxBr.putExtra("lat", lastBgLat);
            fxBr.putExtra("lng", lastBgLng);
            fxBr.putExtra("accuracy", (double) lastBgAcc);
            fxBr.putExtra("speed", (double) speed);
            fxBr.putExtra("bearing", (double) bearing);
            fxBr.putExtra("provider", provider);
            fxBr.putExtra("ts", fixTs);
            sendBroadcast(fxBr);
        } catch (Exception ignored) {}

        // 3. Publica ou enfileira no buffer circular persistente quando offline/sem broker
        if (shouldPublishNativelyNow() && (now - lastBgPosPublishMs >= 2000L)) {
            publishNativeBackgroundPos(lastBgLat, lastBgLng, lastBgAcc, speed, bearing, provider, fixTs);
        }
        recordMapperPointIfActive(lastBgLat, lastBgLng, lastBgAcc);
    }

    private void startDirectGpsProviderFallback() {
        mainHandler.post(() -> {
            try {
                if (gpsFallbackActive) return;
                boolean hasFine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
                if (!hasFine) return;
                if (bgLocationManager == null) {
                    bgLocationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
                }
                if (bgLocationManager == null || !bgLocationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) return;
                if (bgLocationListener == null) {
                    bgLocationListener = new LocationListener() {
                        @Override
                        public void onLocationChanged(Location loc) {
                            handleIncomingNativeLocation(loc, loc != null && loc.getProvider() != null ? loc.getProvider() : LocationManager.GPS_PROVIDER);
                        }
                        @Override public void onStatusChanged(String p, int s, Bundle e) {}
                        @Override public void onProviderEnabled(String p) {}
                        @Override public void onProviderDisabled(String p) {}
                    };
                }
                bgLocationManager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 3000L, 2.5f, bgLocationListener, Looper.getMainLooper());
                gpsFallbackActive = true;
            } catch (Throwable ignored) {}
        });
    }

    private void ensureGnssFallbackIfFusedStalled() {
        if (!running || gpsFallbackActive) return;
        long now = System.currentTimeMillis();
        boolean stalled = (lastFusedFixAtMs == 0L && (now - foregroundEnteredAtMs) >= FUSED_STALL_FALLBACK_MS)
            || (lastFusedFixAtMs > 0L && (now - lastFusedFixAtMs) >= FUSED_STALL_FALLBACK_MS)
            || !fusedActive;
        if (stalled) {
            startDirectGpsProviderFallback();
        }
    }

    private void startBgLocationTracking() {
        mainHandler.post(() -> {
            try {
                boolean hasFine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
                boolean hasCoarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
                if (!hasFine && !hasCoarse) return;

                if (!fusedActive) {
                    try {
                        if (fusedClient == null) {
                            fusedClient = LocationServices.getFusedLocationProviderClient(this);
                        }
                        if (fusedCallback == null) {
                            fusedCallback = new LocationCallback() {
                                @Override
                                public void onLocationResult(LocationResult result) {
                                    if (result == null) return;
                                    Location loc = result.getLastLocation();
                                    if (loc != null) handleIncomingNativeLocation(loc, "fused");
                                }
                            };
                        }
                        LocationRequest req = new LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 5000L)
                            .setMinUpdateIntervalMillis(2500L)
                            .setMinUpdateDistanceMeters(2.5f)
                            .setWaitForAccurateLocation(false)
                            .build();
                        fusedClient.requestLocationUpdates(req, fusedCallback, Looper.getMainLooper());
                        fusedActive = true;
                        fusedClient.getLastLocation().addOnSuccessListener(loc -> {
                            if (loc != null && Double.isNaN(lastBgLat)) {
                                handleIncomingNativeLocation(loc, "fused");
                            }
                        });
                        if (!osNetworkAvailable) {
                            startDirectGpsProviderFallback();
                        }
                        return;
                    } catch (Throwable ignored) {
                        fusedActive = false;
                    }
                }
                if (fusedActive) return;

                startDirectGpsProviderFallback();
                Location last = null;
                if (bgLocationManager != null) {
                    try { last = bgLocationManager.getLastKnownLocation(LocationManager.GPS_PROVIDER); } catch (Throwable ignored) {}
                    if (last == null) {
                        try { last = bgLocationManager.getLastKnownLocation(LocationManager.NETWORK_PROVIDER); } catch (Throwable ignored) {}
                    }
                }
                if (last != null) {
                    handleIncomingNativeLocation(last, last.getProvider() != null ? last.getProvider() : "last-known");
                }
            } catch (Throwable ignored) {}
        });
    }

    private void stopBgLocationTracking() {
        mainHandler.removeCallbacks(gnssFallbackWatchRunnable);
        mainHandler.post(() -> {
            try {
                if (fusedClient != null && fusedCallback != null) {
                    fusedClient.removeLocationUpdates(fusedCallback);
                }
            } catch (Throwable ignored) {}
            fusedActive = false;
            try {
                if (bgLocationManager != null && bgLocationListener != null) {
                    bgLocationManager.removeUpdates(bgLocationListener);
                }
            } catch (Throwable ignored) {}
            gpsFallbackActive = false;
        });
    }

    private boolean queryOsNetworkAvailable(ConnectivityManager cm) {
        if (cm == null) return false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Network nw = cm.getActiveNetwork();
                NetworkCapabilities caps = nw != null ? cm.getNetworkCapabilities(nw) : null;
                return caps != null && (
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)
                    || caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                    || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)
                );
            }
            @SuppressWarnings("deprecation")
            android.net.NetworkInfo ni = cm.getActiveNetworkInfo();
            @SuppressWarnings("deprecation")
            boolean conn = ni != null && ni.isConnected();
            return conn;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private void wakeMqttLoopWait() {
        synchronized (mqttLoopWaitLock) {
            mqttLoopWaitLock.notifyAll();
        }
    }

    private void registerNetworkWatcher() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N || networkCallback != null) return;
        try {
            connectivityMgr = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (connectivityMgr == null) return;
            osNetworkAvailable = queryOsNetworkAvailable(connectivityMgr);
            networkCallback = new ConnectivityManager.NetworkCallback() {
                @Override
                public void onAvailable(Network network) {
                    long nextHandle = network != null ? network.getNetworkHandle() : -1L;
                    boolean handleChanged = currentNetworkHandle != -1L && nextHandle != currentNetworkHandle;
                    currentNetworkHandle = nextHandle;
                    osNetworkAvailable = true;
                    mqttBackoffIndex = 0;
                    if (handleChanged) {
                        forceReconnectMqttSocket();
                    }
                    wakeMqttLoopWait();
                    refreshStatusNotificationThrottled();
                }

                @Override
                public void onCapabilitiesChanged(Network network, NetworkCapabilities caps) {
                    boolean validated = caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
                    if (validated) {
                        osNetworkAvailable = true;
                        mqttBackoffIndex = 0;
                        wakeMqttLoopWait();
                    }
                }

                @Override
                public void onLost(Network network) {
                    // Em onLost apenas atualiza estado para offline e fecha socket morto;
                    // NUNCA cancela updates de localizacao, PARTIAL_WAKE_LOCK ou o foreground service.
                    if (network != null && network.getNetworkHandle() == currentNetworkHandle) {
                        currentNetworkHandle = -1L;
                    }
                    osNetworkAvailable = queryOsNetworkAvailable(connectivityMgr);
                    if (!osNetworkAvailable) {
                        mqttConnected = false;
                        forceReconnectMqttSocket();
                    }
                    refreshStatusNotificationThrottled();
                }
            };
            connectivityMgr.registerDefaultNetworkCallback(networkCallback);
        } catch (Throwable ignored) {}
    }

    private void unregisterNetworkWatcher() {
        try {
            if (connectivityMgr != null && networkCallback != null) {
                connectivityMgr.unregisterNetworkCallback(networkCallback);
            }
        } catch (Throwable ignored) {}
        networkCallback = null;
        currentNetworkHandle = -1L;
    }

    private void forceReconnectMqttSocket() {
        SSLSocket s = activeSocket;
        if (s != null) {
            try { s.close(); } catch (Exception ignored) {}
        }
    }

    private void scheduleWatchdogAlarm() {
        try {
            AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(this, AzimuteBgWatchdogReceiver.class);
            int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
                : PendingIntent.FLAG_UPDATE_CURRENT;
            PendingIntent pi = PendingIntent.getBroadcast(this, WATCHDOG_REQ_CODE, intent, piFlags);
            long triggerAt = System.currentTimeMillis() + 60_000L;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (am.canScheduleExactAlarms()) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                } else {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                }
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            }
        } catch (Throwable ignored) {}
    }

    private void cancelWatchdogAlarm() {
        try {
            AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(this, AzimuteBgWatchdogReceiver.class);
            int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_NO_CREATE
                : PendingIntent.FLAG_NO_CREATE;
            PendingIntent pi = PendingIntent.getBroadcast(this, WATCHDOG_REQ_CODE, intent, piFlags);
            if (pi != null) {
                am.cancel(pi);
                pi.cancel();
            }
        } catch (Throwable ignored) {}
    }

    private File getPosQueueFile() {
        return new File(getFilesDir(), POS_QUEUE_FILE);
    }

    private void refreshPendingQueueCountFromDisk() {
        synchronized (posQueueLock) {
            File f = getPosQueueFile();
            if (!f.exists()) {
                pendingQueueCount.set(0);
                return;
            }
            int count = 0;
            try (BufferedReader br = new BufferedReader(new FileReader(f))) {
                while (br.readLine() != null) count++;
            } catch (Throwable ignored) {}
            pendingQueueCount.set(count);
        }
    }

    private void enqueuePendingPosPacket(JSONObject pkt) {
        if (pkt == null) return;
        synchronized (posQueueLock) {
            try {
                File f = getPosQueueFile();
                List<String> lines = new ArrayList<>();
                if (f.exists()) {
                    try (BufferedReader br = new BufferedReader(new FileReader(f))) {
                        String ln;
                        while ((ln = br.readLine()) != null) {
                            if (!ln.trim().isEmpty()) lines.add(ln);
                        }
                    } catch (Throwable ignored) {}
                }
                lines.add(pkt.toString());
                while (lines.size() > MAX_QUEUE_POINTS) {
                    lines.remove(0);
                }
                long totalBytes = 0L;
                for (String s : lines) totalBytes += s.length() + 1L;
                while (totalBytes > MAX_QUEUE_BYTES && lines.size() > 1) {
                    String removed = lines.remove(0);
                    totalBytes -= (removed.length() + 1L);
                }
                try (FileWriter fw = new FileWriter(f, false)) {
                    for (String s : lines) {
                        fw.write(s);
                        fw.write('\n');
                    }
                }
                pendingQueueCount.set(lines.size());
                refreshStatusNotificationThrottled();
            } catch (Throwable ignored) {}
        }
    }

    private void drainPendingPosQueue(final OutputStream out) {
        if (drainingQueue || out == null || !mqttConnected || workerStop) return;
        if (roomCode == null || roomCode.isEmpty() || selfUid == null || selfUid.isEmpty()) return;
        drainingQueue = true;
        bgPosPublishExec.execute(() -> {
            try {
                while (!workerStop && mqttConnected && activeOut == out) {
                    List<String> allLines;
                    synchronized (posQueueLock) {
                        File f = getPosQueueFile();
                        if (!f.exists()) {
                            pendingQueueCount.set(0);
                            break;
                        }
                        allLines = new ArrayList<>();
                        try (BufferedReader br = new BufferedReader(new FileReader(f))) {
                            String ln;
                            while ((ln = br.readLine()) != null) {
                                if (!ln.trim().isEmpty()) allLines.add(ln);
                            }
                        }
                        if (allLines.isEmpty()) {
                            pendingQueueCount.set(0);
                            break;
                        }
                    }
                    int batchLimit = Math.min(DRAIN_BATCH_SIZE, allLines.size());
                    int sentCount = 0;
                    String hash = roomTopicHash(roomCode, tenantPrefix);
                    String ns = (tenantPrefix == null || tenantPrefix.isEmpty()) ? "azimute/v3" : tenantPrefix;
                    String topic = ns + "/turno/" + hash;
                    for (int i = 0; i < batchLimit; i++) {
                        if (workerStop || !mqttConnected || activeOut != out) break;
                        String rawJson = allLines.get(i);
                        String token = encryptToken(rawJson);
                        if (token == null) {
                            sentCount++;
                            continue;
                        }
                        try {
                            sendMqttPublish(out, topic, token);
                            sentCount++;
                            Thread.sleep(80L);
                        } catch (Throwable sendErr) {
                            break;
                        }
                    }
                    if (sentCount > 0) {
                        synchronized (posQueueLock) {
                            File f = getPosQueueFile();
                            List<String> remaining = new ArrayList<>();
                            if (f.exists()) {
                                try (BufferedReader br = new BufferedReader(new FileReader(f))) {
                                    String ln;
                                    while ((ln = br.readLine()) != null) {
                                        if (!ln.trim().isEmpty()) remaining.add(ln);
                                    }
                                } catch (Throwable ignored) {}
                            }
                            int drop = Math.min(sentCount, remaining.size());
                            for (int d = 0; d < drop; d++) remaining.remove(0);
                            try (FileWriter fw = new FileWriter(f, false)) {
                                for (String s : remaining) {
                                    fw.write(s);
                                    fw.write('\n');
                                }
                            }
                            pendingQueueCount.set(remaining.size());
                        }
                        refreshStatusNotificationThrottled();
                    }
                    if (sentCount < batchLimit) break;
                    Thread.sleep(250L);
                }
            } catch (Throwable ignored) {
            } finally {
                drainingQueue = false;
            }
        });
    }

    private void publishNativeBackgroundPos(double lat, double lng, float acc) {
        publishNativeBackgroundPos(lat, lng, acc, lastBgSpeed, lastBgBearing, lastBgProvider, latestFixTs > 0L ? latestFixTs : System.currentTimeMillis());
    }

    private void publishNativeBackgroundPos(double lat, double lng, float acc, float speed, float bearing, String provider, long captureTs) {
        if (!running || workerStop || Double.isNaN(lat) || Double.isNaN(lng)) return;
        if (roomCode == null || roomCode.isEmpty() || selfUid == null || selfUid.isEmpty()) return;
        lastBgPosPublishMs = System.currentTimeMillis();
        final long seqId = posSeqCounter.incrementAndGet();
        final long safeTs = captureTs > 0L ? captureTs : lastBgPosPublishMs;
        final JSONObject pkt = new JSONObject();
        try {
            pkt.put("kind", "pos");
            pkt.put("uid", selfUid);
            pkt.put("qra", (selfQra != null && !selfQra.isEmpty()) ? selfQra : "OPERADOR");
            pkt.put("lat", lat);
            pkt.put("lng", lng);
            if (acc > 0f) pkt.put("accuracyM", Math.round(acc));
            if (speed > 0f) pkt.put("speed", speed);
            if (bearing > 0f) pkt.put("bearing", bearing);
            if (provider != null && !provider.isEmpty()) pkt.put("provider", provider);
            pkt.put("seq", seqId);
            pkt.put("coordSource", "native-bg");
            pkt.put("colorId", selfEmergency ? "vermelho" : selfColorId);
            pkt.put("shape", selfShape);
            pkt.put("crewRole", selfCrewRole);
            pkt.put("subroomId", selfSubroomId);
            pkt.put("subroomName", selfSubroomName);
            pkt.put("status", selfEmergency ? "PRIORIDADE SOCORRO" : selfStatus);
            pkt.put("emergency", selfEmergency);
            pkt.put("ts", safeTs);
        } catch (Throwable ignored) {
            return;
        }

        final OutputStream out = activeOut;
        if (out == null || !mqttConnected || !osNetworkAvailable) {
            enqueuePendingPosPacket(pkt);
            return;
        }

        bgPosPublishExec.execute(() -> {
            try {
                String token = encryptToken(pkt.toString());
                if (token == null) return;
                String hash = roomTopicHash(roomCode, tenantPrefix);
                String ns = (tenantPrefix == null || tenantPrefix.isEmpty()) ? "azimute/v3" : tenantPrefix;
                sendMqttPublish(out, ns + "/turno/" + hash, token);
                refreshStatusNotificationThrottled();
            } catch (Throwable ignored) {
                enqueuePendingPosPacket(pkt);
            }
        });
    }

    private void enqueueOrSendEnvelope(JSONObject env) {
        if (env == null) return;
        final OutputStream out = activeOut;
        if (out == null || !mqttConnected || !osNetworkAvailable) {
            enqueuePendingPosPacket(env);
            return;
        }
        bgPosPublishExec.execute(() -> {
            try {
                String token = encryptToken(env.toString());
                if (token == null) return;
                String hash = roomTopicHash(roomCode, tenantPrefix);
                String ns = (tenantPrefix == null || tenantPrefix.isEmpty()) ? "azimute/v3" : tenantPrefix;
                sendMqttPublish(out, ns + "/turno/" + hash, token);
            } catch (Throwable ignored) {
                enqueuePendingPosPacket(env);
            }
        });
    }

    private void teardown() {
        running = false;
        cancelWatchdogAlarm();
        unregisterNetworkWatcher();
        stopBgLocationTracking();
        stopMqttWorker();
        stopBgAprsK1();
        if (rxAudioTrack != null) {
            try { rxAudioTrack.stop(); } catch (Exception ignored) {}
            try { rxAudioTrack.release(); } catch (Exception ignored) {}
            rxAudioTrack = null;
        }
        releaseWifiLock();
        releasePartialWakeLock();
        try { stopForeground(true); } catch (Exception ignored) {}
    }

    private synchronized void startBgAprsK1() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        if (bgAprsBridge == null) {
            bgAprsBridge = new AzimuteAprsAudioBridge(this, pkt -> {
                Intent br = new Intent(ACTION_APRS_RX_PACKET);
                br.setPackage(getPackageName());
                br.putExtra("src", pkt.getFullSrc());
                br.putExtra("srcCall", pkt.srcCall);
                br.putExtra("srcSsid", pkt.srcSsid);
                br.putExtra("dst", pkt.getFullDst());
                br.putExtra("path", pkt.path);
                br.putExtra("info", pkt.info);
                br.putExtra("timestampMs", pkt.timestampMs);
                sendBroadcast(br);

                if (!appInForeground) {
                    showAprsHeadsUpNotification(pkt);
                }
            });
        }
        bgAprsBridge.startRx();
    }

    private synchronized void stopBgAprsK1() {
        if (bgAprsBridge != null) {
            bgAprsBridge.stopRx();
        }
    }

    private void showAprsHeadsUpNotification(AzimuteAprsModem.AprsPacket pkt) {
        try {
            NotificationManager mgr = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (mgr == null) return;
            String chId = "azimute_aprs_rx_v1";
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && mgr.getNotificationChannel(chId) == null) {
                NotificationChannel ch = new NotificationChannel(chId, "Mensagens APRS K1", NotificationManager.IMPORTANCE_HIGH);
                ch.enableVibration(true);
                mgr.createNotificationChannel(ch);
            }
            Intent openApp = new Intent(this, MainActivity.class);
            openApp.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(this, 30431, openApp, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

            Notification notif = new NotificationCompat.Builder(this, chId)
                .setSmallIcon(R.drawable.ic_stat_azimute)
                .setContentTitle("APRS RX • " + pkt.getFullSrc())
                .setContentText(pkt.info)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(pkt.info))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setAutoCancel(true)
                .setContentIntent(pi)
                .build();
            mgr.notify(30431, notif);
        } catch (Exception ignored) {}
    }

    private void ensureBgChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager mgr = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (mgr == null) return;
        NotificationChannel ch = new NotificationChannel(
            CHANNEL_BG_SVC,
            "Localizacao em Segundo Plano",
            NotificationManager.IMPORTANCE_LOW
        );
        ch.setDescription("Mantem captura GNSS e enlace em segundo plano com a tela bloqueada.");
        ch.setShowBadge(false);
        ch.setSound(null, null);
        mgr.createNotificationChannel(ch);
    }

    private String resolveActiveNetLabel() {
        try {
            ConnectivityManager cm = connectivityMgr != null
                ? connectivityMgr
                : (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Network nw = cm.getActiveNetwork();
                NetworkCapabilities caps = nw != null ? cm.getNetworkCapabilities(nw) : null;
                if (caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) return "WIFI";
                if (caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) return "4G";
            }
        } catch (Throwable ignored) {}
        return "4G";
    }

    private void refreshStatusNotificationThrottled() {
        long now = System.currentTimeMillis();
        if (!running || (now - lastNotifUpdateMs) < 10_000L) return;
        lastNotifUpdateMs = now;
        try {
            NotificationManager mgr = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (mgr != null) mgr.notify(NOTIF_ID_BG_SVC, buildForegroundStatusNotification());
        } catch (Throwable ignored) {}
    }

    private Notification buildForegroundStatusNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setAction("br.com.azimute.app.OPEN_GROUP_CHAT");
        openIntent.putExtra("az_open_group_chat", true);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
            ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
            : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pi = PendingIntent.getActivity(this, 9405, openIntent, piFlags);

        long ts = latestFixTs > 0L ? latestFixTs : System.currentTimeMillis();
        String hora = new SimpleDateFormat("HH:mm:ss", Locale.US).format(new Date(ts));
        int pendingCount = getPendingQueueCount();
        boolean offlineNow = isOfflineState();
        String titleText = "AZIMUTE • Sala " + roomCode;
        String routeText;
        if (offlineNow) {
            routeText = pendingCount > 0
                ? ("GPS ativo • sem rede (" + pendingCount + " pendentes)")
                : ("GPS ativo • sem rede • " + hora);
        } else {
            routeText = pendingCount > 0
                ? ("GPS ativo • conectado (" + pendingCount + " na fila)")
                : ("GPS ativo • conectado • " + hora);
        }
        Intent quickPinIntent = new Intent(this, AzimuteBgMqttService.class);
        quickPinIntent.setAction(ACTION_QUICK_PIN);
        PendingIntent quickPinPi = PendingIntent.getService(this, 9406, quickPinIntent, piFlags);

        AzimuteShortcutsConfig cfg = AzimuteShortcutsConfig.load(this);
        RemoteViews rv = new RemoteViews(getPackageName(), R.layout.az_notif_commands_card);
        rv.setTextViewText(R.id.azCmdHeaderSub, offlineNow ? ("GPS ativo • sem rede • " + hora) : ("GPS ativo • conectado • " + hora));

        long nowMs = System.currentTimeMillis();
        if (confirmSlotPending != 0 && nowMs > confirmSlotExpiresAt) {
            confirmSlotPending = 0;
        }
        setupLockCmdBtn(rv, R.id.azCmdBtn1, 1, cfg.lockBtn1Enabled ? cfg.lockBtn1 : "empty", piFlags);
        setupLockCmdBtn(rv, R.id.azCmdBtn2, 2, cfg.lockBtn2Enabled ? cfg.lockBtn2 : "empty", piFlags);
        setupLockCmdBtn(rv, R.id.azCmdBtn3, 3, cfg.lockBtn3Enabled ? cfg.lockBtn3 : "empty", piFlags);
        setupLockCmdBtn(rv, R.id.azCmdBtn4, 4, cfg.lockBtn4Enabled ? cfg.lockBtn4 : "empty", piFlags);

        return new NotificationCompat.Builder(this, CHANNEL_BG_SVC)
            .setSmallIcon(R.drawable.ic_stat_azimute)
            .setColor(0xFFC5A869)
            .setContentTitle(titleText)
            .setContentText(routeText)
            .setCustomContentView(rv)
            .setCustomBigContentView(rv)
            .setStyle(new NotificationCompat.DecoratedCustomViewStyle())
            .setOngoing(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(pi)
            .addAction(R.drawable.ic_stat_azimute, "Marcar Pin", quickPinPi)
            .build();
    }

    private void setupLockCmdBtn(RemoteViews rv, int viewId, int slot, String actionId, int piFlags) {
        if ("empty".equals(actionId)) {
            rv.setViewVisibility(viewId, android.view.View.GONE);
            return;
        }
        rv.setViewVisibility(viewId, android.view.View.VISIBLE);
        boolean confirming = (confirmSlotPending == slot && System.currentTimeMillis() <= confirmSlotExpiresAt);
        String label = confirming ? "Confirmar?" : AzimuteShortcutsConfig.actionLabel(actionId);
        rv.setTextViewText(viewId, label);
        rv.setTextColor(viewId, confirming ? 0xFF0D0D0D : ("none".equals(actionId) ? 0xFF6B7280 : 0xFFF2F2F2));
        rv.setInt(viewId, "setBackgroundColor", confirming ? 0xFFC5A869 : 0xFF161616);

        Intent clkIntent = new Intent(this, AzimuteBgMqttService.class);
        clkIntent.setAction(ACTION_LOCK_BTN_CLICK);
        clkIntent.putExtra("slot", slot);
        PendingIntent clkPi = PendingIntent.getService(this, 9450 + slot, clkIntent, piFlags);
        rv.setOnClickPendingIntent(viewId, clkPi);
    }

    private void refreshCommandsCardNow() {
        try {
            NotificationManager mgr = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (mgr != null && running) mgr.notify(NOTIF_ID_BG_SVC, buildForegroundStatusNotification());
        } catch (Throwable ignored) {}
        AzimuteWidgetsUpdater.updateAll(this);
    }

    private void handleLockButtonClick(int slot) {
        if (slot < 1 || slot > 4) return;
        AzimuteShortcutsConfig cfg = AzimuteShortcutsConfig.load(this);
        String actionId = slot == 1
            ? (cfg.lockBtn1Enabled ? cfg.lockBtn1 : "empty")
            : (slot == 2 ? (cfg.lockBtn2Enabled ? cfg.lockBtn2 : "empty")
            : (slot == 3 ? (cfg.lockBtn3Enabled ? cfg.lockBtn3 : "empty") : (cfg.lockBtn4Enabled ? cfg.lockBtn4 : "empty")));
        if ("none".equals(actionId) || "empty".equals(actionId)) return;

        if ("painel_segurar".equals(cfg.lockProtecao)) {
            try {
                Intent panel = new Intent(this, AzimuteLockPanelActivity.class);
                panel.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                startActivity(panel);
            } catch (Throwable ignored) {}
            return;
        }

        long now = System.currentTimeMillis();
        if (confirmSlotPending == slot && now <= confirmSlotExpiresAt) {
            confirmSlotPending = 0;
            confirmSlotExpiresAt = 0L;
            refreshCommandsCardNow();
            executeCatalogAction(actionId, null);
        } else {
            confirmSlotPending = slot;
            confirmSlotExpiresAt = now + 2500L;
            refreshCommandsCardNow();
            mainHandler.postDelayed(() -> {
                if (confirmSlotPending == slot && System.currentTimeMillis() >= confirmSlotExpiresAt) {
                    confirmSlotPending = 0;
                    refreshCommandsCardNow();
                }
            }, 2600L);
        }
    }

    private void executeCatalogAction(String actionId, Intent srcIntent) {
        if (actionId == null || "none".equals(actionId)) return;
        if ("quick_pin".equals(actionId)) {
            handleQuickPinAction(srcIntent);
        } else if ("mapper_toggle".equals(actionId)) {
            handleMapperToggle();
        } else if ("anote".equals(actionId)) {
            if (anoteListening) stopAnoteRecording();
            else startAnoteRecording(srcIntent);
        } else if ("flashlight".equals(actionId)) {
            toggleTorchNative();
        } else if ("hospital_route".equals(actionId)) {
            try {
                Intent hosp = new Intent(this, MainActivity.class);
                hosp.setAction("br.com.azimute.app.TRIGGER_CATALOG_ACTION");
                hosp.putExtra("az_trigger_action", "hospital_route");
                hosp.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                startActivity(hosp);
                vibratePatternNative(new long[]{0L, 120L, 70L, 120L});
            } catch (Throwable ignored) {}
        }
    }

    private void toggleTorchNative() {
        try {
            CameraManager cm = (CameraManager) getSystemService(Context.CAMERA_SERVICE);
            if (cm == null) return;
            for (String camId : cm.getCameraIdList()) {
                CameraCharacteristics cc = cm.getCameraCharacteristics(camId);
                Boolean hasFlash = cc.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                Integer facing = cc.get(CameraCharacteristics.LENS_FACING);
                if (Boolean.TRUE.equals(hasFlash) && facing != null && facing == CameraCharacteristics.LENS_FACING_BACK) {
                    torchOn = !torchOn;
                    cm.setTorchMode(camId, torchOn);
                    vibratePatternNative(new long[]{0L, 60L});
                    break;
                }
            }
        } catch (Throwable ignored) {}
    }

    private synchronized void startAnoteRecording(Intent srcIntent) {
        if (anoteListening) return;
        ensureQuickPinAndMapperChannels();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                NotificationManager mgr = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (mgr != null && mgr.getNotificationChannel(CHANNEL_ANOTE_CARD) == null) {
                    NotificationChannel ch = new NotificationChannel(CHANNEL_ANOTE_CARD, "ANOTE Gravacao", NotificationManager.IMPORTANCE_LOW);
                    ch.setSound(null, null);
                    mgr.createNotificationChannel(ch);
                }
            } catch (Throwable ignored) {}
        }

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            return;
        }

        anoteListening = true;
        anoteListeningStatic = true;
        anoteStartMs = System.currentTimeMillis();
        anoteLastSpeechMs = anoteStartMs;
        anoteTranscript = "";
        vibratePatternNative(new long[]{0L, 75L});

        try {
            File dir = new File(getFilesDir(), "anote");
            if (!dir.exists()) dir.mkdirs();
            anoteAudioFile = new File(dir, "anote_" + anoteStartMs + ".wav");
        } catch (Throwable ignored) {
            anoteAudioFile = null;
        }

        final File targetWav = anoteAudioFile;
        anoteRecThread = new Thread(() -> {
            AudioRecord ar = null;
            java.io.RandomAccessFile raf = null;
            try {
                int sampleRate = 16000;
                int bufSize = Math.max(4096, AudioRecord.getMinBufferSize(sampleRate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT));
                ar = new AudioRecord(MediaRecorder.AudioSource.MIC, sampleRate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, bufSize);
                if (ar.getState() != AudioRecord.STATE_INITIALIZED) return;
                if (targetWav != null) {
                    raf = new java.io.RandomAccessFile(targetWav, "rw");
                    raf.setLength(0);
                    raf.write(new byte[44]); // placeholder WAV header
                }
                ar.startRecording();
                byte[] buf = new byte[bufSize];
                long totalAudioBytes = 0L;
                while (anoteListening) {
                    int n = ar.read(buf, 0, buf.length);
                    if (n > 0) {
                        if (raf != null) {
                            raf.write(buf, 0, n);
                            totalAudioBytes += n;
                        }
                        double sumSq = 0.0;
                        for (int i = 0; i + 1 < n; i += 2) {
                            short sample = (short) ((buf[i] & 0xFF) | (buf[i + 1] << 8));
                            sumSq += (double) sample * (double) sample;
                        }
                        double rms = Math.sqrt(sumSq / Math.max(1, n / 2));
                        if (rms > 650.0) {
                            anoteLastSpeechMs = System.currentTimeMillis();
                        }
                    }
                }
                if (raf != null) {
                    writeWavHeader(raf, totalAudioBytes, sampleRate, 1, 16);
                }
            } catch (Throwable ignored) {
            } finally {
                try { if (ar != null) { ar.stop(); ar.release(); } } catch (Throwable ignored) {}
                try { if (raf != null) raf.close(); } catch (Throwable ignored) {}
            }
        }, "AzAnoteAudio");
        anoteRecThread.start();

        mainHandler.post(() -> {
            try {
                if (SpeechRecognizer.isRecognitionAvailable(getApplicationContext())) {
                    if (anoteSpeechRecognizer != null) {
                        try { anoteSpeechRecognizer.destroy(); } catch (Throwable ignored) {}
                    }
                    anoteSpeechRecognizer = SpeechRecognizer.createSpeechRecognizer(getApplicationContext());
                    anoteSpeechRecognizer.setRecognitionListener(new RecognitionListener() {
                        @Override public void onReadyForSpeech(Bundle params) {}
                        @Override public void onBeginningOfSpeech() { anoteLastSpeechMs = System.currentTimeMillis(); }
                        @Override public void onRmsChanged(float rmsdB) {
                            if (rmsdB > 4.0f) anoteLastSpeechMs = System.currentTimeMillis();
                        }
                        @Override public void onBufferReceived(byte[] buffer) {}
                        @Override public void onEndOfSpeech() {}
                        @Override public void onError(int error) {}
                        @Override public void onResults(Bundle results) {
                            ArrayList<String> list = results != null ? results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) : null;
                            if (list != null && !list.isEmpty()) anoteTranscript = list.get(0);
                        }
                        @Override public void onPartialResults(Bundle partialResults) {
                            ArrayList<String> list = partialResults != null ? partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) : null;
                            if (list != null && !list.isEmpty()) anoteTranscript = list.get(0);
                        }
                        @Override public void onEvent(int eventType, Bundle params) {}
                    });
                    Intent recInt = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                    recInt.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                    recInt.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR");
                    recInt.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                    recInt.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
                    anoteSpeechRecognizer.startListening(recInt);
                }
            } catch (Throwable ignored) {}
        });

        mainHandler.removeCallbacks(anoteTickRunnable);
        mainHandler.post(anoteTickRunnable);
    }

    private synchronized void stopAnoteRecording() {
        if (!anoteListening) return;
        anoteListening = false;
        anoteListeningStatic = false;
        mainHandler.removeCallbacks(anoteTickRunnable);

        mainHandler.post(() -> {
            try {
                if (anoteSpeechRecognizer != null) {
                    anoteSpeechRecognizer.stopListening();
                }
            } catch (Throwable ignored) {}
        });

        try {
            if (anoteRecThread != null) {
                anoteRecThread.join(600L);
                anoteRecThread = null;
            }
        } catch (Throwable ignored) {}

        try {
            NotificationManager mgr = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (mgr != null) mgr.cancel(NOTIF_ID_ANOTE_CARD);
        } catch (Throwable ignored) {}

        vibratePatternNative(new long[]{0L, 70L, 80L, 70L}); // 2 curtas ao salvar nota

        try {
            SharedPreferences sp = getSharedPreferences(PREFS_ANOTE_NOTES, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(sp.getString("items", "[]"));
            JSONObject obj = new JSONObject();
            obj.put("id", "anote_" + System.currentTimeMillis());
            obj.put("rawText", anoteTranscript != null ? anoteTranscript : "");
            obj.put("audioPath", anoteAudioFile != null && anoteAudioFile.exists() ? anoteAudioFile.getAbsolutePath() : "");
            if (!Double.isNaN(lastBgLat) && !Double.isNaN(lastBgLng)) {
                obj.put("lat", lastBgLat);
                obj.put("lng", lastBgLng);
                obj.put("precisao", Math.round(lastBgAcc));
            }
            obj.put("ts", System.currentTimeMillis());
            arr.put(obj);
            sp.edit().putString("items", arr.toString()).apply();

            String hora = new SimpleDateFormat("HH:mm", Locale.US).format(new Date());
            NotificationManager mgr = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (mgr != null) {
                Notification savedNotif = new NotificationCompat.Builder(this, CHANNEL_QUICK_PIN)
                    .setSmallIcon(R.drawable.ic_stat_azimute)
                    .setColor(0xFFC5A869)
                    .setContentTitle("ANOTE salvo em " + hora)
                    .setContentText(anoteTranscript != null && !anoteTranscript.isEmpty() ? anoteTranscript : "Áudio bruto salvo para revisão.")
                    .setAutoCancel(true)
                    .setSilent(true)
                    .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                    .build();
                mgr.notify(NOTIF_ID_ANOTE_SAVED, savedNotif);
            }
        } catch (Throwable ignored) {}
    }

    private void updateAnoteCardNotification() {
        try {
            long sec = Math.max(0L, (System.currentTimeMillis() - anoteStartMs) / 1000L);
            String timer = String.format(Locale.US, "%02d:%02d · ANOTE", sec / 60L, sec % 60L);
            RemoteViews rv = new RemoteViews(getPackageName(), R.layout.az_notif_anote_card);
            rv.setTextViewText(R.id.azAnoteNotifTitle, "Ouvindo...");
            rv.setTextViewText(R.id.azAnoteNotifTimer, timer);

            int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
                : PendingIntent.FLAG_UPDATE_CURRENT;
            Intent stopInt = new Intent(this, AzimuteBgMqttService.class);
            stopInt.setAction(ACTION_ANOTE_STOP);
            PendingIntent stopPi = PendingIntent.getService(this, 9421, stopInt, piFlags);
            rv.setOnClickPendingIntent(R.id.azAnoteStopBtn, stopPi);

            Notification notif = new NotificationCompat.Builder(this, CHANNEL_ANOTE_CARD)
                .setSmallIcon(R.drawable.ic_stat_azimute)
                .setColor(0xFFC5A869)
                .setCustomContentView(rv)
                .setCustomBigContentView(rv)
                .setStyle(new NotificationCompat.DecoratedCustomViewStyle())
                .setOngoing(true)
                .setSilent(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .build();
            NotificationManager mgr = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (mgr != null) mgr.notify(NOTIF_ID_ANOTE_CARD, notif);
        } catch (Throwable ignored) {}
    }

    private static void writeWavHeader(java.io.RandomAccessFile raf, long totalAudioLen, long sampleRate, int channels, int bitsPerSample) throws IOException {
        long totalDataLen = totalAudioLen + 36;
        long byteRate = sampleRate * channels * bitsPerSample / 8;
        byte[] header = new byte[44];
        header[0] = 'R'; header[1] = 'I'; header[2] = 'F'; header[3] = 'F';
        header[4] = (byte) (totalDataLen & 0xff);
        header[5] = (byte) ((totalDataLen >> 8) & 0xff);
        header[6] = (byte) ((totalDataLen >> 16) & 0xff);
        header[7] = (byte) ((totalDataLen >> 24) & 0xff);
        header[8] = 'W'; header[9] = 'A'; header[10] = 'V'; header[11] = 'E';
        header[12] = 'f'; header[13] = 'm'; header[14] = 't'; header[15] = ' ';
        header[16] = 16; header[17] = 0; header[18] = 0; header[19] = 0;
        header[20] = 1; header[21] = 0;
        header[22] = (byte) channels; header[23] = 0;
        header[24] = (byte) (sampleRate & 0xff);
        header[25] = (byte) ((sampleRate >> 8) & 0xff);
        header[26] = (byte) ((sampleRate >> 16) & 0xff);
        header[27] = (byte) ((sampleRate >> 24) & 0xff);
        header[28] = (byte) (byteRate & 0xff);
        header[29] = (byte) ((byteRate >> 8) & 0xff);
        header[30] = (byte) ((byteRate >> 16) & 0xff);
        header[31] = (byte) ((byteRate >> 24) & 0xff);
        header[32] = (byte) (channels * bitsPerSample / 8); header[33] = 0;
        header[34] = (byte) bitsPerSample; header[35] = 0;
        header[36] = 'd'; header[37] = 'a'; header[38] = 't'; header[39] = 'a';
        header[40] = (byte) (totalAudioLen & 0xff);
        header[41] = (byte) ((totalAudioLen >> 8) & 0xff);
        header[42] = (byte) ((totalAudioLen >> 16) & 0xff);
        header[43] = (byte) ((totalAudioLen >> 24) & 0xff);
        raf.seek(0);
        raf.write(header, 0, 44);
    }

    private void vibratePatternNative(long[] pattern) {
        try {
            Vibrator v = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null) v = vm.getDefaultVibrator();
            } else {
                v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (v == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                v.vibrate(VibrationEffect.createWaveform(pattern, -1));
            } else {
                v.vibrate(pattern, -1);
            }
        } catch (Throwable ignored) {}
    }

    private void ensureQuickPinAndMapperChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try {
            NotificationManager mgr = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (mgr == null) return;
            NotificationChannel qCh = new NotificationChannel(CHANNEL_QUICK_PIN, "Pin Rápido", NotificationManager.IMPORTANCE_DEFAULT);
            qCh.setDescription("Confirmação discreta de marcação rápida de ponto.");
            qCh.setSound(null, null);
            mgr.createNotificationChannel(qCh);

            NotificationChannel mCh = new NotificationChannel(CHANNEL_MAPPER_CARD, "Mapeador na Tela de Bloqueio", NotificationManager.IMPORTANCE_LOW);
            mCh.setDescription("Controles do Mapeador com a tela bloqueada.");
            mCh.setSound(null, null);
            mgr.createNotificationChannel(mCh);
        } catch (Throwable ignored) {}
    }

    private void handleQuickPinAction(Intent intent) {
        ensureQuickPinAndMapperChannels();
        double lat = intent != null ? intent.getDoubleExtra("lat", Double.NaN) : Double.NaN;
        double lng = intent != null ? intent.getDoubleExtra("lng", Double.NaN) : Double.NaN;
        float acc = intent != null ? intent.getFloatExtra("acc", 999f) : 999f;
        long ts = intent != null ? intent.getLongExtra("ts", 0L) : 0L;

        if (Double.isNaN(lat) || Double.isNaN(lng)) {
            if (!Double.isNaN(lastBgLat) && !Double.isNaN(lastBgLng)) {
                lat = lastBgLat; lng = lastBgLng; acc = lastBgAcc; ts = latestFixTs;
            } else {
                try {
                    SharedPreferences sp = getSharedPreferences(PREFS_LAST_FIX, Context.MODE_PRIVATE);
                    lat = Double.longBitsToDouble(sp.getLong("lat", Double.doubleToRawLongBits(Double.NaN)));
                    lng = Double.longBitsToDouble(sp.getLong("lng", Double.doubleToRawLongBits(Double.NaN)));
                    acc = sp.getFloat("acc", 999f);
                    ts = sp.getLong("ts", System.currentTimeMillis());
                } catch (Throwable ignored) {}
            }
        }
        if (Double.isNaN(lat) || Double.isNaN(lng)) {
            vibratePatternNative(new long[]{0L, 180L});
            return;
        }
        if (ts <= 0L) ts = System.currentTimeMillis();
        String pinId = "qpin_" + ts;

        try {
            SharedPreferences spPins = getSharedPreferences(PREFS_QUICK_PINS, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(spPins.getString("items", "[]"));
            JSONObject obj = new JSONObject();
            obj.put("id", pinId);
            obj.put("lat", lat);
            obj.put("lng", lng);
            obj.put("ts", ts);
            obj.put("precisao", Math.round(acc));
            obj.put("nome", "Pin rápido");
            obj.put("pendenteEdicao", true);
            arr.put(obj);
            spPins.edit().putString("items", arr.toString()).apply();
        } catch (Throwable ignored) {}

        // Publica via MQTT se conectado
        try {
            if (roomCode != null && !roomCode.isEmpty() && !isOfflineState()) {
                JSONObject pinObj = new JSONObject();
                pinObj.put("id", pinId);
                pinObj.put("type", "custom");
                pinObj.put("label", "Pin rápido");
                pinObj.put("rawTitle", "Pin rápido");
                pinObj.put("colorHex", "#C5A869");
                pinObj.put("iconId", "padrao");
                pinObj.put("pendenteEdicao", true);
                pinObj.put("lat", lat);
                pinObj.put("lng", lng);
                JSONObject env = new JSONObject();
                env.put("kind", "pin");
                env.put("uid", selfUid);
                env.put("pin", pinObj);
                enqueueOrSendEnvelope(env);
            }
        } catch (Throwable ignored) {}

        // 2 vibracoes curtas e secas
        vibratePatternNative(new long[]{0L, 55L, 65L, 55L});

        try {
            String hora = new SimpleDateFormat("HH:mm", Locale.US).format(new Date(ts));
            String coordStr = String.format(Locale.US, "%.5f, %.5f · precisao ~%d m", lat, lng, Math.max(1, Math.round(acc)));
            Intent editIntent = new Intent(this, MainActivity.class);
            editIntent.setAction("br.com.azimute.app.EDIT_QUICK_PIN");
            editIntent.putExtra("az_edit_quick_pin_id", pinId);
            editIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
                : PendingIntent.FLAG_UPDATE_CURRENT;
            PendingIntent editPi = PendingIntent.getActivity(this, 9411, editIntent, piFlags);

            Notification notif = new NotificationCompat.Builder(this, CHANNEL_QUICK_PIN)
                .setSmallIcon(R.drawable.ic_stat_azimute)
                .setColor(0xFFC5A869)
                .setContentTitle("Pin rápido marcado em " + hora)
                .setContentText(coordStr)
                .setAutoCancel(true)
                .setSilent(true)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setContentIntent(editPi)
                .addAction(R.drawable.ic_stat_azimute, "Editar", editPi)
                .build();
            NotificationManager mgr = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (mgr != null) mgr.notify(NOTIF_ID_QUICK_PIN, notif);
        } catch (Throwable ignored) {}
    }

    private void handleMapperToggle() {
        if (!mapperRecording) {
            ensureQuickPinAndMapperChannels();
            mapperRecording = true;
            mapperPaused = false;
            mapperStartMs = System.currentTimeMillis();
            mapperPausedAccumMs = 0L;
            mapperPauseAtMs = 0L;
            mapperDistM = 0.0;
            synchronized (mapperPoints) {
                mapperPoints.clear();
                if (!Double.isNaN(lastBgLat) && !Double.isNaN(lastBgLng)) {
                    mapperPoints.add(new double[]{lastBgLat, lastBgLng, lastBgAcc});
                }
            }
            vibratePatternNative(new long[]{0L, 320L}); // 1 longa
            mainHandler.removeCallbacks(mapperTickRunnable);
            mainHandler.post(mapperTickRunnable);
        } else {
            handleMapperStop();
        }
    }

    private void handleMapperPauseResume() {
        if (!mapperRecording) return;
        long now = System.currentTimeMillis();
        if (!mapperPaused) {
            mapperPaused = true;
            mapperPauseAtMs = now;
        } else {
            mapperPaused = false;
            if (mapperPauseAtMs > 0L) mapperPausedAccumMs += (now - mapperPauseAtMs);
            mapperPauseAtMs = 0L;
        }
        updateMapperCardNotification();
    }

    private void handleMapperStop() {
        if (!mapperRecording) return;
        mapperRecording = false;
        mapperPaused = false;
        mainHandler.removeCallbacks(mapperTickRunnable);
        vibratePatternNative(new long[]{0L, 320L, 85L, 70L}); // 1 longa + 1 curta

        try {
            synchronized (mapperPoints) {
                if (mapperPoints.size() >= 2) {
                    SharedPreferences spDrafts = getSharedPreferences(PREFS_MAPPER_DRAFTS, Context.MODE_PRIVATE);
                    JSONArray drafts = new JSONArray(spDrafts.getString("items", "[]"));
                    JSONArray ptsArr = new JSONArray();
                    for (double[] pt : mapperPoints) {
                        JSONArray p = new JSONArray();
                        p.put(pt[1]); // lng
                        p.put(pt[0]); // lat
                        ptsArr.put(p);
                    }
                    JSONObject tr = new JSONObject();
                    tr.put("id", "trilha_bg_" + System.currentTimeMillis());
                    tr.put("status", "rascunho");
                    tr.put("createdAt", System.currentTimeMillis());
                    tr.put("distM", Math.round(mapperDistM));
                    tr.put("pontos", ptsArr);
                    drafts.put(tr);
                    spDrafts.edit().putString("items", drafts.toString()).apply();
                }
                mapperPoints.clear();
            }
        } catch (Throwable ignored) {}

        try {
            NotificationManager mgr = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (mgr != null) mgr.cancel(NOTIF_ID_MAPPER_CARD);
        } catch (Throwable ignored) {}
    }

    private void recordMapperPointIfActive(double lat, double lng, float acc) {
        if (!mapperRecording || mapperPaused || Double.isNaN(lat) || Double.isNaN(lng)) return;
        synchronized (mapperPoints) {
            if (mapperPoints.isEmpty()) {
                mapperPoints.add(new double[]{lat, lng, acc});
                return;
            }
            double[] last = mapperPoints.get(mapperPoints.size() - 1);
            float[] res = new float[1];
            Location.distanceBetween(last[0], last[1], lat, lng, res);
            double dM = res[0];
            double minStepM = Math.max(2.5, Math.min(18.0, acc * 0.7));
            if (dM >= minStepM) {
                mapperPoints.add(new double[]{lat, lng, acc});
                mapperDistM += dM;
            }
        }
    }

    private void updateMapperCardNotification() {
        if (!mapperRecording) return;
        try {
            ensureQuickPinAndMapperChannels();
            long now = System.currentTimeMillis();
            long elapsedMs = (mapperPaused && mapperPauseAtMs > 0L ? mapperPauseAtMs : now) - mapperStartMs - mapperPausedAccumMs;
            long sec = Math.max(0L, elapsedMs / 1000L);
            String timerStr = String.format(Locale.US, "%02d:%02d", sec / 60L, sec % 60L);
            String distStr = Math.round(mapperDistM) + " m";

            int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
                : PendingIntent.FLAG_UPDATE_CURRENT;
            Intent pauseInt = new Intent(this, AzimuteBgMqttService.class);
            pauseInt.setAction(ACTION_MAPPER_PAUSE_RESUME);
            PendingIntent pausePi = PendingIntent.getService(this, 9413, pauseInt, piFlags);

            Intent stopInt = new Intent(this, AzimuteBgMqttService.class);
            stopInt.setAction(ACTION_MAPPER_STOP);
            PendingIntent stopPi = PendingIntent.getService(this, 9414, stopInt, piFlags);

            RemoteViews rv = new RemoteViews(getPackageName(), R.layout.az_notif_mapper_card);
            rv.setTextViewText(R.id.azMapperNotifState, mapperPaused ? "|| PAUSADO" : "● GRAVANDO GPS");
            rv.setTextViewText(R.id.azMapperNotifTimer, timerStr);
            rv.setTextViewText(R.id.azMapperNotifDist, distStr);
            rv.setTextViewText(R.id.azMapperNotifPauseBtn, mapperPaused ? "▶" : "II");
            rv.setOnClickPendingIntent(R.id.azMapperNotifPauseBtn, pausePi);
            rv.setOnClickPendingIntent(R.id.azMapperNotifStopBtn, stopPi);

            Notification notif = new NotificationCompat.Builder(this, CHANNEL_MAPPER_CARD)
                .setSmallIcon(R.drawable.ic_stat_azimute)
                .setColor(0xFFC5A869)
                .setCustomContentView(rv)
                .setCustomBigContentView(rv)
                .setStyle(new NotificationCompat.DecoratedCustomViewStyle())
                .setOngoing(true)
                .setSilent(true)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .build();
            NotificationManager mgr = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (mgr != null) mgr.notify(NOTIF_ID_MAPPER_CARD, notif);
        } catch (Throwable ignored) {}
    }

    private void stopMqttWorker() {
        workerStop = true;
        mqttConnected = false;
        wakeMqttLoopWait();
        if (activeSocket != null) {
            try { activeSocket.close(); } catch (Exception ignored) {}
            activeSocket = null;
        }
        if (mqttThread != null) {
            mqttThread.interrupt();
            mqttThread = null;
        }
    }

    private void restartMqttWorker() {
        stopMqttWorker();
        if (roomCode == null || roomCode.isEmpty()) return;
        workerStop = false;
        mqttThread = new Thread(this::runMqttLoop, "AzimuteBgMqtt");
        mqttThread.start();
    }

    private SSLSocket connectTlsWithPortFallback() throws IOException {
        int primaryPort = brokerPort > 0 ? brokerPort : DEFAULT_BROKER_PORT;
        int[] ports = (primaryPort == 443) ? new int[]{443, DEFAULT_BROKER_PORT} : new int[]{primaryPort};
        IOException lastErr = null;
        for (int p : ports) {
            SSLSocket s = null;
            try {
                s = (SSLSocket) SSLSocketFactory.getDefault().createSocket();
                s.connect(new InetSocketAddress(brokerHost, p), 8000);
                s.setSoTimeout(30_000);
                s.setKeepAlive(true);
                s.setTcpNoDelay(true);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && brokerHost != null && !brokerHost.matches("^[0-9.:]+$")) {
                    SSLParameters sslParams = s.getSSLParameters();
                    sslParams.setServerNames(Collections.singletonList(new SNIHostName(brokerHost)));
                    s.setSSLParameters(sslParams);
                }
                s.startHandshake();
                return s;
            } catch (IOException ex) {
                lastErr = ex;
                if (s != null) try { s.close(); } catch (Exception ignored) {}
            }
        }
        throw lastErr != null ? lastErr : new IOException("TLS connect failed");
    }

    private void runMqttLoop() {
        mqttBackoffIndex = 0;
        while (!workerStop) {
            if (!osNetworkAvailable) {
                mqttConnected = false;
                refreshStatusNotificationThrottled();
                synchronized (mqttLoopWaitLock) {
                    if (!workerStop && !osNetworkAvailable) {
                        try { mqttLoopWaitLock.wait(30_000L); } catch (InterruptedException ignored) { break; }
                    }
                }
                continue;
            }
            SSLSocket sock = null;
            try {
                sock = connectTlsWithPortFallback();
                activeSocket = sock;

                OutputStream out = sock.getOutputStream();
                InputStream in = sock.getInputStream();
                String cleanUid = (selfUid != null ? selfUid.replaceAll("[^a-zA-Z0-9]", "") : "");
                if (cleanUid.length() > 16) cleanUid = cleanUid.substring(0, 16);
                String clientId = "azbg_" + (cleanUid.isEmpty() ? "op" : cleanUid);
                sendMqttConnect(out, clientId);
                readMqttPacket(in);
                activeOut = out;
                mqttConnected = true;
                mqttBackoffIndex = 0;
                lastServerRxMs = System.currentTimeMillis();
                pingSentAtMs = 0L;
                refreshStatusNotificationThrottled();

                String hash = roomTopicHash(roomCode, tenantPrefix);
                String ns = (tenantPrefix == null || tenantPrefix.isEmpty()) ? "azimute/v3" : tenantPrefix;
                sendMqttSubscribe(out, ns + "/turno/" + hash, 1);
                sendMqttSubscribe(out, ns + "/pcm/" + hash, 2);
                try {
                    SharedPreferences spRem = getSharedPreferences("azimute_remote_sec", Context.MODE_PRIVATE);
                    String remPol = spRem.getString("policeNumber", "").trim();
                    if (!remPol.isEmpty()) {
                        sendMqttSubscribe(out, "azimute/device/" + remPol + "/remote", 3);
                    }
                } catch (Exception ignored) {}

                drainPendingPosQueue(out);
                if (shouldPublishNativelyNow() && !Double.isNaN(lastBgLat) && !Double.isNaN(lastBgLng)) {
                    publishNativeBackgroundPos(lastBgLat, lastBgLng, lastBgAcc);
                }

                long lastPing = System.currentTimeMillis();
                while (!workerStop && !sock.isClosed()) {
                    long now = System.currentTimeMillis();
                    if (pingSentAtMs > 0L && lastServerRxMs < pingSentAtMs && (now - pingSentAtMs) > 10_000L) {
                        throw new SocketTimeoutException("PINGRESP timeout");
                    }
                    if (now - lastPing >= 20_000L) {
                        synchronized (mqttWriteLock) {
                            out.write(new byte[]{(byte) 0xC0, 0x00});
                            out.flush();
                        }
                        pingSentAtMs = now;
                        lastPing = now;
                    }
                    if (shouldPublishNativelyNow() && !Double.isNaN(lastBgLat) && !Double.isNaN(lastBgLng) && (now - lastBgPosPublishMs >= 10_000L)) {
                        publishNativeBackgroundPos(lastBgLat, lastBgLng, lastBgAcc);
                    }
                    try {
                        MqttFrame frame = readMqttPacket(in);
                        lastServerRxMs = System.currentTimeMillis();
                        if ((frame.type & 0xf0) == 0xD0) {
                            pingSentAtMs = 0L;
                        } else if ((frame.type & 0xf0) == 0x30) {
                            handleIncomingPublish(out, frame.type, frame.payload);
                        }
                    } catch (SocketTimeoutException timeoutEx) {
                        if (pingSentAtMs > 0L && lastServerRxMs < pingSentAtMs && (System.currentTimeMillis() - pingSentAtMs) > 10_000L) {
                            throw timeoutEx;
                        }
                        if (System.currentTimeMillis() - lastServerRxMs > 55_000L) throw timeoutEx;
                    }
                }
            } catch (Exception ignored) {
            } finally {
                mqttConnected = false;
                activeOut = null;
                if (sock != null) try { sock.close(); } catch (Exception ignored) {}
                activeSocket = null;
                refreshStatusNotificationThrottled();
            }
            if (!workerStop) {
                int stepIdx = Math.min(mqttBackoffIndex, MQTT_BACKOFF_STEPS_MS.length - 1);
                int waitMs = MQTT_BACKOFF_STEPS_MS[stepIdx];
                if (mqttBackoffIndex < MQTT_BACKOFF_STEPS_MS.length - 1) {
                    mqttBackoffIndex++;
                }
                synchronized (mqttLoopWaitLock) {
                    if (!workerStop) {
                        try { mqttLoopWaitLock.wait(waitMs); } catch (InterruptedException ignored) { break; }
                    }
                }
            }
        }
    }

    private void handleIncomingPublish(OutputStream out, int headerFlags, byte[] body) {
        if (body.length < 3) return;
        int tLen = ((body[0] & 0xff) << 8) | (body[1] & 0xff);
        int idx = 2 + tLen;
        if (idx > body.length) return;
        String topic = new String(body, 2, tLen, StandardCharsets.UTF_8);
        if ((headerFlags & 0x06) > 0) idx += 2;
        if (idx >= body.length) return;

        if (topic.startsWith("azimute/device/") && topic.endsWith("/remote")) {
            String rawJson = new String(body, idx, body.length - idx, StandardCharsets.UTF_8);
            handleBackgroundRemoteSecurityCommand(out, rawJson);
            return;
        }
        if (topic.contains("/pcm/")) {
            byte[] wirePcm = Arrays.copyOfRange(body, idx, body.length);
            handleBackgroundPcm(wirePcm);
            return;
        }
        String token = new String(body, idx, body.length - idx, StandardCharsets.UTF_8);
        String jsonStr = decryptToken(token);
        if (jsonStr == null) return;
        try {
            JSONObject pkt = new JSONObject(jsonStr);
            String uid = pkt.optString("uid", "");
            if (!selfUid.isEmpty() && selfUid.equals(uid)) return;
            String kind = pkt.optString("kind", "");
            String qra = pkt.optString("qra", "OPERADOR");
            boolean isEm = pkt.optBoolean("emergency", false) || pkt.optBoolean("isEmergency", false);
            if ("enlace_ping".equals(kind)) {
                String pingId = pkt.optString("pingId", "");
                String targetUid = pkt.optString("targetUid", "");
                if (!pingId.isEmpty() && (targetUid.isEmpty() || targetUid.equals(selfUid)) && out != null) {
                    JSONObject ack = new JSONObject();
                    ack.put("kind", "enlace_ack");
                    ack.put("pingId", pingId);
                    ack.put("uid", selfUid);
                    ack.put("qra", (selfQra != null && !selfQra.isEmpty()) ? selfQra : "OPERADOR");
                    ack.put("targetUid", uid);
                    ack.put("colorId", selfEmergency ? "vermelho" : selfColorId);
                    ack.put("audioReady", false);
                    ack.put("ts", System.currentTimeMillis());
                    String ackTok = encryptToken(ack.toString());
                    if (ackTok != null) {
                        String hash = roomTopicHash(roomCode, tenantPrefix);
                        String ns = (tenantPrefix == null || tenantPrefix.isEmpty()) ? "azimute/v3" : tenantPrefix;
                        sendMqttPublish(out, ns + "/turno/" + hash, ackTok);
                    }
                }
            } else if ("msg".equals(kind) || "photo_msg".equals(kind) || "alert".equals(kind) || isEm) {
                String txt = pkt.optString("text", "photo_msg".equals(kind) ? "Registro fotografico" : (isEm ? "ALERTA PRIORIDADE SOCORRO" : "Alerta na sala"));
                dispatchHeadsUpNotification(qra, txt, System.currentTimeMillis());
            } else if ("pos".equals(kind) && "PRIORIDADE SOCORRO".equalsIgnoreCase(pkt.optString("status", ""))) {
                dispatchHeadsUpNotification(qra, "PRIORIDADE SOCORRO • Solicitacao imediata", System.currentTimeMillis());
            }
        } catch (Exception ignored) {}
    }

    private void handleBackgroundRemoteSecurityCommand(OutputStream out, String rawJson) {
        try {
            JSONObject cmd = new JSONObject(rawJson);
            String action = cmd.optString("action", "").trim().toLowerCase(Locale.US);
            String targetPol = cmd.optString("targetPol", "").trim();
            SharedPreferences sp = getSharedPreferences("azimute_remote_sec", Context.MODE_PRIVATE);
            String myPol = sp.getString("policeNumber", "").trim();
            String myPassHash = sp.getString("passwordHash", "").trim();
            if (!myPol.isEmpty() && !targetPol.isEmpty() && !myPol.equals(targetPol)) return;
            String polOut = !targetPol.isEmpty() ? targetPol : myPol;

            if ("alarm".equals(action)) {
                triggerBackgroundAlarmMax();
                dispatchHeadsUpNotification("SEGURANCA REMOTA", "Alarme de localizacao acionado", System.currentTimeMillis());
            } else if ("stop_alarm".equals(action)) {
                stopBackgroundAlarm();
            } else if ("flash".equals(action)) {
                triggerBackgroundFlashStrobe();
            } else if ("locate".equals(action) && !polOut.isEmpty()) {
                LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
                Location best = null;
                if (lm != null) {
                    try { best = lm.getLastKnownLocation(LocationManager.GPS_PROVIDER); } catch (Throwable ignored) {}
                    if (best == null) {
                        try { best = lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER); } catch (Throwable ignored) {}
                    }
                }
                if (best != null && out != null) {
                    JSONObject ack = new JSONObject();
                    ack.put("isAck", true);
                    ack.put("action", "locate");
                    ack.put("status", "ok");
                    ack.put("targetPol", polOut);
                    ack.put("lat", best.getLatitude());
                    ack.put("lng", best.getLongitude());
                    ack.put("accuracy", best.getAccuracy());
                    ack.put("ts", System.currentTimeMillis());
                    sendMqttPublish(out, "azimute/device/" + polOut + "/remote_ack", ack.toString());
                }
            } else if ("wipe".equals(action)) {
                String authHash = cmd.optString("authHash", "").trim();
                if (!myPassHash.isEmpty() && myPassHash.equals(authHash)) {
                    stopBackgroundAlarm();
                    sp.edit().clear().apply();
                    deleteRecursiveSafe(getCacheDir());
                    mainHandler.post(() -> {
                        try { android.webkit.WebStorage.getInstance().deleteAllData(); } catch (Throwable ignored) {}
                        try { android.webkit.CookieManager.getInstance().removeAllCookies(null); } catch (Throwable ignored) {}
                    });
                    dispatchHeadsUpNotification("SEGURANCA AZIMUTE", "Dados locais apagados remotamente.", System.currentTimeMillis());
                }
            }
        } catch (Throwable ignored) {}
    }

    private void triggerBackgroundAlarmMax() {
        mainHandler.post(() -> {
            try {
                stopBackgroundAlarm();
                AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
                if (am != null) {
                    am.setStreamVolume(AudioManager.STREAM_ALARM, am.getStreamMaxVolume(AudioManager.STREAM_ALARM), 0);
                }
                Uri u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
                if (u == null) u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
                Ringtone rt = u != null ? RingtoneManager.getRingtone(getApplicationContext(), u) : null;
                if (rt != null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        rt.setAudioAttributes(new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ALARM)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build());
                        rt.setLooping(true);
                    } else {
                        @SuppressWarnings("deprecation")
                        int st = AudioManager.STREAM_ALARM;
                        rt.setStreamType(st);
                    }
                    rt.play();
                    activeRemoteRingtone = rt;
                }
            } catch (Throwable ignored) {}
        });
    }

    private void stopBackgroundAlarm() {
        try {
            if (activeRemoteRingtone != null) {
                activeRemoteRingtone.stop();
                activeRemoteRingtone = null;
            }
        } catch (Throwable ignored) {}
    }

    private void triggerBackgroundFlashStrobe() {
        new Thread(() -> {
            try {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
                CameraManager cm = (CameraManager) getSystemService(Context.CAMERA_SERVICE);
                if (cm == null) return;
                String backCam = null;
                for (String cid : cm.getCameraIdList()) {
                    Boolean hf = cm.getCameraCharacteristics(cid).get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                    if (Boolean.TRUE.equals(hf)) { backCam = cid; break; }
                }
                if (backCam == null) return;
                for (int i = 0; i < 8 && !workerStop; i++) {
                    cm.setTorchMode(backCam, (i % 2) == 0);
                    Thread.sleep(360L);
                }
                cm.setTorchMode(backCam, false);
            } catch (Throwable ignored) {}
        }, "AzBgTorchStrobe").start();
    }

    private void sendMqttPublish(OutputStream out, String topic, String payload) throws IOException {
        byte[] tb = topic.getBytes(StandardCharsets.UTF_8);
        byte[] pb = payload.getBytes(StandardCharsets.UTF_8);
        ByteArrayOutputStream p = new ByteArrayOutputStream();
        p.write((tb.length >> 8) & 0xff);
        p.write(tb.length & 0xff);
        p.write(tb);
        p.write(pb);
        writePacket(out, 0x30, p.toByteArray());
    }

    private static void deleteRecursiveSafe(java.io.File f) {
        if (f == null || !f.exists()) return;
        if (f.isDirectory()) {
            java.io.File[] kids = f.listFiles();
            if (kids != null) {
                for (java.io.File k : kids) deleteRecursiveSafe(k);
            }
        }
        try { f.delete(); } catch (Throwable ignored) {}
    }

    private void handleBackgroundPcm(byte[] wireBytes) {
        if (wireBytes == null || wireBytes.length < 18 || wireBytes[0] != 'A' || wireBytes[1] != 'Z' || wireBytes[2] != '1' || aesRoomKey == null) {
            return;
        }
        byte[] plain;
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, aesRoomKey, new GCMParameterSpec(128, wireBytes, 3, 12));
            plain = c.doFinal(wireBytes, 15, wireBytes.length - 15);
        } catch (Exception ignored) {
            return;
        }
        if (plain == null || plain.length <= 34) return;
        String senderUid = parseFixedHeaderStr(plain, 0, 16);
        if (senderUid.isEmpty() || senderUid.equals(selfUid)) return;
        String senderQra = parseFixedHeaderStr(plain, 16, 16);
        if (senderQra.isEmpty()) senderQra = "EQUIPE";

        long now = System.currentTimeMillis();
        Long last = lastPttNotifByUid.get(senderUid);
        if (last == null || now - last > 4000L) {
            lastPttNotifByUid.put(senderUid, now);
            dispatchHeadsUpNotification(senderQra, "Transmissao de Voz PTT", now);
        }

        // Regra obrigatoria de sigilo: PTT automatico so toca com fone conectado
        if (!AzimuteNativePlugin.hasConnectedHeadphones(this)) return;
        int hdrSize = (plain.length > 50 && plain[32] == 0x41 && plain[33] == 0x5A) ? 48 : 32;
        int pcmLen = (plain.length - hdrSize) & ~1;
        if (pcmLen <= 0) return;
        playRxPcmChunk(plain, hdrSize, pcmLen);
    }

    private synchronized void playRxPcmChunk(byte[] buf, int offset, int len) {
        try {
            if (rxAudioTrack == null) {
                int minBuf = AudioTrack.getMinBufferSize(16000, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
                rxAudioTrack = new AudioTrack.Builder()
                    .setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build())
                    .setAudioFormat(new AudioFormat.Builder()
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setSampleRate(16000)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build())
                    .setBufferSizeInBytes(Math.max(minBuf, 4096))
                    .setTransferMode(AudioTrack.MODE_STREAM)
                    .build();
                rxAudioTrack.play();
            }
            rxAudioTrack.write(buf, offset, len);
        } catch (Throwable ignored) {}
    }

    private void dispatchHeadsUpNotification(String qra, String text, long ts) {
        mainHandler.post(() -> {
            try {
                NotificationManager mgr = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (mgr == null) return;
                AzimuteNativePlugin.ensureGroupMessagesChannels(mgr);
                boolean silent = !AzimuteNativePlugin.hasConnectedHeadphones(this);
                String chId = silent ? AzimuteNativePlugin.CHANNEL_GROUP_MSGS_SILENT : AzimuteNativePlugin.CHANNEL_GROUP_MSGS_SOUND;

                Intent openIntent = new Intent(this, MainActivity.class);
                openIntent.setAction("br.com.azimute.app.OPEN_GROUP_CHAT");
                openIntent.putExtra("az_open_group_chat", true);
                openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
                    : PendingIntent.FLAG_UPDATE_CURRENT;
                PendingIntent pi = PendingIntent.getActivity(this, 9401, openIntent, piFlags);

                Person sender = new Person.Builder().setName(qra).build();
                Person self = new Person.Builder().setName("VOCE").build();
                NotificationCompat.MessagingStyle style = new NotificationCompat.MessagingStyle(self)
                    .setGroupConversation(true)
                    .setConversationTitle("GRUPO • " + roomCode)
                    .addMessage(text, ts, sender);

                Notification notif = new NotificationCompat.Builder(this, chId)
                    .setSmallIcon(R.drawable.ic_stat_azimute)
                    .setColor(0xFFC5A869)
                    .setContentTitle(qra + " (" + roomCode + ")")
                    .setContentText(text)
                    .setStyle(style)
                    .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                    .setSilent(silent)
                    .setAutoCancel(true)
                    .setWhen(ts)
                    .setShowWhen(true)
                    .setContentIntent(pi)
                    .build();
                mgr.notify(AzimuteNativePlugin.NOTIF_ID_GROUP_MSGS, notif);
            } catch (Throwable ignored) {}
        });
    }

    private static final class MqttFrame {
        final int type;
        final byte[] payload;
        MqttFrame(int type, byte[] payload) { this.type = type; this.payload = payload; }
    }

    private void sendMqttConnect(OutputStream out, String clientId) throws IOException {
        byte[] cid = clientId.getBytes(StandardCharsets.UTF_8);
        boolean hasUser = brokerUser != null && !brokerUser.isEmpty();
        boolean hasPass = hasUser && brokerPass != null && !brokerPass.isEmpty();
        int flags = 0x02 | (hasUser ? 0x80 : 0) | (hasPass ? 0x40 : 0);
        ByteArrayOutputStream vh = new ByteArrayOutputStream();
        vh.write(0x00); vh.write(0x04);
        vh.write("MQTT".getBytes(StandardCharsets.US_ASCII));
        vh.write(0x04);
        vh.write(flags);
        vh.write(0x00); vh.write(0x28);
        vh.write((cid.length >> 8) & 0xff);
        vh.write(cid.length & 0xff);
        vh.write(cid);
        if (hasUser) {
            byte[] ub = brokerUser.getBytes(StandardCharsets.UTF_8);
            vh.write((ub.length >> 8) & 0xff);
            vh.write(ub.length & 0xff);
            vh.write(ub);
        }
        if (hasPass) {
            byte[] pb = brokerPass.getBytes(StandardCharsets.UTF_8);
            vh.write((pb.length >> 8) & 0xff);
            vh.write(pb.length & 0xff);
            vh.write(pb);
        }
        writePacket(out, 0x10, vh.toByteArray());
    }

    private void sendMqttSubscribe(OutputStream out, String topic, int packetId) throws IOException {
        byte[] tb = topic.getBytes(StandardCharsets.UTF_8);
        ByteArrayOutputStream p = new ByteArrayOutputStream();
        p.write((packetId >> 8) & 0xff);
        p.write(packetId & 0xff);
        p.write((tb.length >> 8) & 0xff);
        p.write(tb.length & 0xff);
        p.write(tb);
        p.write(0x00);
        writePacket(out, 0x82, p.toByteArray());
    }

    private void writePacket(OutputStream out, int headerByte, byte[] body) throws IOException {
        ByteArrayOutputStream pkt = new ByteArrayOutputStream();
        pkt.write(headerByte);
        int len = body.length;
        do {
            int digit = len % 128;
            len /= 128;
            if (len > 0) digit |= 128;
            pkt.write(digit);
        } while (len > 0);
        pkt.write(body);
        byte[] raw = pkt.toByteArray();
        synchronized (mqttWriteLock) {
            out.write(raw);
            out.flush();
        }
    }

    private MqttFrame readMqttPacket(InputStream in) throws IOException {
        int b0 = in.read();
        if (b0 < 0) throw new EOFException();
        int mult = 1;
        int val = 0;
        int digit;
        do {
            digit = in.read();
            if (digit < 0) throw new EOFException();
            val += (digit & 127) * mult;
            mult *= 128;
        } while ((digit & 128) != 0);
        byte[] buf = new byte[val];
        int total = 0;
        while (total < val) {
            int n = in.read(buf, total, val - total);
            if (n < 0) throw new EOFException();
            total += n;
        }
        return new MqttFrame(b0, buf);
    }

    private static String parseFixedHeaderStr(byte[] buf, int offset, int maxLen) {
        int end = offset;
        int limit = Math.min(buf.length, offset + maxLen);
        while (end < limit && buf[end] != 0) end++;
        return new String(buf, offset, end - offset, StandardCharsets.UTF_8).trim();
    }

    private static String roomTopicHash(String room, String ns) {
        try {
            String r = (room == null ? "" : room).trim().toUpperCase(Locale.US);
            String n = (ns == null || ns.trim().isEmpty()) ? "azimute/v3" : ns.trim().toLowerCase(Locale.US).replaceAll("^/+|/+$", "");
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] dig = md.digest(("AZIMUTE_TOPIC_V3::" + n + "::" + r).getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(16);
            for (int i = 0; i < 8; i++) sb.append(String.format(Locale.US, "%02x", dig[i] & 0xff));
            return sb.toString();
        } catch (Exception e) {
            return "0000000000000000";
        }
    }

    private static byte[] hmacSha256(byte[] key, byte[] data) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key, "HmacSHA256"));
        return mac.doFinal(data);
    }

    private void deriveAesKey(String secretMaterial) {
        try {
            String norm = (secretMaterial == null ? "AZIMUTE" : secretMaterial).trim().toUpperCase(Locale.US);
            byte[] salt = "AZIMUTE_ROOM_SALT_V3".getBytes(StandardCharsets.UTF_8);
            byte[] ikm = ("AZIMUTE_AES_GCM_V3::" + norm).getBytes(StandardCharsets.UTF_8);
            byte[] info = "azimute-room-aes256-gcm".getBytes(StandardCharsets.UTF_8);
            byte[] prk = hmacSha256(salt, ikm);
            byte[] t1 = new byte[info.length + 1];
            System.arraycopy(info, 0, t1, 0, info.length);
            t1[info.length] = 0x01;
            byte[] okm = hmacSha256(prk, t1);
            aesRoomKey = new SecretKeySpec(okm, "AES");
        } catch (Exception ignored) {
            aesRoomKey = null;
        }
    }

    private String encryptToken(String plainJson) {
        if (plainJson == null || aesRoomKey == null) return null;
        try {
            byte[] iv = new byte[12];
            new SecureRandom().nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, aesRoomKey, new GCMParameterSpec(128, iv));
            byte[] ct = cipher.doFinal(plainJson.getBytes(StandardCharsets.UTF_8));
            return "az1:" + Base64.encodeToString(iv, Base64.NO_WRAP) + ":" + Base64.encodeToString(ct, Base64.NO_WRAP);
        } catch (Exception ignored) {
            return null;
        }
    }

    private String decryptToken(String token) {
        if (token == null || !token.startsWith("az1:") || aesRoomKey == null) return null;
        String[] parts = token.split(":", 3);
        if (parts.length != 3) return null;
        try {
            byte[] iv = Base64.decode(parts[1], Base64.DEFAULT);
            byte[] ct = Base64.decode(parts[2], Base64.DEFAULT);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, aesRoomKey, new GCMParameterSpec(128, iv));
            return new String(cipher.doFinal(ct), StandardCharsets.UTF_8);
        } catch (Exception ignored) {
            return null;
        }
    }
}
