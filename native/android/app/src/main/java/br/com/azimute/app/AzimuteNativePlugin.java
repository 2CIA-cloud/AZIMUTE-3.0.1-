package br.com.azimute.app;

import android.app.Activity;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(
    name = "AzimuteNative",
    permissions = {
        @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" }),
        @Permission(alias = "microphone", strings = { "android.permission.RECORD_AUDIO" }),
        @Permission(alias = "location", strings = { "android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION" })
    }
)
public class AzimuteNativePlugin extends Plugin {
    private TextToSpeech nativeTts;
    private volatile boolean nativeTtsReady = false;
    private final Object ttsLock = new Object();
    private PluginCall pendingTtsCall;
    private SpeechRecognizer nativeSpeechRecognizer;
    private volatile boolean nativeSpeechActive = false;

    @Override
    protected void handleOnDestroy() {
        try {
            if (nativeTts != null) {
                nativeTts.stop();
                nativeTts.shutdown();
                nativeTts = null;
                nativeTtsReady = false;
            }
        } catch (Throwable ignored) {}
        destroyNativeSpeechOnUi();
        super.handleOnDestroy();
    }

    private void destroyNativeSpeechOnUi() {
        try {
            new Handler(Looper.getMainLooper()).post(() -> {
                try {
                    if (nativeSpeechRecognizer != null) {
                        nativeSpeechRecognizer.cancel();
                        nativeSpeechRecognizer.destroy();
                        nativeSpeechRecognizer = null;
                    }
                    nativeSpeechActive = false;
                } catch (Throwable ignored) {
                    nativeSpeechRecognizer = null;
                    nativeSpeechActive = false;
                }
            });
        } catch (Throwable ignored) {}
    }

    @PluginMethod
    public void speakTts(PluginCall call) {
        final String text = call.getString("text", "").trim();
        final float rate = call.getFloat("rate", 1.0f);
        final float pitch = call.getFloat("pitch", 0.88f);
        if (text.isEmpty()) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            call.resolve(ret);
            return;
        }
        try {
            Context ctx = getContext().getApplicationContext();
            Runnable speakTask = () -> {
                try {
                    if (nativeTts == null || !nativeTtsReady) {
                        JSObject ret = new JSObject();
                        ret.put("ok", false);
                        ret.put("reason", "tts_not_ready");
                        call.resolve(ret);
                        return;
                    }
                    nativeTts.setSpeechRate(Math.max(0.6f, Math.min(1.6f, rate)));
                    nativeTts.setPitch(Math.max(0.6f, Math.min(1.4f, pitch)));
                    String uttId = "az_tts_" + UUID.randomUUID().toString();
                    synchronized (ttsLock) {
                        if (pendingTtsCall != null) {
                            try {
                                JSObject prevRet = new JSObject();
                                prevRet.put("ok", true);
                                prevRet.put("interrupted", true);
                                pendingTtsCall.resolve(prevRet);
                            } catch (Throwable ignored) {}
                        }
                        pendingTtsCall = call;
                    }
                    Bundle params = new Bundle();
                    params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f);
                    int status = nativeTts.speak(text, TextToSpeech.QUEUE_FLUSH, params, uttId);
                    if (status != TextToSpeech.SUCCESS) {
                        synchronized (ttsLock) {
                            if (pendingTtsCall == call) pendingTtsCall = null;
                        }
                        JSObject ret = new JSObject();
                        ret.put("ok", false);
                        call.resolve(ret);
                    }
                } catch (Throwable err) {
                    JSObject ret = new JSObject();
                    ret.put("ok", false);
                    ret.put("error", err.getMessage());
                    call.resolve(ret);
                }
            };

            if (nativeTts != null && nativeTtsReady) {
                speakTask.run();
                return;
            }
            if (nativeTts == null) {
                nativeTts = new TextToSpeech(ctx, status -> {
                    nativeTtsReady = (status == TextToSpeech.SUCCESS);
                    if (nativeTtsReady && nativeTts != null) {
                        try {
                            nativeTts.setLanguage(new Locale("pt", "BR"));
                            nativeTts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                                @Override public void onStart(String utteranceId) {}
                                @Override public void onDone(String utteranceId) {
                                    resolvePendingTts(true);
                                }
                                @Override public void onError(String utteranceId) {
                                    resolvePendingTts(false);
                                }
                            });
                        } catch (Throwable ignored) {}
                    }
                    speakTask.run();
                });
            } else {
                new Handler(Looper.getMainLooper()).postDelayed(speakTask, 280L);
            }
        } catch (Throwable err) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("error", err.getMessage());
            call.resolve(ret);
        }
    }

    private void resolvePendingTts(boolean ok) {
        PluginCall active;
        synchronized (ttsLock) {
            active = pendingTtsCall;
            pendingTtsCall = null;
        }
        if (active != null) {
            try {
                JSObject ret = new JSObject();
                ret.put("ok", ok);
                ret.put("native", true);
                active.resolve(ret);
            } catch (Throwable ignored) {}
        }
    }

    @PluginMethod
    public void stopTts(PluginCall call) {
        try {
            if (nativeTts != null) nativeTts.stop();
        } catch (Throwable ignored) {}
        resolvePendingTts(false);
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void startNativeSpeech(PluginCall call) {
        final boolean partialResults = call.getBoolean("partialResults", true);
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("reason", "mic_permission_required");
            call.resolve(ret);
            return;
        }
        try {
            new Handler(Looper.getMainLooper()).post(() -> {
                try {
                    if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
                        JSObject ret = new JSObject();
                        ret.put("ok", false);
                        ret.put("reason", "speech_unavailable");
                        call.resolve(ret);
                        return;
                    }
                    if (nativeSpeechRecognizer != null) {
                        try { nativeSpeechRecognizer.cancel(); nativeSpeechRecognizer.destroy(); } catch (Throwable ignored) {}
                        nativeSpeechRecognizer = null;
                    }
                    nativeSpeechRecognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
                    nativeSpeechRecognizer.setRecognitionListener(new RecognitionListener() {
                        @Override public void onReadyForSpeech(Bundle params) {
                            JSObject ev = new JSObject();
                            ev.put("state", "ready");
                            notifyListeners("nativeSpeechState", ev);
                        }
                        @Override public void onBeginningOfSpeech() {}
                        @Override public void onRmsChanged(float rmsdB) {}
                        @Override public void onBufferReceived(byte[] buffer) {}
                        @Override public void onEndOfSpeech() {
                            nativeSpeechActive = false;
                            JSObject ev = new JSObject();
                            ev.put("state", "ended");
                            notifyListeners("nativeSpeechState", ev);
                        }
                        @Override public void onError(int error) {
                            nativeSpeechActive = false;
                            JSObject ev = new JSObject();
                            ev.put("state", "error");
                            ev.put("code", error);
                            notifyListeners("nativeSpeechState", ev);
                        }
                        @Override public void onResults(Bundle results) {
                            nativeSpeechActive = false;
                            emitSpeechBundle(results, true);
                        }
                        @Override public void onPartialResults(Bundle partial) {
                            emitSpeechBundle(partial, false);
                        }
                        @Override public void onEvent(int eventType, Bundle params) {}
                    });
                    Intent recIntent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                    recIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                    recIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR");
                    recIntent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, partialResults);
                    recIntent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                    nativeSpeechActive = true;
                    nativeSpeechRecognizer.startListening(recIntent);
                    JSObject ret = new JSObject();
                    ret.put("ok", true);
                    ret.put("active", true);
                    call.resolve(ret);
                } catch (Throwable err) {
                    nativeSpeechActive = false;
                    JSObject ret = new JSObject();
                    ret.put("ok", false);
                    ret.put("error", err.getMessage());
                    call.resolve(ret);
                }
            });
        } catch (Throwable err) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("error", err.getMessage());
            call.resolve(ret);
        }
    }

    private void emitSpeechBundle(Bundle b, boolean isFinal) {
        if (b == null) return;
        try {
            ArrayList<String> list = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            String txt = (list != null && !list.isEmpty() && list.get(0) != null) ? list.get(0).trim() : "";
            JSObject ev = new JSObject();
            ev.put("transcript", txt);
            ev.put("isFinal", isFinal);
            notifyListeners("nativeSpeechResult", ev);
        } catch (Throwable ignored) {}
    }

    @PluginMethod
    public void stopNativeSpeech(PluginCall call) {
        try {
            new Handler(Looper.getMainLooper()).post(() -> {
                try {
                    if (nativeSpeechRecognizer != null) {
                        nativeSpeechRecognizer.stopListening();
                    }
                    nativeSpeechActive = false;
                } catch (Throwable ignored) {
                    nativeSpeechActive = false;
                }
            });
        } catch (Throwable ignored) {}
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void ensureMicrophonePermission(PluginCall call) {
        try {
            if (getPermissionState("microphone") == PermissionState.GRANTED) {
                JSObject ret = new JSObject();
                ret.put("granted", true);
                ret.put("alreadyGranted", true);
                call.resolve(ret);
                return;
            }
            requestPermissionForAlias("microphone", call, "microphonePermCallback");
        } catch (Exception err) {
            JSObject ret = new JSObject();
            ret.put("granted", false);
            ret.put("alreadyGranted", false);
            ret.put("error", err.getMessage() != null ? err.getMessage() : "mic_permission_error");
            call.resolve(ret);
        }
    }

    @PermissionCallback
    private void microphonePermCallback(PluginCall call) {
        if (call == null) return;
        boolean ok = getPermissionState("microphone") == PermissionState.GRANTED;
        JSObject ret = new JSObject();
        ret.put("granted", ok);
        ret.put("alreadyGranted", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void startQthService(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notificationsPermCallback");
            return;
        }
        if (getPermissionState("location") != PermissionState.GRANTED) {
            requestPermissionForAlias("location", call, "locationPermCallback");
            return;
        }
        dispatchService(call, AzimuteQthService.ACTION_START);
    }

    @PermissionCallback
    private void notificationsPermCallback(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            call.reject("Permissão de notificações necessária para exibir o QTH na tela bloqueada.");
            return;
        }
        if (getPermissionState("location") != PermissionState.GRANTED) {
            requestPermissionForAlias("location", call, "locationPermCallback");
            return;
        }
        dispatchService(call, AzimuteQthService.ACTION_START);
    }

    @PermissionCallback
    private void locationPermCallback(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            call.reject("Permissão de localização necessária para o serviço QTH em segundo plano.");
            return;
        }
        dispatchService(call, AzimuteQthService.ACTION_START);
    }

    @PluginMethod
    public void updateLockScreenQth(PluginCall call) {
        if (!AzimuteQthService.isRunning()) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("active", false);
            ret.put("skipped", true);
            call.resolve(ret);
            return;
        }
        dispatchService(call, AzimuteQthService.ACTION_UPDATE);
    }

    @PluginMethod
    public void stopQthService(PluginCall call) {
        try {
            Intent intent = new Intent(getContext(), AzimuteQthService.class);
            intent.setAction(AzimuteQthService.ACTION_STOP);
            getContext().startService(intent);
        } catch (Exception ignored) {
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("active", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("active", AzimuteQthService.isRunning());
        ret.put("screenCaptureActive", AzimuteScreenCaptureService.isRunning());
        ret.put("overlayActive", AzimuteOverlayService.isRunning());
        ret.put("canDrawOverlays", Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(getContext()));
        ret.put("androidSdk", Build.VERSION.SDK_INT);
        NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        boolean policyGranted = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && nm != null && nm.isNotificationPolicyAccessGranted();
        ret.put("policyGranted", policyGranted);
        if (getActivity() instanceof MainActivity) {
            MainActivity ma = (MainActivity) getActivity();
            ret.put("immersiveFullscreen", ma.isImmersiveFullscreenEnabled());
            ret.put("blockExternalNotifications", ma.isBlockExternalNotificationsEnabled());
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void setImmersiveFullscreen(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", true);
        if (getActivity() instanceof MainActivity) {
            ((MainActivity) getActivity()).setImmersiveFullscreenPref(enabled);
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("immersiveFullscreen", enabled);
        call.resolve(ret);
    }

    @PluginMethod
    public void setExternalNotificationsBlocked(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", false);
        boolean openSettingsIfNeeded = call.getBoolean("openSettingsIfNeeded", true);
        NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        boolean policyGranted = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && nm != null && nm.isNotificationPolicyAccessGranted();

        if (enabled && !policyGranted) {
            if (openSettingsIfNeeded && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                try {
                    Intent intent = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(intent);
                } catch (Exception ignored) {}
            }
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("permissionRequired", true);
            ret.put("policyGranted", false);
            ret.put("active", false);
            call.resolve(ret);
            return;
        }

        boolean applied = false;
        if (getActivity() instanceof MainActivity) {
            MainActivity ma = (MainActivity) getActivity();
            ma.setBlockExternalNotificationsPref(enabled);
            applied = enabled ? ma.applyExternalNotificationPolicy(true) : true;
        }
        JSObject ret = new JSObject();
        ret.put("ok", applied);
        ret.put("permissionRequired", false);
        ret.put("policyGranted", policyGranted);
        ret.put("active", enabled && applied);
        call.resolve(ret);
    }

    @PluginMethod
    public void openExternalNavigation(PluginCall call) {
        Double latObj = call.getDouble("lat");
        Double lonObj = call.getDouble("lon");
        String label = call.getString("label", "Hospital de Referencia");
        String mode = call.getString("mode", "auto");
        if (latObj == null || lonObj == null) {
            call.reject("Coordenadas invalidas para navegacao");
            return;
        }
        double lat = latObj.doubleValue();
        double lon = lonObj.doubleValue();
        String coordsStr = String.format(Locale.US, "%.6f,%.6f", lat, lon);
        String encodedLabel = Uri.encode(label != null ? label : "Destino");

        boolean launched = false;
        String usedApp = "fallback";

        if ("waze".equals(mode)) {
            launched = tryLaunchUri("waze://?ll=" + coordsStr + "&navigate=yes", "com.waze");
            if (!launched) {
                launched = tryLaunchUri("https://waze.com/ul?ll=" + coordsStr + "&navigate=yes", null);
            }
            if (launched) usedApp = "waze";
        } else if ("gmaps".equals(mode)) {
            launched = tryLaunchUri("google.navigation:q=" + coordsStr, "com.google.android.apps.maps");
            if (launched) usedApp = "google_maps";
        }
        if (!launched) {
            launched = tryLaunchUri("geo:" + coordsStr + "?q=" + coordsStr + "(" + encodedLabel + ")", null);
            if (launched) usedApp = "geo_intent";
        }
        if (!launched) {
            launched = tryLaunchUri("google.navigation:q=" + coordsStr, null);
            if (launched) usedApp = "navigation_intent";
        }
        if (!launched) {
            launched = tryLaunchUri("https://www.google.com/maps/dir/?api=1&destination=" + coordsStr + "&travelmode=driving", null);
            if (launched) usedApp = "browser_maps";
        }

        JSObject ret = new JSObject();
        ret.put("ok", launched);
        ret.put("usedApp", usedApp);
        call.resolve(ret);
    }

    private boolean tryLaunchUri(String uriStr, String pkg) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(uriStr));
            if (pkg != null && !pkg.isEmpty()) {
                intent.setPackage(pkg);
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            if (getContext().getPackageManager() == null || intent.resolveActivity(getContext().getPackageManager()) == null) {
                return false;
            }
            getContext().startActivity(intent);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private final ExecutorService urlProbeExec = Executors.newCachedThreadPool();

    @PluginMethod
    public void openExternalUrl(PluginCall call) {
        String rawUrl = call.getString("url", "").trim();
        if (!(rawUrl.startsWith("https://") || rawUrl.startsWith("http://"))) {
            call.reject("URL externa invalida");
            return;
        }
        boolean ok = tryLaunchUri(rawUrl, null);
        JSObject ret = new JSObject();
        ret.put("ok", ok);
        ret.put("url", rawUrl);
        call.resolve(ret);
    }

    @PluginMethod
    public void probeExternalUrl(PluginCall call) {
        final String rawUrl = call.getString("url", "").trim();
        if (!(rawUrl.startsWith("https://") || rawUrl.startsWith("http://"))) {
            JSObject bad = new JSObject();
            bad.put("ok", false);
            bad.put("blocked", false);
            bad.put("reason", "invalid_url");
            call.resolve(bad);
            return;
        }
        urlProbeExec.execute(() -> {
            boolean blocked = false;
            String reason = "ok";
            String curUrl = rawUrl;
            try {
                for (int hop = 0; hop < 4; hop++) {
                    HttpURLConnection conn = (HttpURLConnection) new URL(curUrl).openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(1500);
                    conn.setReadTimeout(1500);
                    conn.setRequestMethod(hop == 0 ? "HEAD" : "GET");
                    conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36");
                    int code = conn.getResponseCode();
                    if (code == 405 && "HEAD".equals(conn.getRequestMethod())) {
                        conn.disconnect();
                        conn = (HttpURLConnection) new URL(curUrl).openConnection();
                        conn.setInstanceFollowRedirects(false);
                        conn.setConnectTimeout(1500);
                        conn.setReadTimeout(1500);
                        conn.setRequestMethod("GET");
                        conn.setRequestProperty("Range", "bytes=0-0");
                        code = conn.getResponseCode();
                    }
                    String loc = conn.getHeaderField("Location");
                    Map<String, List<String>> hdrs = conn.getHeaderFields();
                    conn.disconnect();

                    if (hdrs != null) {
                        for (Map.Entry<String, List<String>> e : hdrs.entrySet()) {
                            String hName = e.getKey();
                            if (hName == null || e.getValue() == null) continue;
                            String hn = hName.trim().toLowerCase(Locale.US);
                            for (String hVal : e.getValue()) {
                                if (hVal == null) continue;
                                String hv = hVal.trim().toLowerCase(Locale.US);
                                if ("x-frame-options".equals(hn)) {
                                    if (hv.contains("deny") || hv.contains("sameorigin") || hv.contains("allow-from")) {
                                        blocked = true;
                                        reason = "x-frame-options:" + hv;
                                        break;
                                    }
                                } else if ("content-security-policy".equals(hn)) {
                                    int idx = hv.indexOf("frame-ancestors");
                                    if (idx >= 0) {
                                        int semi = hv.indexOf(';', idx);
                                        String dir = (semi > idx ? hv.substring(idx, semi) : hv.substring(idx)).trim();
                                        if (!dir.contains("*")) {
                                            blocked = true;
                                            reason = "csp-frame-ancestors";
                                            break;
                                        }
                                    }
                                }
                            }
                            if (blocked) break;
                        }
                    }
                    if (blocked) break;
                    if (code >= 300 && code < 400 && loc != null && !loc.isEmpty()) {
                        curUrl = new URL(new URL(curUrl), loc).toString();
                        continue;
                    }
                    break;
                }
            } catch (Exception ex) {
                reason = "probe_error";
            }
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("blocked", blocked);
            ret.put("reason", reason);
            ret.put("finalUrl", curUrl);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void startPilotOverlay(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(getContext())) {
            Intent permIntent = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + getContext().getPackageName())
            );
            startActivityForResult(call, permIntent, "overlayPermCallback");
            return;
        }
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "overlayMicPermCallback");
            return;
        }
        if (getActivity() instanceof MainActivity) {
            ((MainActivity) getActivity()).setManualPilotOverlayActive(true);
        }
        dispatchOverlayService(call, AzimuteOverlayService.ACTION_START);
    }

    @ActivityCallback
    private void overlayPermCallback(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(getContext())) {
            call.reject("Permissão 'Sobrepor a outros apps' necessária para exibir o HUD sobre outros aplicativos.");
            return;
        }
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "overlayMicPermCallback");
            return;
        }
        if (getActivity() instanceof MainActivity) {
            ((MainActivity) getActivity()).setManualPilotOverlayActive(true);
        }
        dispatchOverlayService(call, AzimuteOverlayService.ACTION_START);
    }

    @PermissionCallback
    private void overlayMicPermCallback(PluginCall call) {
        if (call == null) return;
        if (getActivity() instanceof MainActivity) {
            ((MainActivity) getActivity()).setManualPilotOverlayActive(true);
        }
        dispatchOverlayService(call, AzimuteOverlayService.ACTION_START);
    }

    @PluginMethod
    public void setOverlaySessionState(PluginCall call) {
        boolean active = call.getBoolean("active", false);
        String room = call.getString("roomCode", "");
        String secretKey = call.getString("secretKey", room);
        String uid = call.getString("uid", "");
        String qra = call.getString("qra", "OPERADOR");
        String brokerHost = call.getString("brokerHost", "broker.emqx.io");
        int brokerPort = call.getInt("brokerPort", 8883);
        String brokerUser = call.getString("brokerUser", "");
        String brokerPass = call.getString("brokerPass", "");
        String tenantPrefix = call.getString("tenantPrefix", "azimute/v3");
        Double lat = call.hasOption("lat") ? call.getDouble("lat") : null;
        Double lng = call.hasOption("lng") ? call.getDouble("lng") : null;
        double dLat = lat != null ? lat.doubleValue() : Double.NaN;
        double dLng = lng != null ? lng.doubleValue() : Double.NaN;
        if (getActivity() instanceof MainActivity) {
            ((MainActivity) getActivity()).setOverlaySessionState(
                active, room, secretKey, uid, qra, brokerHost, brokerPort, brokerUser, brokerPass, tenantPrefix, dLat, dLng
            );
        }
        if (active && AzimuteOverlayService.isRunning()) {
            try {
                Intent svc = new Intent(getContext(), AzimuteOverlayService.class);
                svc.setAction(AzimuteOverlayService.ACTION_UPDATE);
                svc.putExtra("roomCode", room);
                svc.putExtra("secretKey", secretKey);
                svc.putExtra("uid", uid);
                svc.putExtra("qra", qra);
                svc.putExtra("brokerHost", brokerHost);
                svc.putExtra("brokerPort", brokerPort);
                svc.putExtra("brokerUser", brokerUser);
                svc.putExtra("brokerPass", brokerPass);
                svc.putExtra("tenantPrefix", tenantPrefix);
                if (!Double.isNaN(dLat) && !Double.isNaN(dLng)) {
                    svc.putExtra("lat", dLat);
                    svc.putExtra("lng", dLng);
                }
                getContext().startService(svc);
            } catch (Exception ignored) {}
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void updatePilotOverlayPosition(PluginCall call) {
        if (!AzimuteOverlayService.isRunning()) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("active", false);
            call.resolve(ret);
            return;
        }
        dispatchOverlayService(call, AzimuteOverlayService.ACTION_UPDATE);
    }

    @PluginMethod
    public void stopPilotOverlay(PluginCall call) {
        if (getActivity() instanceof MainActivity) {
            ((MainActivity) getActivity()).setManualPilotOverlayActive(false);
        }
        try {
            Intent svc = new Intent(getContext(), AzimuteOverlayService.class);
            svc.setAction(AzimuteOverlayService.ACTION_STOP);
            getContext().startService(svc);
        } catch (Exception ignored) {
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("active", false);
        call.resolve(ret);
    }

    private void dispatchOverlayService(PluginCall call, String action) {
        try {
            Intent svc = new Intent(getContext(), AzimuteOverlayService.class);
            svc.setAction(action);
            svc.putExtra("roomCode", call.getString("roomCode", ""));
            svc.putExtra("secretKey", call.getString("secretKey", call.getString("roomCode", "")));
            svc.putExtra("uid", call.getString("uid", ""));
            svc.putExtra("qra", call.getString("qra", "OPERADOR"));
            svc.putExtra("brokerHost", call.getString("brokerHost", "broker.emqx.io"));
            svc.putExtra("brokerPort", call.getInt("brokerPort", 8883));
            svc.putExtra("brokerUser", call.getString("brokerUser", ""));
            svc.putExtra("brokerPass", call.getString("brokerPass", ""));
            svc.putExtra("tenantPrefix", call.getString("tenantPrefix", "azimute/v3"));
            svc.putExtra("initialPinsJson", call.getString("initialPinsJson", ""));
            if (call.hasOption("lat") && call.hasOption("lng")) {
                Double lat = call.getDouble("lat");
                Double lng = call.getDouble("lng");
                if (lat != null && lng != null) {
                    svc.putExtra("lat", lat.doubleValue());
                    svc.putExtra("lng", lng.doubleValue());
                }
            }
            ContextCompat.startForegroundService(getContext(), svc);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("active", true);
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("Falha ao iniciar AzimuteOverlayService: " + err.getMessage());
        }
    }

    @PluginMethod
    public void startScreenCapture(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "captureNotificationsPermCallback");
            return;
        }
        launchScreenCapturePicker(call);
    }

    @PermissionCallback
    private void captureNotificationsPermCallback(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            call.reject("Permissão de notificações necessária para transmissão contínua de tela no Android 13+.");
            return;
        }
        launchScreenCapturePicker(call);
    }

    private void launchScreenCapturePicker(PluginCall call) {
        MediaProjectionManager mpm = (MediaProjectionManager) getContext().getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        if (mpm == null) {
            call.reject("MediaProjectionManager indisponível");
            return;
        }
        AzimuteScreenCaptureService.setFrameListener(new AzimuteScreenCaptureService.FrameListener() {
            @Override
            public void onFrame(String dataUrl, int width, int height, long seq) {
                JSObject evt = new JSObject();
                evt.put("dataUrl", dataUrl);
                evt.put("width", width);
                evt.put("height", height);
                evt.put("seq", seq);
                notifyListeners("screenFrame", evt);
            }

            @Override
            public void onStopped() {
                JSObject evt = new JSObject();
                evt.put("stopped", true);
                notifyListeners("screenStopped", evt);
            }
        });
        Intent capIntent = mpm.createScreenCaptureIntent();
        startActivityForResult(call, capIntent, "screenCaptureResult");
    }

    @ActivityCallback
    private void screenCaptureResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result == null || result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("Permissão de captura de tela cancelada pelo operador.");
            return;
        }
        try {
            Intent svc = new Intent(getContext(), AzimuteScreenCaptureService.class);
            svc.setAction(AzimuteScreenCaptureService.ACTION_START);
            svc.putExtra("resultCode", result.getResultCode());
            svc.putExtra("data", result.getData());
            svc.putExtra("maxWidth", call.getInt("maxWidth", 480));
            svc.putExtra("fps", call.getInt("fps", 9));
            svc.putExtra("quality", call.getInt("quality", 55));
            ContextCompat.startForegroundService(getContext(), svc);

            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("active", true);
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("Falha ao iniciar AzimuteScreenCaptureService: " + err.getMessage());
        }
    }

    @PluginMethod
    public void stopScreenCapture(PluginCall call) {
        try {
            Intent svc = new Intent(getContext(), AzimuteScreenCaptureService.class);
            svc.setAction(AzimuteScreenCaptureService.ACTION_STOP);
            getContext().startService(svc);
        } catch (Exception ignored) {
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("active", false);
        call.resolve(ret);
    }

    private void dispatchService(PluginCall call, String action) {
        try {
            Intent intent = new Intent(getContext(), AzimuteQthService.class);
            intent.setAction(action);
            intent.putExtra("street", call.getString("street", ""));
            intent.putExtra("suburb", call.getString("suburb", ""));
            intent.putExtra("unit", call.getString("unit", ""));
            intent.putExtra("acc", call.getString("acc", ""));
            ContextCompat.startForegroundService(getContext(), intent);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("active", true);
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("AzimuteQthService failed: " + err.getMessage());
        }
    }
}
