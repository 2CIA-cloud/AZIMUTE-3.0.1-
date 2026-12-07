package br.com.azimute.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.location.Location;
import android.location.LocationManager;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Base64;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Collections;
import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import javax.net.ssl.SNIHostName;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;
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

    private static final String DEFAULT_BROKER_HOST = "gff110ff.aka.us-east-1.emqxsl.com";
    private static final int DEFAULT_BROKER_PORT = 8883;
    private static final String DEFAULT_BROKER_USER = "azimute_op";
    private static final String DEFAULT_BROKER_PASS = "BLACKLIST1";

    private static volatile boolean running = false;

    private String roomCode = "";
    private String roomSecretKey = "";
    private String selfUid = "";
    private String brokerHost = DEFAULT_BROKER_HOST;
    private int brokerPort = DEFAULT_BROKER_PORT;
    private String brokerUser = DEFAULT_BROKER_USER;
    private String brokerPass = DEFAULT_BROKER_PASS;
    private String tenantPrefix = "azimute/v3";

    private volatile boolean workerStop = false;
    private Thread mqttThread;
    private SSLSocket activeSocket;
    private SecretKeySpec aesRoomKey;
    private volatile AudioTrack rxAudioTrack;
    private volatile Ringtone activeRemoteRingtone;
    private PowerManager.WakeLock partialWakeLock;
    private final ConcurrentHashMap<String, Long> lastPttNotifByUid = new ConcurrentHashMap<>();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    public static boolean isRunning() {
        return running;
    }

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

        if (intent != null) {
            boolean connChanged = false;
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

            String nextRoom = intent.getStringExtra("roomCode");
            String nextSecret = intent.getStringExtra("secretKey");
            if (nextRoom != null && !nextRoom.trim().isEmpty()) {
                String cleanRoom = nextRoom.trim().toUpperCase(Locale.US);
                String cleanSecret = (nextSecret != null && !nextSecret.trim().isEmpty()) ? nextSecret.trim() : cleanRoom;
                boolean changed = !cleanRoom.equals(roomCode) || !cleanSecret.equals(roomSecretKey);
                roomCode = cleanRoom;
                roomSecretKey = cleanSecret;
                deriveAesKey(roomSecretKey);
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

        ensureBgChannel();
        acquirePartialWakeLock();
        Notification notif = buildForegroundStatusNotification();
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIF_ID_BG_SVC, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID_BG_SVC, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MANIFEST);
        } else {
            startForeground(NOTIF_ID_BG_SVC, notif);
        }
        running = true;
        return START_STICKY;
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
                partialWakeLock.acquire(30L * 60L * 1000L);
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

    private void teardown() {
        running = false;
        stopMqttWorker();
        if (rxAudioTrack != null) {
            try { rxAudioTrack.stop(); } catch (Exception ignored) {}
            try { rxAudioTrack.release(); } catch (Exception ignored) {}
            rxAudioTrack = null;
        }
        releasePartialWakeLock();
        try { stopForeground(true); } catch (Exception ignored) {}
    }

    private void ensureBgChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager mgr = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (mgr == null) return;
        NotificationChannel ch = new NotificationChannel(
            CHANNEL_BG_SVC,
            "Escuta Tatica em Segundo Plano",
            NotificationManager.IMPORTANCE_LOW
        );
        ch.setDescription("Mantem canal MQTT seguro ativo para mensagens, alertas e PTT com o app minimizado.");
        ch.setShowBadge(false);
        ch.setSound(null, null);
        mgr.createNotificationChannel(ch);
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

        boolean hp = AzimuteNativePlugin.hasConnectedHeadphones(this);
        String routeText = hp ? "Fone ativo (audio liberado)" : "Sem fone (sigilo / mudo)";
        return new NotificationCompat.Builder(this, CHANNEL_BG_SVC)
            .setSmallIcon(R.drawable.ic_stat_azimute)
            .setColor(0xFFC5A869)
            .setContentTitle("AZIMUTE Conectado • Sala " + roomCode)
            .setContentText(routeText)
            .setOngoing(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(pi)
            .build();
    }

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
        mqttThread = new Thread(this::runMqttLoop, "AzimuteBgMqtt");
        mqttThread.start();
    }

    private void runMqttLoop() {
        int backoffMs = 3000;
        while (!workerStop) {
            SSLSocket sock = null;
            try {
                sock = (SSLSocket) SSLSocketFactory.getDefault().createSocket();
                sock.connect(new InetSocketAddress(brokerHost, brokerPort), 8000);
                sock.setSoTimeout(20000);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && brokerHost != null && !brokerHost.matches("^[0-9.:]+$")) {
                    SSLParameters sslParams = sock.getSSLParameters();
                    sslParams.setServerNames(Collections.singletonList(new SNIHostName(brokerHost)));
                    sock.setSSLParameters(sslParams);
                }
                sock.startHandshake();
                activeSocket = sock;

                OutputStream out = sock.getOutputStream();
                InputStream in = sock.getInputStream();
                String cleanUid = (selfUid != null ? selfUid.replaceAll("[^a-zA-Z0-9]", "") : "");
                if (cleanUid.length() > 10) cleanUid = cleanUid.substring(0, 10);
                String clientId = "az_bg_" + (cleanUid.isEmpty() ? "op" : cleanUid) + "_" + (Math.abs(Build.MODEL.hashCode()) % 10000);
                sendMqttConnect(out, clientId);
                readMqttPacket(in);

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

                backoffMs = 3000;
                long lastPing = System.currentTimeMillis();
                long lastRx = System.currentTimeMillis();
                while (!workerStop && !sock.isClosed()) {
                    long now = System.currentTimeMillis();
                    if (now - lastPing >= 20000L) {
                        out.write(new byte[]{(byte) 0xC0, 0x00});
                        out.flush();
                        lastPing = now;
                    }
                    try {
                        MqttFrame frame = readMqttPacket(in);
                        lastRx = System.currentTimeMillis();
                        if ((frame.type & 0xf0) == 0x30) {
                            handleIncomingPublish(out, frame.type, frame.payload);
                        }
                    } catch (SocketTimeoutException timeoutEx) {
                        if (System.currentTimeMillis() - lastRx > 55000L) throw timeoutEx;
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (sock != null) try { sock.close(); } catch (Exception ignored) {}
                activeSocket = null;
            }
            if (!workerStop) {
                try { Thread.sleep(backoffMs); } catch (InterruptedException ignored) { break; }
                backoffMs = Math.min(12000, backoffMs + 3000);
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
            if ("msg".equals(kind) || "photo_msg".equals(kind) || "alert".equals(kind) || isEm) {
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
