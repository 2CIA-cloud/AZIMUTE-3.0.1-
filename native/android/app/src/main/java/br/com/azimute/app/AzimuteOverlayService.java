package br.com.azimute.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.AudioTrack;
import android.media.MediaRecorder;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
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

public class AzimuteOverlayService extends Service {
    public static final String CHANNEL_ID = "azimute_pilot_overlay";
    public static final int NOTIF_ID = 30103;
    public static final String ACTION_START = "br.com.azimute.app.ACTION_START_OVERLAY";
    public static final String ACTION_UPDATE = "br.com.azimute.app.ACTION_UPDATE_OVERLAY";
    public static final String ACTION_STOP = "br.com.azimute.app.ACTION_STOP_OVERLAY";
    public static final String ACTION_MEDIA_KEY = "br.com.azimute.app.ACTION_OVERLAY_MEDIA_KEY";

    private MediaSession overlayMediaSession;
    private long p2KeyDownAtMs = 0L;
    private boolean p2StartedOnPress = false;
    private long lastOverlayP2DispatchMs = 0L;

    private static volatile boolean running = false;
    private static volatile AzimuteOverlayService activeInstance;

    public static boolean isRunning() {
        return running;
    }

    public static boolean dispatchExternalP2Key(int action, int keyCode) {
        AzimuteOverlayService svc = activeInstance;
        if (svc == null || !running) return false;
        svc.mainHandler.post(() -> svc.handleOverlayP2MediaKey(action, keyCode));
        return true;
    }

    private static final class TacticalTarget {
        String id;
        String label;
        double lat;
        double lng;
        String sender;
        long ts;
    }

    private final List<TacticalTarget> targets = new ArrayList<>();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private WindowManager windowManager;
    private WindowManager.LayoutParams layoutParams;
    private LinearLayout rootView;
    private LinearLayout bodyLayout;
    private TextView headerTitleView;
    private TextView statusBadgeView;
    private TextView collapseBtnView;
    private TextView targetsTextView;
    private TextView rxSpeakerBadgeView;
    private TextView pttBtnView;
    private boolean collapsed = false;

    private static final String DEFAULT_BROKER_HOST = "gff110ff.aka.us-east-1.emqxsl.com";
    private static final int DEFAULT_BROKER_PORT = 8883;
    private static final String DEFAULT_BROKER_USER = "azimute_op";
    private static final String DEFAULT_BROKER_PASS = "BLACKLIST1";

    private String roomCode = "";
    private String roomSecretKey = "";
    private String selfUid = "";
    private String selfQra = "OPERADOR";
    private String brokerHost = DEFAULT_BROKER_HOST;
    private int brokerPort = DEFAULT_BROKER_PORT;
    private String brokerUser = DEFAULT_BROKER_USER;
    private String brokerPass = DEFAULT_BROKER_PASS;
    private String tenantPrefix = "azimute/v3";
    private double myLat = Double.NaN;
    private double myLng = Double.NaN;
    private String lastAlertLine = "Aguardando marcadores da equipe...";
    private String activeSpeakerQra = "";
    private String linkStatus = "CONECTANDO";

    private volatile boolean workerStop = false;
    private Thread mqttThread;
    private SSLSocket activeSocket;
    private volatile OutputStream activeOut;
    private final Object mqttOutLock = new Object();
    private SecretKeySpec aesRoomKey;
    private final SecureRandom secureRandom = new SecureRandom();
    private volatile AudioTrack rxAudioTrack;
    private volatile boolean pttRecording = false;
    private Thread pttRecordThread;
    private final Runnable clearSpeakerRunnable = () -> {
        activeSpeakerQra = "";
        refreshOverlayUi();
    };

    private LocationManager locationManager;
    private LocationListener locationListener;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : ACTION_STOP;
        if (ACTION_STOP.equals(action)) {
            teardown();
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_MEDIA_KEY.equals(action) && intent != null) {
            ensureChannel();
            startOverlayForeground(buildNotification(), pttRecording);
            if (!running) {
                stopSelf();
                return START_NOT_STICKY;
            }
            int keAction = intent.getIntExtra("az_p2_action", KeyEvent.ACTION_DOWN);
            int keCode = intent.getIntExtra("az_p2_keycode", KeyEvent.KEYCODE_HEADSETHOOK);
            handleOverlayP2MediaKey(keAction, keCode);
            return START_STICKY;
        }

        ensureChannel();
        Notification notif = buildNotification();
        startOverlayForeground(notif, false);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this)) {
            teardown();
            stopSelf();
            return START_NOT_STICKY;
        }

        if (intent != null) {
            boolean connChanged = false;
            String nextHost = intent.getStringExtra("brokerHost");
            if (nextHost != null) {
                String cleanHost = nextHost.trim();
                String resolvedHost = (!cleanHost.isEmpty() && !"broker.emqx.io".equalsIgnoreCase(cleanHost))
                    ? cleanHost
                    : DEFAULT_BROKER_HOST;
                if (!resolvedHost.equals(brokerHost)) { brokerHost = resolvedHost; connChanged = true; }
            }
            int nextPort = intent.getIntExtra("brokerPort", -1);
            if (nextPort > 0 && nextPort != brokerPort) {
                brokerPort = nextPort;
                connChanged = true;
            }
            String nextUser = intent.getStringExtra("brokerUser");
            if (nextUser != null) {
                String cleanU = nextUser.trim();
                String resolvedU = !cleanU.isEmpty() ? cleanU : DEFAULT_BROKER_USER;
                if (!resolvedU.equals(brokerUser)) { brokerUser = resolvedU; connChanged = true; }
            }
            String nextPass = intent.getStringExtra("brokerPass");
            if (nextPass != null) {
                String resolvedP = !nextPass.isEmpty()
                    ? nextPass
                    : (DEFAULT_BROKER_USER.equals(brokerUser) ? DEFAULT_BROKER_PASS : "");
                if (!resolvedP.equals(brokerPass)) {
                    brokerPass = resolvedP;
                    connChanged = true;
                }
            }
            String nextNs = intent.getStringExtra("tenantPrefix");
            if (nextNs != null && !nextNs.trim().isEmpty()) {
                String cleanNs = nextNs.trim().replaceAll("^/+|/+$", "");
                if (!cleanNs.isEmpty() && !cleanNs.equals(tenantPrefix)) { tenantPrefix = cleanNs; connChanged = true; }
            }
            String nextRoom = intent.getStringExtra("roomCode");
            String nextSecret = intent.getStringExtra("secretKey");
            if (nextRoom != null && !nextRoom.trim().isEmpty()) {
                String cleanRoom = nextRoom.trim().toUpperCase(Locale.US);
                String cleanSecret = (nextSecret != null && !nextSecret.trim().isEmpty()) ? nextSecret.trim() : cleanRoom;
                boolean roomChanged = !cleanRoom.equals(roomCode) || !cleanSecret.equals(roomSecretKey);
                roomCode = cleanRoom;
                roomSecretKey = cleanSecret;
                deriveAesKey(roomSecretKey);
                if (roomChanged || connChanged) restartMqttWorker();
            } else if (connChanged && !roomCode.isEmpty()) {
                restartMqttWorker();
            }
            String nextUid = intent.getStringExtra("uid");
            if (nextUid != null && !nextUid.trim().isEmpty()) selfUid = nextUid.trim();
            String nextQra = intent.getStringExtra("qra");
            if (nextQra != null && !nextQra.trim().isEmpty()) selfQra = nextQra.trim().toUpperCase(Locale.US);
            double inLat = intent.getDoubleExtra("lat", Double.NaN);
            double inLng = intent.getDoubleExtra("lng", Double.NaN);
            if (!Double.isNaN(inLat) && !Double.isNaN(inLng)) {
                myLat = inLat;
                myLng = inLng;
            }
            String initPins = intent.getStringExtra("initialPinsJson");
            if (initPins != null && !initPins.trim().isEmpty()) {
                try {
                    JSONArray arr = new JSONArray(initPins);
                    for (int i = Math.max(0, arr.length() - 4); i < arr.length(); i++) {
                        JSONObject pin = arr.optJSONObject(i);
                        if (pin != null && pin.has("lat") && pin.has("lng")) {
                            upsertTarget(
                                pin.optString("id", "init_" + i),
                                pin.optString("label", "PIN"),
                                pin.getDouble("lat"),
                                pin.getDouble("lng"),
                                pin.optString("sender", "")
                            );
                        }
                    }
                } catch (Exception ignored) {}
            }
        }

        running = true;
        activeInstance = this;
        ensureOverlayCreated();
        initOverlayMediaSession();
        startPassiveLocationUpdates();
        if (mqttThread == null && !roomCode.isEmpty()) restartMqttWorker();
        refreshOverlayUi();
        return START_STICKY;
    }

    private void startOverlayForeground(Notification notif, boolean requireMic) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            int baseTypes = ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE;
            try {
                int fgsTypes = baseTypes;
                boolean hasLoc = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                    || ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
                boolean hasMic = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
                if (hasLoc) fgsTypes |= ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION;
                if (requireMic && hasMic) fgsTypes |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
                startForeground(NOTIF_ID, notif, fgsTypes);
            } catch (Throwable err) {
                try {
                    startForeground(NOTIF_ID, notif, baseTypes);
                } catch (Throwable ignored) {}
            }
        } else {
            try {
                startForeground(NOTIF_ID, notif);
            } catch (Throwable ignored) {}
        }
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        clampOverlayIntoScreen();
    }

    private void clampOverlayIntoScreen() {
        if (rootView == null || windowManager == null || layoutParams == null) return;
        try {
            DisplayMetrics dm = getResources().getDisplayMetrics();
            int w = rootView.getWidth() > 0 ? rootView.getWidth() : layoutParams.width;
            int h = rootView.getHeight() > 0 ? rootView.getHeight() : dp(160);
            int maxX = Math.max(0, dm.widthPixels - Math.max(dp(120), w));
            int maxY = Math.max(0, dm.heightPixels - Math.max(dp(80), h));
            layoutParams.x = Math.min(Math.max(0, layoutParams.x), maxX);
            layoutParams.y = Math.min(Math.max(dp(16), layoutParams.y), maxY);
            windowManager.updateViewLayout(rootView, layoutParams);
        } catch (Exception ignored) {}
    }

    @Override
    public void onDestroy() {
        teardown();
        super.onDestroy();
    }

    private void teardown() {
        running = false;
        if (activeInstance == this) activeInstance = null;
        releaseOverlayMediaSession();
        stopNativeOverlayPtt();
        releaseRxAudioTrack();
        stopMqttWorker();
        stopLocationUpdates();
        removeOverlayView();
        mainHandler.removeCallbacks(clearSpeakerRunnable);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
    }

    /* -------------------- WindowManager HUD Overlay -------------------- */
    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private void ensureOverlayCreated() {
        if (rootView != null) return;
        windowManager = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
        if (windowManager == null) return;

        int winType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            : WindowManager.LayoutParams.TYPE_PHONE;

        layoutParams = new WindowManager.LayoutParams(
            dp(236),
            WindowManager.LayoutParams.WRAP_CONTENT,
            winType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        );
        layoutParams.gravity = Gravity.TOP | Gravity.END;
        layoutParams.x = dp(12);
        layoutParams.y = dp(76);

        rootView = new LinearLayout(this);
        rootView.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#EE0D0D0D"));
        bg.setStroke(dp(1), Color.parseColor("#C5A869"));
        bg.setCornerRadius(dp(10));
        rootView.setBackground(bg);

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(8), dp(6), dp(6), dp(6));
        header.setBackgroundColor(Color.parseColor("#010101"));

        headerTitleView = new TextView(this);
        headerTitleView.setText("AZI HUD");
        headerTitleView.setTextColor(Color.parseColor("#C5A869"));
        headerTitleView.setTextSize(10.5f);
        headerTitleView.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        headerTitleView.setLayoutParams(titleLp);
        headerTitleView.setSingleLine(true);
        headerTitleView.setEllipsize(TextUtils.TruncateAt.END);

        statusBadgeView = new TextView(this);
        statusBadgeView.setText("LINK");
        statusBadgeView.setTextColor(Color.parseColor("#4ADE80"));
        statusBadgeView.setTextSize(9f);
        statusBadgeView.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        statusBadgeView.setPadding(dp(4), 0, dp(6), 0);

        collapseBtnView = new TextView(this);
        collapseBtnView.setText("−");
        collapseBtnView.setTextColor(Color.parseColor("#F2F0EA"));
        collapseBtnView.setTextSize(13f);
        collapseBtnView.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        collapseBtnView.setPadding(dp(8), dp(2), dp(8), dp(2));
        collapseBtnView.setOnClickListener(v -> {
            collapsed = !collapsed;
            collapseBtnView.setText(collapsed ? "+" : "−");
            if (bodyLayout != null) bodyLayout.setVisibility(collapsed ? View.GONE : View.VISIBLE);
        });

        TextView closeBtn = new TextView(this);
        closeBtn.setText("×");
        closeBtn.setTextColor(Color.parseColor("#F87171"));
        closeBtn.setTextSize(14f);
        closeBtn.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        closeBtn.setPadding(dp(6), dp(2), dp(6), dp(2));
        closeBtn.setOnClickListener(v -> {
            teardown();
            stopSelf();
        });

        header.addView(headerTitleView);
        header.addView(statusBadgeView);
        header.addView(collapseBtnView);
        header.addView(closeBtn);

        header.setOnTouchListener(new View.OnTouchListener() {
            private int initX, initY;
            private float touchX, touchY;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        initX = layoutParams.x;
                        initY = layoutParams.y;
                        touchX = event.getRawX();
                        touchY = event.getRawY();
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        layoutParams.x = initX - Math.round(event.getRawX() - touchX);
                        layoutParams.y = initY + Math.round(event.getRawY() - touchY);
                        try { windowManager.updateViewLayout(rootView, layoutParams); } catch (Exception ignored) {}
                        return true;
                }
                return false;
            }
        });

        bodyLayout = new LinearLayout(this);
        bodyLayout.setOrientation(LinearLayout.VERTICAL);
        bodyLayout.setPadding(dp(8), dp(6), dp(8), dp(7));

        targetsTextView = new TextView(this);
        targetsTextView.setTextColor(Color.parseColor("#F2F0EA"));
        targetsTextView.setTextSize(10.5f);
        targetsTextView.setTypeface(Typeface.MONOSPACE);
        targetsTextView.setLineSpacing(dp(2), 1.05f);

        rxSpeakerBadgeView = new TextView(this);
        rxSpeakerBadgeView.setTextColor(Color.parseColor("#4ADE80"));
        rxSpeakerBadgeView.setTextSize(9.5f);
        rxSpeakerBadgeView.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        rxSpeakerBadgeView.setPadding(0, dp(3), 0, 0);
        rxSpeakerBadgeView.setVisibility(View.GONE);

        pttBtnView = new TextView(this);
        pttBtnView.setText("SEGURAR P/ FALAR (PTT)");
        pttBtnView.setTextColor(Color.parseColor("#C5A869"));
        pttBtnView.setTextSize(10.5f);
        pttBtnView.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        pttBtnView.setGravity(Gravity.CENTER);
        pttBtnView.setMinHeight(dp(44));
        pttBtnView.setPadding(dp(8), dp(8), dp(8), dp(8));
        GradientDrawable pttBg = new GradientDrawable();
        pttBg.setColor(Color.parseColor("#161616"));
        pttBg.setStroke(dp(1), Color.parseColor("#C5A869"));
        pttBg.setCornerRadius(dp(6));
        pttBtnView.setBackground(pttBg);
        LinearLayout.LayoutParams pttLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        pttLp.topMargin = dp(6);
        pttBtnView.setLayoutParams(pttLp);
        pttBtnView.setOnTouchListener((v, ev) -> {
            try {
                switch (ev.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        startNativeOverlayPtt();
                        return true;
                    case MotionEvent.ACTION_UP:
                    case MotionEvent.ACTION_CANCEL:
                        stopNativeOverlayPtt();
                        return true;
                }
            } catch (Throwable ignored) {
                try { stopNativeOverlayPtt(); } catch (Throwable ignored2) {}
            }
            return false;
        });

        TextView openAppBtn = new TextView(this);
        openAppBtn.setText("ABRIR AZIMUTE");
        openAppBtn.setTextColor(Color.parseColor("#010101"));
        openAppBtn.setTextSize(10f);
        openAppBtn.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        openAppBtn.setGravity(Gravity.CENTER);
        openAppBtn.setMinHeight(dp(44));
        openAppBtn.setPadding(dp(6), dp(7), dp(6), dp(7));
        GradientDrawable btnBg = new GradientDrawable();
        btnBg.setColor(Color.parseColor("#C5A869"));
        btnBg.setCornerRadius(dp(6));
        openAppBtn.setBackground(btnBg);
        LinearLayout.LayoutParams btnLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        btnLp.topMargin = dp(5);
        openAppBtn.setLayoutParams(btnLp);
        openAppBtn.setOnClickListener(v -> {
            Intent openIntent = new Intent(this, MainActivity.class);
            openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            try { startActivity(openIntent); } catch (Exception ignored) {}
        });

        bodyLayout.addView(targetsTextView);
        bodyLayout.addView(rxSpeakerBadgeView);
        bodyLayout.addView(pttBtnView);
        bodyLayout.addView(openAppBtn);

        rootView.addView(header);
        rootView.addView(bodyLayout);
        windowManager.addView(rootView, layoutParams);
    }

    private void removeOverlayView() {
        if (rootView != null && windowManager != null) {
            try { windowManager.removeView(rootView); } catch (Exception ignored) {}
        }
        rootView = null;
        bodyLayout = null;
    }

    private void refreshOverlayUi() {
        mainHandler.post(() -> {
            if (rootView == null) return;
            if (headerTitleView != null) {
                headerTitleView.setText(roomCode.isEmpty() ? "AZI HUD" : "AZI • " + roomCode);
            }
            if (statusBadgeView != null) {
                statusBadgeView.setText(linkStatus);
                statusBadgeView.setTextColor(Color.parseColor("ONLINE".equals(linkStatus) ? "#4ADE80" : "#FBBF24"));
            }
            if (targetsTextView != null) {
                StringBuilder sb = new StringBuilder();
                synchronized (targets) {
                    if (targets.isEmpty()) {
                        sb.append(lastAlertLine);
                    } else {
                        for (int i = 0; i < targets.size(); i++) {
                            TacticalTarget t = targets.get(i);
                            if (i > 0) sb.append("\n");
                            sb.append("> ").append(t.label);
                            if (!Double.isNaN(myLat) && !Double.isNaN(myLng)) {
                                float[] res = new float[2];
                                Location.distanceBetween(myLat, myLng, t.lat, t.lng, res);
                                int distM = Math.round(res[0]);
                                int deg = ((Math.round(res[1]) % 360) + 360) % 360;
                                String distStr = distM >= 1000
                                    ? String.format(Locale.US, "%.1fkm", distM / 1000.0)
                                    : distM + "m";
                                sb.append(" • ").append(distStr).append(" ").append(String.format(Locale.US, "%03d°", deg)).append(" ").append(degToCardinal(deg));
                            }
                            if (t.sender != null && !t.sender.isEmpty()) {
                                sb.append(" [").append(t.sender).append("]");
                            }
                        }
                    }
                }
                targetsTextView.setText(sb.toString());
            }
            if (rxSpeakerBadgeView != null) {
                if (activeSpeakerQra != null && !activeSpeakerQra.isEmpty()) {
                    rxSpeakerBadgeView.setText("RX VOZ: " + activeSpeakerQra);
                    rxSpeakerBadgeView.setVisibility(View.VISIBLE);
                } else {
                    rxSpeakerBadgeView.setVisibility(View.GONE);
                }
            }
            if (pttBtnView != null) {
                GradientDrawable bg = (GradientDrawable) pttBtnView.getBackground();
                if (pttRecording) {
                    pttBtnView.setText("NO AR • SOLTE P/ PARAR");
                    pttBtnView.setTextColor(Color.parseColor("#010101"));
                    if (bg != null) {
                        bg.setColor(Color.parseColor("#EF4444"));
                        bg.setStroke(dp(1), Color.parseColor("#FCA5A5"));
                    }
                } else {
                    pttBtnView.setText("SEGURAR P/ FALAR (PTT)");
                    pttBtnView.setTextColor(Color.parseColor("#C5A869"));
                    if (bg != null) {
                        bg.setColor(Color.parseColor("#161616"));
                        bg.setStroke(dp(1), Color.parseColor("#C5A869"));
                    }
                }
            }
        });
    }

    private static String degToCardinal(int deg) {
        String[] dirs = {"N", "NE", "L", "SE", "S", "SO", "O", "NO"};
        return dirs[((deg + 22) / 45) % 8];
    }

    /* -------------------- MQTT Nativo over TLS (Zero Pause behind Pilot 2) -------------------- */
    private void stopMqttWorker() {
        workerStop = true;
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
        mqttThread = new Thread(this::runMqttLoop, "AzimuteOverlayMqtt");
        mqttThread.start();
    }

    private void runMqttLoop() {
        int backoffMs = 2500;
        while (!workerStop) {
            SSLSocket sock = null;
            try {
                linkStatus = "SYNC";
                refreshOverlayUi();

                sock = (SSLSocket) SSLSocketFactory.getDefault().createSocket();
                sock.connect(new InetSocketAddress(brokerHost, brokerPort), 8000);
                sock.setSoTimeout(18000);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && brokerHost != null && !brokerHost.matches("^[0-9.:]+$")) {
                    SSLParameters sslParams = sock.getSSLParameters();
                    sslParams.setServerNames(Collections.singletonList(new SNIHostName(brokerHost)));
                    sock.setSSLParameters(sslParams);
                }
                sock.startHandshake();
                activeSocket = sock;

                OutputStream out = sock.getOutputStream();
                InputStream in = sock.getInputStream();
                activeOut = out;

                String clientId = "az_ovl_" + Long.toHexString(System.currentTimeMillis() & 0xfffffL);
                sendMqttConnect(out, clientId);
                readMqttPacket(in); // CONNACK

                String hash = roomTopicHash(roomCode, tenantPrefix);
                String ns = (tenantPrefix == null || tenantPrefix.isEmpty()) ? "azimute/v3" : tenantPrefix;
                sendMqttSubscribe(out, ns + "/turno/" + hash, 1);
                sendMqttSubscribe(out, ns + "/pcm/" + hash, 2);

                linkStatus = "ONLINE";
                backoffMs = 2500;
                refreshOverlayUi();

                long lastPing = System.currentTimeMillis();
                long lastRx = System.currentTimeMillis();
                while (!workerStop && !sock.isClosed()) {
                    long now = System.currentTimeMillis();
                    if (now - lastPing >= 18000L) {
                        synchronized (mqttOutLock) {
                            out.write(new byte[]{(byte) 0xC0, 0x00});
                            out.flush();
                        }
                        lastPing = now;
                    }
                    try {
                        MqttFrame frame = readMqttPacket(in);
                        lastRx = System.currentTimeMillis();
                        if ((frame.type & 0xf0) == 0x30) {
                            handleIncomingMqttPublish(frame.type, frame.payload);
                        }
                    } catch (SocketTimeoutException timeoutEx) {
                        if (System.currentTimeMillis() - lastRx > 45000L) {
                            throw timeoutEx;
                        }
                    }
                }
            } catch (Exception ignored) {
                linkStatus = "RECON";
                refreshOverlayUi();
            } finally {
                activeOut = null;
                if (sock != null) {
                    try { sock.close(); } catch (Exception ignored) {}
                }
                activeSocket = null;
            }
            if (!workerStop) {
                try { Thread.sleep(backoffMs); } catch (InterruptedException ignored) { break; }
                backoffMs = Math.min(10000, backoffMs + 2500);
            }
        }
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
        int connectFlags = 0x02 | (hasUser ? 0x80 : 0) | (hasPass ? 0x40 : 0);
        ByteArrayOutputStream vh = new ByteArrayOutputStream();
        vh.write(0x00); vh.write(0x04);
        vh.write("MQTT".getBytes(StandardCharsets.US_ASCII));
        vh.write(0x04); // 3.1.1
        vh.write(connectFlags);
        vh.write(0x00); vh.write(0x28); // KeepAlive 40s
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
        byte[] body = vh.toByteArray();
        writeVarHeaderPacket(out, 0x10, body);
    }

    private void sendMqttSubscribe(OutputStream out, String topic, int packetId) throws IOException {
        byte[] tb = topic.getBytes(StandardCharsets.UTF_8);
        ByteArrayOutputStream p = new ByteArrayOutputStream();
        p.write((packetId >> 8) & 0xff); p.write(packetId & 0xff); // Packet ID
        p.write((tb.length >> 8) & 0xff);
        p.write(tb.length & 0xff);
        p.write(tb);
        p.write(0x00); // QoS 0
        synchronized (mqttOutLock) {
            writeVarHeaderPacket(out, 0x82, p.toByteArray());
        }
    }

    private void publishBinaryMqtt(String topic, byte[] wirePayload) throws IOException {
        OutputStream out = activeOut;
        if (out == null || wirePayload == null) return;
        byte[] tb = topic.getBytes(StandardCharsets.UTF_8);
        ByteArrayOutputStream body = new ByteArrayOutputStream(2 + tb.length + wirePayload.length);
        body.write((tb.length >> 8) & 0xff);
        body.write(tb.length & 0xff);
        body.write(tb);
        body.write(wirePayload);
        synchronized (mqttOutLock) {
            writeVarHeaderPacket(out, 0x30, body.toByteArray());
        }
    }

    private void writeVarHeaderPacket(OutputStream out, int headerByte, byte[] body) throws IOException {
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
        out.write(pkt.toByteArray());
        out.flush();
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
        int readTotal = 0;
        while (readTotal < val) {
            int n = in.read(buf, readTotal, val - readTotal);
            if (n < 0) throw new EOFException();
            readTotal += n;
        }
        return new MqttFrame(b0, buf);
    }

    private void handleIncomingMqttPublish(int headerFlags, byte[] body) {
        if (body.length < 3) return;
        int tLen = ((body[0] & 0xff) << 8) | (body[1] & 0xff);
        int idx = 2 + tLen;
        if (idx > body.length) return;
        String topic = new String(body, 2, tLen, StandardCharsets.UTF_8);
        if ((headerFlags & 0x06) > 0) idx += 2;
        if (idx >= body.length) return;
        if (topic.contains("/pcm/")) {
            byte[] wirePcm = Arrays.copyOfRange(body, idx, body.length);
            handleIncomingPcm(wirePcm);
            return;
        }

        String rawToken = new String(body, idx, body.length - idx, StandardCharsets.UTF_8);
        String jsonStr = decryptToken(rawToken);
        if (jsonStr == null) return;
        parseAndUpdateTacticalState(jsonStr);
    }

    private void handleIncomingPcm(byte[] wireBytes) {
        if (wireBytes == null || wireBytes.length < 18 || wireBytes[0] != 'A' || wireBytes[1] != 'Z' || wireBytes[2] != '1') {
            return;
        }
        if (aesRoomKey == null) return;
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
        int pcmLen = (plain.length - 32) & ~1;
        if (pcmLen <= 0) return;
        playRxPcmChunk(plain, 32, pcmLen, senderQra);
    }

    private static String parseFixedHeaderStr(byte[] buf, int offset, int maxLen) {
        int end = offset;
        int limit = Math.min(buf.length, offset + maxLen);
        while (end < limit && buf[end] != 0) end++;
        return new String(buf, offset, end - offset, StandardCharsets.UTF_8).trim();
    }

    private byte[] buildEncryptedPcmFrame(byte[] pcmBytes, int pcmLen) {
        byte[] plain = new byte[32 + pcmLen];
        byte[] u = (selfUid == null ? "" : selfUid).getBytes(StandardCharsets.UTF_8);
        byte[] q = (selfQra == null ? "OPERADOR" : selfQra).getBytes(StandardCharsets.UTF_8);
        System.arraycopy(u, 0, plain, 0, Math.min(16, u.length));
        System.arraycopy(q, 0, plain, 16, Math.min(16, q.length));
        System.arraycopy(pcmBytes, 0, plain, 32, pcmLen);
        if (aesRoomKey == null) return plain;
        try {
            byte[] iv = new byte[12];
            secureRandom.nextBytes(iv);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, aesRoomKey, new GCMParameterSpec(128, iv));
            byte[] ct = c.doFinal(plain);
            byte[] out = new byte[15 + ct.length];
            out[0] = 'A'; out[1] = 'Z'; out[2] = '1';
            System.arraycopy(iv, 0, out, 3, 12);
            System.arraycopy(ct, 0, out, 15, ct.length);
            return out;
        } catch (Exception ignored) {
            return plain;
        }
    }

    private synchronized void playRxPcmChunk(byte[] buf, int offset, int len, String qra) {
        try {
            if (!AzimuteNativePlugin.hasConnectedHeadphones(this)) {
                activeSpeakerQra = qra;
                mainHandler.removeCallbacks(clearSpeakerRunnable);
                mainHandler.postDelayed(clearSpeakerRunnable, 750);
                refreshOverlayUi();
                return;
            }
            if (rxAudioTrack == null) {
                int minBuf = AudioTrack.getMinBufferSize(16000, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
                int trackBuf = Math.max(minBuf * 2, 12800);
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
                    .setBufferSizeInBytes(trackBuf)
                    .setTransferMode(AudioTrack.MODE_STREAM)
                    .build();
                rxAudioTrack.play();
            }
            rxAudioTrack.write(buf, offset, len);
            activeSpeakerQra = qra;
            mainHandler.removeCallbacks(clearSpeakerRunnable);
            mainHandler.postDelayed(clearSpeakerRunnable, 750);
            refreshOverlayUi();
        } catch (Exception ignored) {}
    }

    private synchronized void releaseRxAudioTrack() {
        if (rxAudioTrack != null) {
            try { rxAudioTrack.stop(); } catch (Exception ignored) {}
            try { rxAudioTrack.release(); } catch (Exception ignored) {}
            rxAudioTrack = null;
        }
    }

    private void startNativeOverlayPtt() {
        try {
            if (pttRecording) return;
            if (roomCode == null || roomCode.isEmpty()) {
                mainHandler.post(() -> Toast.makeText(this, "Conecte-se a uma sala tática antes.", Toast.LENGTH_SHORT).show());
                return;
            }
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                mainHandler.post(() -> Toast.makeText(this, "Autorize o microfone no AZIMUTE para transmitir PTT.", Toast.LENGTH_SHORT).show());
                return;
            }
            startOverlayForeground(buildNotification(), true);
            pttRecording = true;
            refreshOverlayUi();
            pttRecordThread = new Thread(() -> {
                AudioRecord rec = null;
                try {
                    int minBuf = AudioRecord.getMinBufferSize(16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
                    int chunkSize = 6400; // 200ms a 16kHz Int16 mono
                    int bufSize = Math.max(minBuf * 2, chunkSize * 2);
                    rec = new AudioRecord(MediaRecorder.AudioSource.MIC, 16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, bufSize);
                    if (rec.getState() != AudioRecord.STATE_INITIALIZED) return;
                    rec.startRecording();
                    byte[] pcm = new byte[chunkSize];
                    String ns = (tenantPrefix == null || tenantPrefix.isEmpty()) ? "azimute/v3" : tenantPrefix;
                    String pcmTopic = ns + "/pcm/" + roomTopicHash(roomCode, ns);
                    while (pttRecording && running && !workerStop) {
                        int n = rec.read(pcm, 0, pcm.length);
                        if (n > 32) {
                            int aligned = n & ~1;
                            byte[] wire = buildEncryptedPcmFrame(pcm, aligned);
                            try { publishBinaryMqtt(pcmTopic, wire); } catch (Exception ignored) {}
                        }
                    }
                } catch (Throwable ignored) {
                } finally {
                    if (rec != null) {
                        try { rec.stop(); } catch (Exception ignored) {}
                        try { rec.release(); } catch (Exception ignored) {}
                    }
                    pttRecording = false;
                    refreshOverlayUi();
                }
            }, "AzimuteOverlayPttTx");
            pttRecordThread.start();
        } catch (Throwable err) {
            pttRecording = false;
            refreshOverlayUi();
            mainHandler.post(() -> Toast.makeText(this, "Microfone indisponível neste modo.", Toast.LENGTH_SHORT).show());
        }
    }

    private void stopNativeOverlayPtt() {
        pttRecording = false;
        if (pttRecordThread != null) {
            try { pttRecordThread.interrupt(); } catch (Exception ignored) {}
            pttRecordThread = null;
        }
        refreshOverlayUi();
    }

    private void initOverlayMediaSession() {
        try {
            if (overlayMediaSession != null) {
                overlayMediaSession.setActive(true);
                return;
            }
            overlayMediaSession = new MediaSession(this, "AZIMUTE_OVERLAY_PTT");
            overlayMediaSession.setFlags(
                MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS
            );
            try {
                Intent mbIntent = new Intent(Intent.ACTION_MEDIA_BUTTON);
                mbIntent.setComponent(new ComponentName(this, AzimuteMediaButtonReceiver.class));
                int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                    ? (PendingIntent.FLAG_MUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)
                    : PendingIntent.FLAG_UPDATE_CURRENT;
                overlayMediaSession.setMediaButtonReceiver(PendingIntent.getBroadcast(this, 7902, mbIntent, piFlags));
            } catch (Exception ignored) {}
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
            overlayMediaSession.setPlaybackState(st);
            overlayMediaSession.setCallback(new MediaSession.Callback() {
                @Override
                public boolean onMediaButtonEvent(Intent mediaButtonIntent) {
                    if (mediaButtonIntent != null) {
                        KeyEvent ke = mediaButtonIntent.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
                        if (ke != null && AzimuteMediaButtonReceiver.isSupportedP2Key(ke.getKeyCode())) {
                            if (ke.getAction() != KeyEvent.ACTION_DOWN || ke.getRepeatCount() == 0) {
                                handleOverlayP2MediaKey(ke.getAction(), ke.getKeyCode());
                            }
                            return true;
                        }
                    }
                    return super.onMediaButtonEvent(mediaButtonIntent);
                }

                @Override
                public void onPlay() {
                    toggleOverlayP2Ptt();
                }

                @Override
                public void onPause() {
                    toggleOverlayP2Ptt();
                }

                @Override
                public void onSkipToNext() {
                    toggleOverlayP2Ptt();
                }

                @Override
                public void onSkipToPrevious() {
                    toggleOverlayP2Ptt();
                }

                @Override
                public void onStop() {
                    if (pttRecording) {
                        stopNativeOverlayPtt();
                        playOverlayRogerTone(false);
                    }
                }
            });
            overlayMediaSession.setActive(true);
        } catch (Exception ignored) {}
    }

    private void releaseOverlayMediaSession() {
        if (overlayMediaSession != null) {
            try {
                overlayMediaSession.setActive(false);
                overlayMediaSession.release();
            } catch (Exception ignored) {}
            overlayMediaSession = null;
        }
    }

    private void toggleOverlayP2Ptt() {
        long now = SystemClock.uptimeMillis();
        if (now - lastOverlayP2DispatchMs < 350L) return;
        lastOverlayP2DispatchMs = now;
        if (pttRecording) {
            stopNativeOverlayPtt();
            playOverlayRogerTone(false);
        } else {
            startNativeOverlayPtt();
            playOverlayRogerTone(true);
        }
    }

    private void handleOverlayP2MediaKey(int action, int keyCode) {
        if (!AzimuteMediaButtonReceiver.isSupportedP2Key(keyCode)) return;
        long now = SystemClock.uptimeMillis();
        if (action == KeyEvent.ACTION_DOWN) {
            if (now - lastOverlayP2DispatchMs < 140L) return;
            lastOverlayP2DispatchMs = now;
            p2KeyDownAtMs = now;
            if (!pttRecording) {
                p2StartedOnPress = true;
                startNativeOverlayPtt();
                playOverlayRogerTone(true);
            } else {
                p2StartedOnPress = false;
                stopNativeOverlayPtt();
                playOverlayRogerTone(false);
            }
        } else if (action == KeyEvent.ACTION_UP) {
            long heldMs = now - p2KeyDownAtMs;
            boolean startedHere = p2StartedOnPress;
            p2StartedOnPress = false;
            lastOverlayP2DispatchMs = now;
            if (startedHere && heldMs >= 350L && pttRecording) {
                stopNativeOverlayPtt();
                playOverlayRogerTone(false);
            }
        }
    }

    private void playOverlayRogerTone(final boolean txStart) {
        new Thread(() -> {
            AudioTrack track = null;
            try {
                int sampleRate = 16000;
                int samples = (sampleRate * 110) / 1000;
                short[] pcm = new short[samples];
                double f1 = txStart ? 780.0 : 620.0;
                double f2 = txStart ? 1160.0 : 420.0;
                for (int i = 0; i < samples; i++) {
                    double freq = i < (samples / 2) ? f1 : f2;
                    double env = Math.min(1.0, Math.min(i, samples - 1 - i) / 80.0);
                    pcm[i] = (short) (Math.sin(2.0 * Math.PI * freq * i / sampleRate) * 4200.0 * env);
                }
                track = new AudioTrack.Builder()
                    .setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build())
                    .setAudioFormat(new AudioFormat.Builder()
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setSampleRate(sampleRate)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build())
                    .setBufferSizeInBytes(samples * 2)
                    .setTransferMode(AudioTrack.MODE_STATIC)
                    .build();
                track.write(pcm, 0, pcm.length);
                track.play();
                Thread.sleep(140);
            } catch (Throwable ignored) {
            } finally {
                if (track != null) {
                    try { track.stop(); } catch (Exception ignored) {}
                    try { track.release(); } catch (Exception ignored) {}
                }
            }
        }, "AzimuteOverlayTone").start();
    }

    /* -------------------- Criptografia HKDF-SHA256 + AES-GCM-256 Idêntica ao AzCrypto JS -------------------- */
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

    private void parseAndUpdateTacticalState(String jsonStr) {
        try {
            JSONObject pkt = new JSONObject(jsonStr);
            String uid = pkt.optString("uid", "");
            if (!selfUid.isEmpty() && selfUid.equals(uid)) return;

            String kind = pkt.optString("kind", "");
            String qra = pkt.optString("qra", "");

            if ("pin".equals(kind)) {
                JSONObject pin = pkt.optJSONObject("pin");
                if (pin != null && pin.has("lat") && pin.has("lng")) {
                    upsertTarget(
                        pin.optString("id", "pin_" + System.currentTimeMillis()),
                        pin.optString("rawTitle", pin.optString("label", "PIN")),
                        pin.getDouble("lat"),
                        pin.getDouble("lng"),
                        qra
                    );
                }
            } else if ("sync_snapshot".equals(kind)) {
                JSONArray arr = pkt.optJSONArray("pins");
                if (arr != null) {
                    for (int i = Math.max(0, arr.length() - 4); i < arr.length(); i++) {
                        JSONObject pin = arr.optJSONObject(i);
                        if (pin != null && pin.has("lat") && pin.has("lng")) {
                            upsertTarget(
                                pin.optString("id", "snap_" + i),
                                pin.optString("rawTitle", pin.optString("label", "PIN")),
                                pin.getDouble("lat"),
                                pin.getDouble("lng"),
                                qra
                            );
                        }
                    }
                }
            } else if ("del_pin".equals(kind)) {
                String delId = pkt.optString("pinId", "");
                if (!delId.isEmpty()) {
                    synchronized (targets) {
                        for (int i = targets.size() - 1; i >= 0; i--) {
                            if (delId.equals(targets.get(i).id)) targets.remove(i);
                        }
                    }
                    refreshOverlayUi();
                }
            } else if ("msg".equals(kind)) {
                String txt = pkt.optString("text", "");
                if (!txt.isEmpty()) {
                    lastAlertLine = "[" + (qra.isEmpty() ? "OP" : qra) + "]: " + txt;
                    refreshOverlayUi();
                }
            }
        } catch (Exception ignored) {}
    }

    private void upsertTarget(String id, String label, double lat, double lng, String sender) {
        synchronized (targets) {
            for (int i = 0; i < targets.size(); i++) {
                if (id.equals(targets.get(i).id)) {
                    targets.remove(i);
                    break;
                }
            }
            TacticalTarget t = new TacticalTarget();
            t.id = id;
            t.label = (label == null || label.trim().isEmpty()) ? "ALVO" : label.trim().toUpperCase(Locale.US);
            if (t.label.length() > 16) t.label = t.label.substring(0, 16);
            t.lat = lat;
            t.lng = lng;
            t.sender = sender != null ? sender : "";
            t.ts = System.currentTimeMillis();
            targets.add(0, t);
            while (targets.size() > 4) targets.remove(targets.size() - 1);
        }
        refreshOverlayUi();
    }

    static String roomTopicHash(String room, String tenantPrefix) {
        String cleanRoom = room == null ? "" : room.trim().toUpperCase(Locale.US);
        String ns = (tenantPrefix == null || tenantPrefix.trim().isEmpty())
            ? "azimute/v3"
            : tenantPrefix.trim().toLowerCase(Locale.US).replaceAll("^/+|/+$", "");
        if (ns.isEmpty()) ns = "azimute/v3";
        try {
            byte[] sha = MessageDigest.getInstance("SHA-256")
                .digest(("AZIMUTE_TOPIC_V3::" + ns + "::" + cleanRoom).getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(16);
            for (int i = 0; i < 8 && i < sha.length; i++) {
                sb.append(String.format(Locale.US, "%02x", sha[i] & 0xff));
            }
            return sb.toString();
        } catch (Exception ignored) {
            return cleanRoom;
        }
    }

    /* -------------------- GPS Local Passivo p/ Distância/Azimute Real -------------------- */
    private void startPassiveLocationUpdates() {
        if (locationManager != null) return;
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        try {
            locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
            if (locationManager == null) return;
            locationListener = new LocationListener() {
                @Override
                public void onLocationChanged(Location loc) {
                    myLat = loc.getLatitude();
                    myLng = loc.getLongitude();
                    refreshOverlayUi();
                }
                @Override public void onStatusChanged(String provider, int status, Bundle extras) {}
                @Override public void onProviderEnabled(String provider) {}
                @Override public void onProviderDisabled(String provider) {}
            };
            locationManager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 3500L, 6f, locationListener, Looper.getMainLooper());
        } catch (Exception ignored) {}
    }

    private void stopLocationUpdates() {
        if (locationManager != null && locationListener != null) {
            try { locationManager.removeUpdates(locationListener); } catch (Exception ignored) {}
        }
        locationManager = null;
        locationListener = null;
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
            ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
            : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pendingIntent = PendingIntent.getActivity(this, 2, openIntent, piFlags);

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_azimute)
            .setColor(0xFFC5A869)
            .setContentTitle("AZIMUTE • HUD Piloto Ativo")
            .setContentText("Recebendo pins da sala " + (roomCode.isEmpty() ? "tática" : roomCode))
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(pendingIntent)
            .build();
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager mgr = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (mgr == null) return;
        NotificationChannel ch = new NotificationChannel(
            CHANNEL_ID,
            "AZIMUTE HUD Overlay Piloto",
            NotificationManager.IMPORTANCE_LOW
        );
        ch.setDescription("Exibe marcadores e azimutes da equipe sobre o DJI Pilot 2");
        ch.setShowBadge(false);
        mgr.createNotificationChannel(ch);
    }
}
