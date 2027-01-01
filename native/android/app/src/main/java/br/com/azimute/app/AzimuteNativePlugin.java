package br.com.azimute.app;

import android.Manifest;
import android.app.Activity;
import android.app.Dialog;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.os.ParcelUuid;
import java.util.Collections;
import java.util.UUID;
import android.content.BroadcastReceiver;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Rect;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.media.AudioAttributes;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.telephony.SmsManager;
import android.util.Base64;
import android.view.Display;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.Surface;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.activity.result.ActivityResult;
import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import androidx.core.content.ContextCompat;
import org.json.JSONArray;
import org.json.JSONObject;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.barcode.BarcodeScanner;
import com.google.mlkit.vision.barcode.BarcodeScanning;
import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

@CapacitorPlugin(
    name = "AzimuteNative",
    permissions = {
        @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" }),
        @Permission(alias = "microphone", strings = { "android.permission.RECORD_AUDIO" }),
        @Permission(alias = "camera", strings = { "android.permission.CAMERA" }),
        @Permission(alias = "location", strings = { "android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION" }),
        @Permission(alias = "sms", strings = { "android.permission.SEND_SMS" }),
        @Permission(alias = "phone", strings = { "android.permission.CALL_PHONE" })
    }
)
public class AzimuteNativePlugin extends Plugin {
    private TextToSpeech nativeTts;
    private volatile boolean nativeTtsReady = false;
    private final Object ttsLock = new Object();
    private PluginCall pendingTtsCall;
    private SpeechRecognizer nativeSpeechRecognizer;
    private volatile boolean nativeSpeechActive = false;
    private final ExecutorService mlOcrExec = Executors.newSingleThreadExecutor();
    private volatile TextRecognizer mlTextRecognizer;
    private volatile BarcodeScanner mlBarcodeScanner;
    private SensorManager nativeCompassManager;
    private Sensor nativeRotationSensor;
    private SensorEventListener nativeCompassListener;
    private volatile boolean compassWatchActive = false;
    private long lastCompassEmitMs = 0L;
    private float lastCompassHeading = Float.NaN;
    public static final String CHANNEL_GROUP_MSGS = "azimute_group_msgs_v1";
    public static final String CHANNEL_GROUP_MSGS_SOUND = "azimute_group_msgs_sound_v2";
    public static final String CHANNEL_GROUP_MSGS_SILENT = "azimute_group_msgs_silent_v2";
    public static final int NOTIF_ID_GROUP_MSGS = 4409;
    private AudioDeviceCallback audioRouteCallback;
    private volatile Ringtone activeFindAlarmRingtone;
    private volatile Runnable activeFindAlarmStopTask;
    private volatile int prevAlarmVolume = -1;
    private volatile Dialog inAppWebDialog;
    private volatile WebView inAppWebView;
    private final Handler pluginMainHandler = new Handler(Looper.getMainLooper());

    @Override
    public void load() {
        super.load();
        prewarmNativeTts();
        registerAudioRouteWatcher();
        registerAprsBgReceiver();
    }

    private void prewarmNativeTts() {
        try {
            if (nativeTts != null) return;
            Context ctx = getContext() != null ? getContext().getApplicationContext() : null;
            if (ctx == null) return;
            new Handler(Looper.getMainLooper()).post(() -> {
                try {
                    if (nativeTts != null) return;
                    initNativeTtsEngine(ctx, null);
                } catch (Throwable ignored) {}
            });
        } catch (Throwable ignored) {}
    }

    private void configureTacticalPtBrVoice(TextToSpeech tts) {
        if (tts == null) return;
        try {
            tts.setLanguage(new Locale("pt", "BR"));
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP && tts.getVoices() != null) {
                Voice bestVoice = null;
                int bestScore = Integer.MIN_VALUE;
                for (Voice v : tts.getVoices()) {
                    if (v == null || v.getLocale() == null) continue;
                    String lang = v.getLocale().getLanguage() != null ? v.getLocale().getLanguage().toLowerCase(Locale.ROOT) : "";
                    String country = v.getLocale().getCountry() != null ? v.getLocale().getCountry().toUpperCase(Locale.ROOT) : "";
                    if (!"pt".equals(lang)) continue;
                    String name = v.getName() != null ? v.getName().toLowerCase(Locale.ROOT) : "";
                    int score = 0;
                    if ("BR".equals(country)) score += 40;
                    if (!v.isNetworkConnectionRequired()) score += 25;
                    if (v.getQuality() >= Voice.QUALITY_HIGH) score += 15;
                    if (name.contains("ptd") || name.contains("jfb") || name.contains("male") || name.contains("masculin")
                        || name.contains("antonio") || name.contains("daniel") || name.contains("ricardo") || name.contains("felipe")
                        || name.contains("tiago") || name.contains("carlos") || name.contains("fabio")) {
                        score += 80;
                    }
                    if (name.contains("afs") || name.contains("fem") || name.contains("female")
                        || name.contains("luciana") || name.contains("maria") || name.contains("fernanda")) {
                        score -= 60;
                    }
                    if (score > bestScore) {
                        bestScore = score;
                        bestVoice = v;
                    }
                }
                if (bestVoice != null) {
                    tts.setVoice(bestVoice);
                }
            }
        } catch (Throwable ignored) {}
    }

    private void initNativeTtsEngine(Context ctx, Runnable onReady) {
        if (ctx == null) return;
        nativeTts = new TextToSpeech(ctx, status -> {
            nativeTtsReady = (status == TextToSpeech.SUCCESS);
            if (nativeTtsReady && nativeTts != null) {
                try {
                    configureTacticalPtBrVoice(nativeTts);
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
            if (onReady != null) {
                try { onReady.run(); } catch (Throwable ignored) {}
            }
        });
    }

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
        try {
            if (mlTextRecognizer != null) {
                mlTextRecognizer.close();
                mlTextRecognizer = null;
            }
            if (mlBarcodeScanner != null) {
                mlBarcodeScanner.close();
                mlBarcodeScanner = null;
            }
            mlOcrExec.shutdownNow();
        } catch (Throwable ignored) {}
        destroyNativeSpeechOnUi();
        compassWatchActive = false;
        unregisterNativeCompassListener();
        unregisterAudioRouteWatcher();
        if (aprsBgReceiver != null) {
            try { getContext().unregisterReceiver(aprsBgReceiver); } catch (Exception ignored) {}
            aprsBgReceiver = null;
        }
        super.handleOnDestroy();
    }

    @Override
    protected void handleOnPause() {
        unregisterNativeCompassListener();
        super.handleOnPause();
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (compassWatchActive) {
            registerNativeCompassListener();
        }
    }

    private int getNativeDisplayScreenAngle() {
        try {
            Display d = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && getActivity() != null) {
                d = getActivity().getDisplay();
            }
            if (d == null) {
                WindowManager wm = (WindowManager) getContext().getSystemService(Context.WINDOW_SERVICE);
                if (wm != null) d = getDefaultDisplayCompat(wm);
            }
            if (d != null) {
                int rot = d.getRotation();
                if (rot == Surface.ROTATION_90) return 90;
                if (rot == Surface.ROTATION_180) return 180;
                if (rot == Surface.ROTATION_270) return 270;
            }
        } catch (Throwable ignored) {}
        return 0;
    }

    @SuppressWarnings("deprecation")
    private Display getDefaultDisplayCompat(WindowManager wm) {
        return wm.getDefaultDisplay();
    }

    private float computeAzimuthDegFromRotMatrix(float[] r, int screenAngle) {
        double tE;
        double tN;
        double tUp;
        if (screenAngle == 90) {
            tE = r[0];
            tN = r[3];
            tUp = r[6];
        } else if (screenAngle == 180) {
            tE = -r[1];
            tN = -r[4];
            tUp = -r[7];
        } else if (screenAngle == 270) {
            tE = -r[0];
            tN = -r[3];
            tUp = -r[6];
        } else {
            tE = r[1];
            tN = r[4];
            tUp = r[7];
        }
        double bE = -r[2];
        double bN = -r[5];
        double bUp = -r[8];
        double tLen = Math.hypot(tE, tN);
        double bLen = Math.hypot(bE, bN);
        double sign = tUp >= 0.0 ? 1.0 : -1.0;
        double w = (bUp > 0.0 && tUp > 0.0)
            ? 1.0
            : Math.max(0.0, Math.min(1.0, (Math.abs(tUp) - 0.55) / 0.30));
        double fE = 0.0;
        double fN = 0.0;
        if (w < 1.0 && tLen > 1e-4) {
            fE += (1.0 - w) * (tE / tLen);
            fN += (1.0 - w) * (tN / tLen);
        }
        if (w > 0.0 && bLen > 1e-4) {
            fE += w * sign * (bE / bLen);
            fN += w * sign * (bN / bLen);
        }
        double azDeg;
        if (Math.hypot(fE, fN) >= 1e-5) {
            azDeg = Math.toDegrees(Math.atan2(fE, fN));
        } else if (bLen > 1e-4) {
            azDeg = Math.toDegrees(Math.atan2(sign * bE, sign * bN));
        } else if (tLen > 1e-4) {
            azDeg = Math.toDegrees(Math.atan2(tE, tN));
        } else {
            float[] ori = new float[3];
            SensorManager.getOrientation(r, ori);
            azDeg = Math.toDegrees(ori[0]) + screenAngle;
        }
        return (float) (((azDeg % 360.0) + 360.0) % 360.0);
    }

    private synchronized boolean registerNativeCompassListener() {
        try {
            if (getContext() == null) return false;
            if (nativeCompassManager == null) {
                nativeCompassManager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
            }
            if (nativeCompassManager == null) return false;
            if (nativeRotationSensor == null) {
                nativeRotationSensor = nativeCompassManager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
                if (nativeRotationSensor == null) {
                    nativeRotationSensor = nativeCompassManager.getDefaultSensor(Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR);
                }
            }
            if (nativeRotationSensor == null) return false;
            unregisterNativeCompassListener();
            nativeCompassListener = new SensorEventListener() {
                @Override
                public void onSensorChanged(SensorEvent event) {
                    if (!compassWatchActive || event == null || event.values == null || event.values.length < 3) return;
                    long now = System.currentTimeMillis();
                    if (now - lastCompassEmitMs < 40L) return;
                    try {
                        float[] rv = event.values.length > 4
                            ? new float[] { event.values[0], event.values[1], event.values[2], event.values[3] }
                            : event.values;
                        float[] rotMat = new float[9];
                        SensorManager.getRotationMatrixFromVector(rotMat, rv);
                        int screenAngle = getNativeDisplayScreenAngle();
                        float headingDeg = computeAzimuthDegFromRotMatrix(rotMat, screenAngle);
                        float rawDeg = (headingDeg - screenAngle + 360.0f) % 360.0f;
                        if (!Float.isNaN(lastCompassHeading)) {
                            float diff = Math.abs(((headingDeg - lastCompassHeading + 540.0f) % 360.0f) - 180.0f);
                            if (diff < 0.8f && (now - lastCompassEmitMs) < 160L) return;
                        }
                        lastCompassEmitMs = now;
                        lastCompassHeading = headingDeg;
                        JSObject ev = new JSObject();
                        ev.put("headingDeg", headingDeg);
                        ev.put("rawDeg", rawDeg);
                        ev.put("screenAngle", screenAngle);
                        ev.put("accuracy", event.accuracy);
                        ev.put("isAbsolute", true);
                        notifyListeners("nativeCompassHeading", ev);
                    } catch (Throwable ignored) {}
                }
                @Override
                public void onAccuracyChanged(Sensor sensor, int accuracy) {}
            };
            nativeCompassManager.registerListener(nativeCompassListener, nativeRotationSensor, SensorManager.SENSOR_DELAY_UI);
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private synchronized void unregisterNativeCompassListener() {
        try {
            if (nativeCompassManager != null && nativeCompassListener != null) {
                nativeCompassManager.unregisterListener(nativeCompassListener);
            }
        } catch (Throwable ignored) {}
        nativeCompassListener = null;
    }

    @PluginMethod
    public void startCompassWatch(PluginCall call) {
        compassWatchActive = true;
        boolean ok = registerNativeCompassListener();
        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("available", ok);
        ret.put("sensorType", nativeRotationSensor != null ? nativeRotationSensor.getType() : -1);
        call.resolve(ret);
    }

    @PluginMethod
    public void stopCompassWatch(PluginCall call) {
        compassWatchActive = false;
        unregisterNativeCompassListener();
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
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
                initNativeTtsEngine(ctx, speakTask);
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
    public void getNativeSpeechCapabilities(PluginCall call) {
        boolean available = false;
        boolean onDevice = false;
        try {
            available = SpeechRecognizer.isRecognitionAvailable(getContext());
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                onDevice = SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext());
            }
        } catch (Throwable ignored) {}
        JSObject ret = new JSObject();
        ret.put("available", available || onDevice);
        ret.put("onDeviceAvailable", onDevice);
        ret.put("micGranted", getPermissionState("microphone") == PermissionState.GRANTED);
        call.resolve(ret);
    }

    @PluginMethod
    public void startNativeSpeech(PluginCall call) {
        final boolean partialResults = call.getBoolean("partialResults", true);
        final boolean preferOffline = call.getBoolean("preferOffline", true);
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
                    boolean hasOnDevice = false;
                    if (preferOffline && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        try {
                            hasOnDevice = SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext());
                        } catch (Throwable ignored) {}
                    }
                    boolean hasStandard = SpeechRecognizer.isRecognitionAvailable(getContext());
                    if (!hasOnDevice && !hasStandard) {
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
                    boolean usingOnDevice = false;
                    if (hasOnDevice && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        try {
                            nativeSpeechRecognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
                            usingOnDevice = true;
                        } catch (Throwable ignored) {
                            nativeSpeechRecognizer = null;
                        }
                    }
                    if (nativeSpeechRecognizer == null) {
                        nativeSpeechRecognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
                    }
                    final boolean finalUsingOnDevice = usingOnDevice;
                    nativeSpeechRecognizer.setRecognitionListener(new RecognitionListener() {
                        @Override public void onReadyForSpeech(Bundle params) {
                            JSObject ev = new JSObject();
                            ev.put("state", "ready");
                            ev.put("onDevice", finalUsingOnDevice);
                            ev.put("preferOffline", preferOffline);
                            notifyListeners("nativeSpeechState", ev);
                        }
                        @Override public void onBeginningOfSpeech() {}
                        @Override public void onRmsChanged(float rmsdB) {}
                        @Override public void onBufferReceived(byte[] buffer) {}
                        @Override public void onEndOfSpeech() {
                            JSObject ev = new JSObject();
                            ev.put("state", "end_of_speech");
                            ev.put("onDevice", finalUsingOnDevice);
                            notifyListeners("nativeSpeechState", ev);
                        }
                        @Override public void onError(int error) {
                            nativeSpeechActive = false;
                            JSObject ev = new JSObject();
                            ev.put("state", "error");
                            ev.put("code", error);
                            ev.put("onDevice", finalUsingOnDevice);
                            ev.put("preferOffline", preferOffline);
                            notifyListeners("nativeSpeechState", ev);
                        }
                        @Override public void onResults(Bundle results) {
                            nativeSpeechActive = false;
                            emitSpeechBundle(results, true);
                            JSObject ev = new JSObject();
                            ev.put("state", "ended");
                            ev.put("onDevice", finalUsingOnDevice);
                            notifyListeners("nativeSpeechState", ev);
                        }
                        @Override public void onPartialResults(Bundle partial) {
                            emitSpeechBundle(partial, false);
                        }
                        @Override public void onEvent(int eventType, Bundle params) {}
                    });
                    Intent recIntent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                    recIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                    recIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR");
                    recIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "pt-BR");
                    if (preferOffline && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        recIntent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
                    }
                    recIntent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
                    recIntent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, partialResults);
                    recIntent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                    nativeSpeechActive = true;
                    nativeSpeechRecognizer.startListening(recIntent);
                    JSObject ret = new JSObject();
                    ret.put("ok", true);
                    ret.put("active", true);
                    ret.put("onDevice", usingOnDevice);
                    ret.put("preferOffline", preferOffline);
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
        final boolean destroyRecognizer = call.getBoolean("destroy", false);
        try {
            Handler mainHandler = new Handler(Looper.getMainLooper());
            boolean posted = mainHandler.post(() -> {
                try {
                    if (nativeSpeechRecognizer != null) {
                        if (destroyRecognizer) {
                            try { nativeSpeechRecognizer.cancel(); } catch (Throwable ignored) {}
                            try { nativeSpeechRecognizer.destroy(); } catch (Throwable ignored) {}
                            nativeSpeechRecognizer = null;
                        } else {
                            nativeSpeechRecognizer.stopListening();
                        }
                    }
                    nativeSpeechActive = false;
                } catch (Throwable ignored) {
                    nativeSpeechActive = false;
                }
                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("destroyed", destroyRecognizer);
                call.resolve(ret);
            });
            if (!posted) {
                nativeSpeechActive = false;
                JSObject ret = new JSObject();
                ret.put("ok", false);
                ret.put("destroyed", false);
                call.resolve(ret);
            }
        } catch (Throwable err) {
            nativeSpeechActive = false;
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("error", err.getMessage() != null ? err.getMessage() : "stop_speech_error");
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void ensureMicrophonePermission(PluginCall call) {
        try {
            if (getPermissionState("microphone") == PermissionState.GRANTED) {
                JSObject ret = new JSObject();
                ret.put("granted", true);
                ret.put("alreadyGranted", true);
                ret.put("permanentlyDenied", false);
                call.resolve(ret);
                return;
            }
            requestPermissionForAlias("microphone", call, "microphonePermCallback");
        } catch (Exception err) {
            JSObject ret = new JSObject();
            ret.put("granted", false);
            ret.put("alreadyGranted", false);
            ret.put("permanentlyDenied", false);
            ret.put("error", err.getMessage() != null ? err.getMessage() : "mic_permission_error");
            call.resolve(ret);
        }
    }

    @PermissionCallback
    private void microphonePermCallback(PluginCall call) {
        if (call == null) return;
        boolean ok = getPermissionState("microphone") == PermissionState.GRANTED;
        boolean permanentlyDenied = false;
        if (!ok && getActivity() != null) {
            try {
                permanentlyDenied = !ActivityCompat.shouldShowRequestPermissionRationale(
                    getActivity(),
                    Manifest.permission.RECORD_AUDIO
                );
            } catch (Exception ignored) {}
        }
        JSObject ret = new JSObject();
        ret.put("granted", ok);
        ret.put("alreadyGranted", false);
        ret.put("permanentlyDenied", permanentlyDenied);
        if (!ok) {
            ret.put(
                "error",
                permanentlyDenied
                    ? "Permissão de microfone bloqueada no Android. Libere nas Configurações do App."
                    : "Permissão RECORD_AUDIO negada no Android."
            );
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        try {
            Intent intent = new Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + getContext().getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            call.resolve(ret);
        } catch (Exception err) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("error", err.getMessage() != null ? err.getMessage() : "open_app_settings_error");
            call.resolve(ret);
        }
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
    public void setStealthRecordingDnd(PluginCall call) {
        boolean active = call.getBoolean("active", false);
        NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        boolean policyGranted = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && nm != null && nm.isNotificationPolicyAccessGranted();
        boolean applied = false;
        if (policyGranted && getActivity() instanceof MainActivity) {
            applied = ((MainActivity) getActivity()).setRecordingDndActive(active);
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("policyGranted", policyGranted);
        ret.put("applied", applied);
        ret.put("active", active && applied);
        call.resolve(ret);
    }

    @PluginMethod
    public void openNotificationPolicySettings(PluginCall call) {
        boolean opened = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                Intent intent = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
                opened = true;
            } catch (Exception ignored) {}
        }
        JSObject ret = new JSObject();
        ret.put("ok", opened);
        call.resolve(ret);
    }

    @PluginMethod
    public void getSafetyCapabilities(PluginCall call) {
        NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        boolean policyGranted = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && nm != null && nm.isNotificationPolicyAccessGranted();
        BatteryManager bm = (BatteryManager) getContext().getSystemService(Context.BATTERY_SERVICE);
        int batPct = -1;
        if (bm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            batPct = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
        }
        JSObject ret = new JSObject();
        ret.put("policyGranted", policyGranted);
        ret.put("smsGranted", getPermissionState("sms") == PermissionState.GRANTED);
        ret.put("phoneGranted", getPermissionState("phone") == PermissionState.GRANTED);
        ret.put("cameraGranted", getPermissionState("camera") == PermissionState.GRANTED);
        ret.put("micGranted", getPermissionState("microphone") == PermissionState.GRANTED);
        ret.put("batteryPct", batPct >= 0 && batPct <= 100 ? batPct : -1);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestSafetyPermissions(PluginCall call) {
        requestPermissionForAliases(new String[] { "sms", "phone", "camera", "microphone", "location" }, call, "safetyPermsCallback");
    }

    @PermissionCallback
    private void safetyPermsCallback(PluginCall call) {
        if (call == null) return;
        getSafetyCapabilities(call);
    }

    @PluginMethod
    @SuppressWarnings("deprecation")
    public void vibratePulse(PluginCall call) {
        JSArray patArr = call.getArray("pattern");
        long[] timings;
        if (patArr != null && patArr.length() > 0) {
            timings = new long[patArr.length()];
            for (int i = 0; i < patArr.length(); i++) {
                try {
                    timings[i] = Math.max(0L, patArr.getLong(i));
                } catch (Exception e) {
                    timings[i] = 100L;
                }
            }
        } else {
            timings = new long[] { 0L, 120L };
        }
        boolean ok = false;
        try {
            Vibrator vib = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) getContext().getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null) vib = vm.getDefaultVibrator();
            } else {
                vib = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vib != null && vib.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vib.vibrate(VibrationEffect.createWaveform(timings, -1));
                } else {
                    vib.vibrate(timings, -1);
                }
                ok = true;
            }
        } catch (Throwable ignored) {}
        JSObject ret = new JSObject();
        ret.put("ok", ok);
        call.resolve(ret);
    }

    @PluginMethod
    @SuppressWarnings("deprecation")
    public void sendEmergencySms(PluginCall call) {
        JSArray contacts = call.getArray("contacts");
        String message = call.getString("message", "").trim();
        if (message.isEmpty() || contacts == null || contacts.length() == 0) {
            JSObject bad = new JSObject();
            bad.put("ok", false);
            bad.put("method", "none");
            bad.put("reason", "missing_contacts_or_message");
            call.resolve(bad);
            return;
        }
        List<String> validNumbers = new ArrayList<>();
        for (int i = 0; i < contacts.length(); i++) {
            try {
                String raw = String.valueOf(contacts.get(i)).replaceAll("[^+0-9]", "");
                if (raw.length() >= 3) validNumbers.add(raw);
            } catch (Exception ignored) {}
        }
        if (validNumbers.isEmpty()) {
            JSObject bad = new JSObject();
            bad.put("ok", false);
            bad.put("method", "none");
            bad.put("reason", "no_valid_numbers");
            call.resolve(bad);
            return;
        }

        if (getPermissionState("sms") == PermissionState.GRANTED) {
            try {
                SmsManager smsMgr = Build.VERSION.SDK_INT >= 31
                    ? getContext().getSystemService(SmsManager.class)
                    : SmsManager.getDefault();
                if (smsMgr != null) {
                    ArrayList<String> parts = smsMgr.divideMessage(message);
                    int sentCount = 0;
                    for (String dest : validNumbers) {
                        smsMgr.sendMultipartTextMessage(dest, null, parts, null, null);
                        sentCount++;
                    }
                    JSObject ok = new JSObject();
                    ok.put("ok", sentCount > 0);
                    ok.put("method", "direct_sms");
                    ok.put("sentCount", sentCount);
                    call.resolve(ok);
                    return;
                }
            } catch (Throwable ignored) {}
        }

        // Fallback seguro: abre compositor SMS com todos os contatos e texto pronto
        boolean composerOpened = false;
        try {
            StringBuilder joined = new StringBuilder();
            for (int i = 0; i < validNumbers.size(); i++) {
                if (i > 0) joined.append(';');
                joined.append(validNumbers.get(i));
            }
            Intent smsIntent = new Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + joined));
            smsIntent.putExtra("sms_body", message);
            smsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(smsIntent);
            composerOpened = true;
        } catch (Throwable ignored) {}

        JSObject ret = new JSObject();
        ret.put("ok", composerOpened);
        ret.put("method", composerOpened ? "sms_composer" : "failed");
        ret.put("sentCount", 0);
        call.resolve(ret);
    }

    @PluginMethod
    public void dialEmergencyNumber(PluginCall call) {
        String num = call.getString("number", "190").replaceAll("[^+0-9*#]", "");
        boolean speakerphone = call.getBoolean("speakerphone", true);
        if (num.isEmpty()) num = "190";
        boolean dialed = false;
        boolean speakerApplied = false;
        String method = "none";
        if (speakerphone) {
            try {
                AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
                if (am != null) {
                    am.setMode(AudioManager.MODE_IN_COMMUNICATION);
                    am.setSpeakerphoneOn(true);
                    speakerApplied = true;
                }
            } catch (Throwable ignored) {}
        }
        try {
            if (getPermissionState("phone") == PermissionState.GRANTED) {
                Intent callInt = new Intent(Intent.ACTION_CALL, Uri.parse("tel:" + num));
                if (speakerphone) {
                    callInt.putExtra("android.telecom.extra.START_CALL_WITH_SPEAKERPHONE", true);
                }
                callInt.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(callInt);
                dialed = true;
                method = "direct_call";
            }
        } catch (Throwable ignored) {}
        if (!dialed) {
            try {
                Intent dialInt = new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + num));
                if (speakerphone) {
                    dialInt.putExtra("android.telecom.extra.START_CALL_WITH_SPEAKERPHONE", true);
                }
                dialInt.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(dialInt);
                dialed = true;
                method = "dialer";
            } catch (Throwable ignored) {}
        }
        JSObject ret = new JSObject();
        ret.put("ok", dialed);
        ret.put("method", method);
        ret.put("number", num);
        ret.put("speakerphoneRequested", speakerphone);
        ret.put("speakerphoneApplied", speakerApplied);
        call.resolve(ret);
    }

    @PluginMethod
    public void reportWatchSafetyAlert(PluginCall call) {
        String kind = call.getString("kind", "fall");
        int bpm = call.getInt("bpm", -1);
        int stillnessSec = call.getInt("stillnessSec", 0);
        boolean immediate = call.getBoolean("immediate", false);
        JSObject ev = new JSObject();
        ev.put("source", "watch_plugin");
        ev.put("kind", "immobilization".equalsIgnoreCase(kind) ? "immobilization" : "fall");
        ev.put("bpm", bpm);
        ev.put("stillnessSec", stillnessSec);
        ev.put("immediate", immediate);
        notifyListeners("watchSafetyAlert", ev);
        call.resolve(ev);
    }

    @PluginMethod
    public void reverseGeocodeNative(PluginCall call) {
        Double latObj = call.getDouble("lat");
        Double lonObj = call.getDouble("lon");
        if (latObj == null || lonObj == null) {
            JSObject err = new JSObject();
            err.put("ok", false);
            call.resolve(err);
            return;
        }
        final double lat = latObj.doubleValue();
        final double lon = lonObj.doubleValue();
        mlOcrExec.execute(() -> {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            try {
                if (android.location.Geocoder.isPresent()) {
                    android.location.Geocoder geocoder = new android.location.Geocoder(getContext(), new Locale("pt", "BR"));
                    List<android.location.Address> list = geocoder.getFromLocation(lat, lon, 1);
                    if (list != null && !list.isEmpty()) {
                        android.location.Address a = list.get(0);
                        String road = a.getThoroughfare() != null ? a.getThoroughfare().trim() : "";
                        String num = a.getSubThoroughfare() != null ? a.getSubThoroughfare().trim() : "";
                        String sub = a.getSubLocality() != null ? a.getSubLocality().trim() : "";
                        String city = a.getLocality() != null ? a.getLocality().trim() : (a.getSubAdminArea() != null ? a.getSubAdminArea().trim() : "");
                        if (!road.isEmpty()) {
                            ret.put("ok", true);
                            ret.put("road", road);
                            ret.put("number", num);
                            ret.put("numberKind", num.isEmpty() ? "none" : "exact");
                            ret.put("suburb", sub);
                            ret.put("city", city);
                            ret.put("source", "android-geocoder");
                        }
                    }
                }
            } catch (Throwable ignored) {}
            call.resolve(ret);
        });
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

    @PluginMethod
    public void openNavigation(PluginCall call) {
        Double latObj = call.getDouble("lat");
        Double lngObj = call.getDouble("lng");
        if (lngObj == null) lngObj = call.getDouble("lon");
        if (latObj == null || lngObj == null) {
            call.reject("Coordenadas invalidas para navegacao");
            return;
        }
        String app = call.getString("app", "auto");
        String label = call.getString("label", "Destino");
        double lat = latObj.doubleValue();
        double lng = lngObj.doubleValue();
        String coordsStr = String.format(Locale.US, "%.6f,%.6f", lat, lng);
        String appNorm = app != null ? app.trim().toLowerCase(Locale.ROOT) : "auto";

        boolean launched = false;
        String usedApp = "fallback";

        if ("waze".equals(appNorm)) {
            launched = tryLaunchUri("waze://?ll=" + coordsStr + "&navigate=yes", "com.waze");
            if (!launched) {
                launched = tryLaunchUri("https://waze.com/ul?ll=" + coordsStr + "&navigate=yes", null);
            }
            if (launched) usedApp = "waze";
        } else if ("gmaps".equals(appNorm) || "google_maps".equals(appNorm) || "maps".equals(appNorm)) {
            launched = tryLaunchUri("google.navigation:q=" + coordsStr, "com.google.android.apps.maps");
            if (!launched) {
                launched = tryLaunchUri("https://www.google.com/maps/dir/?api=1&destination=" + coordsStr + "&travelmode=driving", null);
            }
            if (launched) usedApp = "google_maps";
        } else {
            launched = tryLaunchUri("google.navigation:q=" + coordsStr, "com.google.android.apps.maps");
            if (launched) usedApp = "google_maps";
            if (!launched) {
                launched = tryLaunchUri("waze://?ll=" + coordsStr + "&navigate=yes", "com.waze");
                if (launched) usedApp = "waze";
            }
            if (!launched) {
                launched = tryLaunchUri("geo:" + coordsStr + "?q=" + coordsStr + "(" + Uri.encode(label) + ")", null);
                if (launched) usedApp = "geo_intent";
            }
            if (!launched) {
                launched = tryLaunchUri("https://www.google.com/maps/dir/?api=1&destination=" + coordsStr + "&travelmode=driving", null);
                if (launched) usedApp = "browser_maps";
            }
        }

        JSObject ret = new JSObject();
        ret.put("ok", launched);
        ret.put("usedApp", usedApp);
        call.resolve(ret);
    }

    @PluginMethod
    public void openStreetView(PluginCall call) {
        Double latObj = call.getDouble("lat");
        Double lngObj = call.getDouble("lng");
        if (lngObj == null) lngObj = call.getDouble("lon");
        if (latObj == null || lngObj == null) {
            call.reject("Coordenadas invalidas para Street View");
            return;
        }
        String coordsStr = String.format(Locale.US, "%.6f,%.6f", latObj.doubleValue(), lngObj.doubleValue());

        boolean launched = tryLaunchUri("google.streetview:cbll=" + coordsStr, "com.google.android.apps.maps");
        String usedApp = "streetview_maps";
        if (!launched) {
            launched = tryLaunchUri("google.streetview:cbll=" + coordsStr, null);
            if (launched) usedApp = "streetview_intent";
        }
        if (!launched) {
            launched = tryLaunchUri("https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=" + coordsStr, null);
            if (launched) usedApp = "browser_streetview";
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

    private static final class MlLineRec {
        final String text;
        final int left;
        final int top;
        final int right;
        final int bottom;
        final int width;
        final int height;
        final double confidence;

        MlLineRec(String text, int left, int top, int right, int bottom, double confidence) {
            this.text = text;
            this.left = left;
            this.top = top;
            this.right = right;
            this.bottom = bottom;
            this.width = Math.max(0, right - left);
            this.height = Math.max(0, bottom - top);
            this.confidence = confidence;
        }
    }

    private static final class MlPassRes {
        final int rotationDeg;
        final int imgW;
        final int imgH;
        final List<MlLineRec> lines;
        final String fullText;
        final int alnumCount;
        final double avgConfidence;
        final double score;

        MlPassRes(int rotationDeg, int imgW, int imgH, List<MlLineRec> lines, String fullText, int alnumCount, double avgConfidence) {
            this.rotationDeg = rotationDeg;
            this.imgW = imgW;
            this.imgH = imgH;
            this.lines = lines;
            this.fullText = fullText;
            this.alnumCount = alnumCount;
            this.avgConfidence = avgConfidence;
            this.score = alnumCount * (0.5 + avgConfidence);
        }
    }

    private synchronized TextRecognizer getOrCreateTextRecognizer() {
        if (mlTextRecognizer == null) {
            mlTextRecognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        }
        return mlTextRecognizer;
    }

    private synchronized BarcodeScanner getOrCreateBarcodeScanner() {
        if (mlBarcodeScanner == null) {
            mlBarcodeScanner = BarcodeScanning.getClient();
        }
        return mlBarcodeScanner;
    }

    private MlPassRes runMlKitTextPass(Bitmap bmp, int rotDeg, TextRecognizer recognizer) throws Exception {
        Text result = Tasks.await(recognizer.process(InputImage.fromBitmap(bmp, 0)), 8, TimeUnit.SECONDS);
        List<MlLineRec> rawLines = new ArrayList<>();
        double confSum = 0.0;
        int confCount = 0;

        for (Text.TextBlock block : result.getTextBlocks()) {
            for (Text.Line line : block.getLines()) {
                String lt = line.getText();
                if (lt == null || lt.trim().isEmpty()) continue;
                Rect box = line.getBoundingBox();
                int l = box != null ? box.left : 0;
                int t = box != null ? box.top : 0;
                int r = box != null ? box.right : l;
                int b = box != null ? box.bottom : t;

                double lineConf = -1.0;
                float directConf = line.getConfidence();
                if (directConf >= 0f && directConf <= 1f) {
                    lineConf = directConf;
                } else {
                    double elSum = 0.0;
                    int elCnt = 0;
                    for (Text.Element el : line.getElements()) {
                        float ec = el.getConfidence();
                        if (ec >= 0f && ec <= 1f) {
                            elSum += ec;
                            elCnt++;
                        }
                    }
                    if (elCnt > 0) lineConf = elSum / elCnt;
                }
                if (lineConf >= 0.0) {
                    confSum += lineConf;
                    confCount++;
                }
                rawLines.add(new MlLineRec(lt.trim(), l, t, r, b, lineConf >= 0.0 ? lineConf : 0.85));
            }
        }

        Collections.sort(rawLines, (a, b) -> {
            int c = Integer.compare(a.top, b.top);
            return c != 0 ? c : Integer.compare(a.left, b.left);
        });

        List<List<MlLineRec>> rows = new ArrayList<>();
        List<Integer> rowTops = new ArrayList<>();
        List<Integer> rowHeights = new ArrayList<>();
        for (MlLineRec rec : rawLines) {
            boolean placed = false;
            for (int i = rows.size() - 1; i >= 0; i--) {
                int rTop = rowTops.get(i);
                int rH = rowHeights.get(i);
                int tol = Math.max(10, (int) (Math.max(12, Math.min(rH, rec.height)) * 0.55));
                if (Math.abs(rec.top - rTop) <= tol) {
                    rows.get(i).add(rec);
                    placed = true;
                    break;
                }
            }
            if (!placed) {
                List<MlLineRec> nr = new ArrayList<>();
                nr.add(rec);
                rows.add(nr);
                rowTops.add(rec.top);
                rowHeights.add(Math.max(12, rec.height));
            }
        }

        List<MlLineRec> ordered = new ArrayList<>(rawLines.size());
        StringBuilder sb = new StringBuilder();
        for (List<MlLineRec> row : rows) {
            Collections.sort(row, (a, b) -> Integer.compare(a.left, b.left));
            for (MlLineRec rec : row) {
                ordered.add(rec);
                if (sb.length() > 0) sb.append('\n');
                sb.append(rec.text);
            }
        }

        String joined = sb.toString();
        int alnum = 0;
        for (int i = 0; i < joined.length(); i++) {
            if (Character.isLetterOrDigit(joined.charAt(i))) alnum++;
        }
        double avgConf = confCount > 0 ? (confSum / confCount) : (alnum > 0 ? 0.85 : 0.0);
        return new MlPassRes(rotDeg, bmp.getWidth(), bmp.getHeight(), ordered, joined, alnum, avgConf);
    }

    @PluginMethod
    public void recognizeDocumentText(PluginCall call) {
        final String rawB64 = call.getString("imageBase64", "").trim();
        final boolean tryRotations = call.getBoolean("tryRotations", true);
        if (rawB64.isEmpty()) {
            JSObject bad = new JSObject();
            bad.put("ok", false);
            bad.put("reason", "empty_image");
            call.resolve(bad);
            return;
        }
        mlOcrExec.execute(() -> {
            Bitmap baseBmp = null;
            Bitmap workBmp = null;
            Bitmap bestRotBmp = null;
            try {
                int comma = rawB64.indexOf(',');
                String cleanB64 = (comma >= 0 && rawB64.startsWith("data:")) ? rawB64.substring(comma + 1) : rawB64;
                byte[] bytes = Base64.decode(cleanB64, Base64.DEFAULT);
                baseBmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                if (baseBmp == null) {
                    JSObject bad = new JSObject();
                    bad.put("ok", false);
                    bad.put("reason", "decode_failed");
                    call.resolve(bad);
                    return;
                }
                int bw = baseBmp.getWidth();
                int bh = baseBmp.getHeight();
                int maxDim = Math.max(bw, bh);
                if (maxDim > 1600) {
                    float sc = 1600f / maxDim;
                    workBmp = Bitmap.createScaledBitmap(baseBmp, Math.max(32, Math.round(bw * sc)), Math.max(32, Math.round(bh * sc)), true);
                    if (workBmp != baseBmp) {
                        baseBmp.recycle();
                        baseBmp = null;
                    }
                } else {
                    workBmp = baseBmp;
                    baseBmp = null;
                }

                TextRecognizer tr = getOrCreateTextRecognizer();
                MlPassRes best = runMlKitTextPass(workBmp, 0, tr);
                if (tryRotations && best.alnumCount < 14) {
                    int[] rots = new int[] { 90, 270, 180 };
                    for (int rot : rots) {
                        Matrix mat = new Matrix();
                        mat.postRotate(rot);
                        Bitmap rotBmp = Bitmap.createBitmap(workBmp, 0, 0, workBmp.getWidth(), workBmp.getHeight(), mat, true);
                        try {
                            MlPassRes candidate = runMlKitTextPass(rotBmp, rot, tr);
                            if (candidate.score > best.score + 2.0) {
                                best = candidate;
                                if (bestRotBmp != null && bestRotBmp != workBmp) bestRotBmp.recycle();
                                bestRotBmp = rotBmp;
                                rotBmp = null;
                                if (best.alnumCount >= 45) break;
                            }
                        } finally {
                            if (rotBmp != null && rotBmp != workBmp) rotBmp.recycle();
                        }
                    }
                }

                JSArray barcodeArr = new JSArray();
                try {
                    Bitmap bcTarget = bestRotBmp != null ? bestRotBmp : workBmp;
                    BarcodeScanner bs = getOrCreateBarcodeScanner();
                    List<Barcode> codes = Tasks.await(bs.process(InputImage.fromBitmap(bcTarget, 0)), 4, TimeUnit.SECONDS);
                    if (codes != null) {
                        for (Barcode code : codes) {
                            String rv = code.getRawValue();
                            if (rv != null && !rv.trim().isEmpty()) {
                                barcodeArr.put(rv.trim());
                            }
                        }
                    }
                } catch (Throwable ignored) {}

                JSArray linesArr = new JSArray();
                for (MlLineRec rec : best.lines) {
                    JSObject lo = new JSObject();
                    lo.put("text", rec.text);
                    lo.put("left", rec.left);
                    lo.put("top", rec.top);
                    lo.put("right", rec.right);
                    lo.put("bottom", rec.bottom);
                    lo.put("width", rec.width);
                    lo.put("height", rec.height);
                    lo.put("confidence", Math.round(rec.confidence * 1000.0) / 1000.0);
                    linesArr.put(lo);
                }

                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("engine", "mlkit_offline");
                ret.put("rotationDeg", best.rotationDeg);
                ret.put("imgW", best.imgW);
                ret.put("imgH", best.imgH);
                ret.put("text", best.fullText);
                ret.put("lines", linesArr);
                ret.put("barcodes", barcodeArr);
                ret.put("avgConfidence", Math.round(best.avgConfidence * 1000.0) / 1000.0);
                call.resolve(ret);
            } catch (Throwable ex) {
                JSObject err = new JSObject();
                err.put("ok", false);
                err.put("reason", ex.getMessage() != null ? ex.getMessage() : "mlkit_error");
                call.resolve(err);
            } finally {
                if (bestRotBmp != null && bestRotBmp != workBmp) {
                    try { bestRotBmp.recycle(); } catch (Throwable ignored) {}
                }
                if (workBmp != null) {
                    try { workBmp.recycle(); } catch (Throwable ignored) {}
                }
                if (baseBmp != null) {
                    try { baseBmp.recycle(); } catch (Throwable ignored) {}
                }
            }
        });
    }

    @PluginMethod
    public void openExternalUrl(PluginCall call) {
        String rawUrl = call.getString("url", "").trim();
        boolean useCustomTab = call.getBoolean("useCustomTab", true);
        if (!(rawUrl.startsWith("https://") || rawUrl.startsWith("http://"))) {
            call.reject("URL externa invalida");
            return;
        }
        boolean launched = false;
        String usedMode = "intent_view";
        if (useCustomTab) {
            try {
                CustomTabColorSchemeParams darkScheme = new CustomTabColorSchemeParams.Builder()
                    .setToolbarColor(Color.parseColor("#0D0D0D"))
                    .setNavigationBarColor(Color.parseColor("#010101"))
                    .setSecondaryToolbarColor(Color.parseColor("#161616"))
                    .build();
                CustomTabsIntent customTabsIntent = new CustomTabsIntent.Builder()
                    .setDefaultColorSchemeParams(darkScheme)
                    .setShowTitle(true)
                    .setUrlBarHidingEnabled(true)
                    .build();
                Activity act = getActivity();
                if (act != null) {
                    customTabsIntent.launchUrl(act, Uri.parse(rawUrl));
                    launched = true;
                    usedMode = "custom_tab";
                }
            } catch (Throwable ignored) {
                launched = false;
            }
        }
        if (!launched) {
            launched = tryLaunchUri(rawUrl, null);
            usedMode = "intent_view";
        }
        JSObject ret = new JSObject();
        ret.put("ok", launched);
        ret.put("url", rawUrl);
        ret.put("mode", usedMode);
        call.resolve(ret);
    }

    @PluginMethod
    public void launchNativeApp(PluginCall call) {
        String appId = call.getString("appId", "").trim().toLowerCase(Locale.US);
        String pkg = call.getString("packageName", "").trim();
        String fallbackUrl = call.getString("fallbackUrl", "").trim();
        String copyText = call.getString("copyText", "");
        if (pkg.isEmpty() && "qapp".equals(appId)) {
            pkg = "br.gov.mg.policiamilitar.qapp2";
        }
        if (copyText != null && !copyText.trim().isEmpty()) {
            try {
                ClipboardManager cm = (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) {
                    cm.setPrimaryClip(ClipData.newPlainText("AZIMUTE", copyText.trim()));
                }
            } catch (Throwable ignored) {}
        }

        PackageManager pm = getContext().getPackageManager();
        boolean launched = false;
        String mode = "none";

        if (!pkg.isEmpty() && pm != null) {
            try {
                Intent launchIntent = pm.getLaunchIntentForPackage(pkg);
                if (launchIntent != null) {
                    launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
                    getContext().startActivity(launchIntent);
                    launched = true;
                    mode = "package_launch";
                }
            } catch (Throwable ignored) {
                launched = false;
            }
        } else if ("camera".equals(appId)) {
            try {
                Intent camIntent = new Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA);
                camIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                if (pm != null && camIntent.resolveActivity(pm) != null) {
                    getContext().startActivity(camIntent);
                    launched = true;
                    mode = "camera_intent";
                }
            } catch (Throwable ignored) {}
            if (!launched) {
                try {
                    Intent capIntent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                    capIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    if (pm != null && capIntent.resolveActivity(pm) != null) {
                        getContext().startActivity(capIntent);
                        launched = true;
                        mode = "camera_capture_intent";
                    }
                } catch (Throwable ignored) {}
            }
        } else if ("browser".equals(appId)) {
            try {
                Intent brIntent = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_BROWSER);
                brIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(brIntent);
                launched = true;
                mode = "browser_intent";
            } catch (Throwable ignored) {
                launched = tryLaunchUri(fallbackUrl.isEmpty() ? "https://www.google.com" : fallbackUrl, null);
                if (launched) mode = "browser_uri_fallback";
            }
        }

        if (!launched && (fallbackUrl.startsWith("https://") || fallbackUrl.startsWith("http://"))) {
            launched = tryLaunchUri(fallbackUrl, null);
            if (launched) mode = "fallback_url";
        }

        JSObject ret = new JSObject();
        ret.put("ok", launched);
        ret.put("launched", launched);
        ret.put("appId", appId);
        ret.put("packageName", pkg);
        ret.put("mode", mode);
        if (!launched) ret.put("reason", "app_not_installed");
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
    public void armHardwarePtt(PluginCall call) {
        try {
            if (getActivity() instanceof MainActivity) {
                getActivity().runOnUiThread(() -> {
                    try {
                        ((MainActivity) getActivity()).armP2AudioFocusAndSession();
                    } catch (Exception ignored) {}
                });
            }
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("armed", true);
            call.resolve(ret);
        } catch (Throwable err) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("error", err.getMessage());
            call.resolve(ret);
        }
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

    private static final String DEFAULT_BROKER_HOST = "gff110ff.aka.us-east-1.emqxsl.com";
    private static final int DEFAULT_BROKER_PORT = 8883;
    private static final String DEFAULT_BROKER_USER = "azimute_op";
    private static final String DEFAULT_BROKER_PASS = "BLACKLIST1";

    private String resolveBrokerHost(String rawHost) {
        String clean = rawHost != null ? rawHost.trim() : "";
        return (!clean.isEmpty() && !"broker.emqx.io".equalsIgnoreCase(clean)) ? clean : DEFAULT_BROKER_HOST;
    }

    private String resolveBrokerUser(String rawUser) {
        String clean = rawUser != null ? rawUser.trim() : "";
        return !clean.isEmpty() ? clean : DEFAULT_BROKER_USER;
    }

    private String resolveBrokerPass(String rawPass, String resolvedUser) {
        if (rawPass != null && !rawPass.isEmpty()) return rawPass;
        return DEFAULT_BROKER_USER.equals(resolvedUser) ? DEFAULT_BROKER_PASS : "";
    }

    @PluginMethod
    public void setOverlaySessionState(PluginCall call) {
        boolean active = call.getBoolean("active", false);
        String room = call.getString("roomCode", "");
        String secretKey = call.getString("secretKey", room);
        String uid = call.getString("uid", "");
        String qra = call.getString("qra", "OPERADOR");
        String brokerHost = resolveBrokerHost(call.getString("brokerHost", DEFAULT_BROKER_HOST));
        Integer portObj = call.getInt("brokerPort", DEFAULT_BROKER_PORT);
        int brokerPort = (portObj != null && portObj > 0) ? portObj : DEFAULT_BROKER_PORT;
        String brokerUser = resolveBrokerUser(call.getString("brokerUser", DEFAULT_BROKER_USER));
        String brokerPass = resolveBrokerPass(call.getString("brokerPass", DEFAULT_BROKER_PASS), brokerUser);
        String tenantPrefix = call.getString("tenantPrefix", "azimute/v3");
        Double lat = call.hasOption("lat") ? call.getDouble("lat") : null;
        Double lng = call.hasOption("lng") ? call.getDouble("lng") : null;
        double dLat = lat != null ? lat.doubleValue() : Double.NaN;
        double dLng = lng != null ? lng.doubleValue() : Double.NaN;
        String colorId = call.getString("colorId", "ouro");
        String status = call.getString("status", "EM PATRULHA");
        String shape = call.getString("shape", "triangulo");
        String crewRole = call.getString("crewRole", "");
        String subroomId = call.getString("subroomId", "geral");
        String subroomName = call.getString("subroomName", "GERAL");
        boolean emergency = Boolean.TRUE.equals(call.getBoolean("emergency", false));
        if (getActivity() instanceof MainActivity) {
            ((MainActivity) getActivity()).setOverlaySessionState(
                active, room, secretKey, uid, qra, brokerHost, brokerPort, brokerUser, brokerPass, tenantPrefix, dLat, dLng,
                colorId, status, shape, crewRole, subroomId, subroomName, emergency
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
    public void getBackgroundReadinessJson(PluginCall call) {
        JSObject ret = new JSObject();
        String jsonStr = "{}";
        if (getActivity() instanceof MainActivity) {
            jsonStr = ((MainActivity) getActivity()).getBackgroundReadinessJson();
        }
        try {
            JSONObject parsed = new JSONObject(jsonStr);
            ret = JSObject.fromJSONObject(parsed);
        } catch (Exception ignored) {}
        ret.put("rawJson", jsonStr);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestBatteryExemption(PluginCall call) {
        boolean ok = false;
        if (getActivity() instanceof MainActivity) {
            ok = ((MainActivity) getActivity()).requestBatteryExemption();
        }
        JSObject ret = new JSObject();
        ret.put("ok", ok);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestBackgroundLocationSettings(PluginCall call) {
        boolean ok = false;
        if (getActivity() instanceof MainActivity) {
            ok = ((MainActivity) getActivity()).requestBackgroundLocationSettings();
        }
        JSObject ret = new JSObject();
        ret.put("ok", ok);
        call.resolve(ret);
    }

    @PluginMethod
    public void openDiagnosticFix(PluginCall call) {
        String kind = call.getString("kind", "");
        boolean ok = false;
        Activity act = getActivity();
        if (act == null) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            call.resolve(ret);
            return;
        }
        try {
            if ("fine_location".equals(kind)) {
                if (androidx.core.content.ContextCompat.checkSelfPermission(act, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                    androidx.core.app.ActivityCompat.requestPermissions(act, new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 9101);
                    ok = true;
                } else {
                    Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + act.getPackageName()));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    act.startActivity(i);
                    ok = true;
                }
            } else if ("camera".equals(kind)) {
                if (androidx.core.content.ContextCompat.checkSelfPermission(act, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                    androidx.core.app.ActivityCompat.requestPermissions(act, new String[]{Manifest.permission.CAMERA}, 9102);
                    ok = true;
                } else {
                    Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + act.getPackageName()));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    act.startActivity(i);
                    ok = true;
                }
            } else if ("microphone".equals(kind)) {
                if (androidx.core.content.ContextCompat.checkSelfPermission(act, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                    androidx.core.app.ActivityCompat.requestPermissions(act, new String[]{Manifest.permission.RECORD_AUDIO}, 9103);
                    ok = true;
                } else {
                    Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + act.getPackageName()));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    act.startActivity(i);
                    ok = true;
                }
            } else if ("notifications".equals(kind)) {
                if (Build.VERSION.SDK_INT >= 33 && androidx.core.content.ContextCompat.checkSelfPermission(act, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    androidx.core.app.ActivityCompat.requestPermissions(act, new String[]{Manifest.permission.POST_NOTIFICATIONS}, 9104);
                    ok = true;
                } else {
                    Intent i = new Intent();
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        i.setAction(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                        i.putExtra(Settings.EXTRA_APP_PACKAGE, act.getPackageName());
                    } else {
                        i.setAction(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                        i.setData(Uri.parse("package:" + act.getPackageName()));
                    }
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    act.startActivity(i);
                    ok = true;
                }
            } else if ("bg_location".equals(kind)) {
                if (act instanceof MainActivity) {
                    ok = ((MainActivity) act).requestBackgroundLocationSettings();
                }
            } else if ("battery".equals(kind)) {
                if (act instanceof MainActivity) {
                    ok = ((MainActivity) act).requestBatteryExemption();
                }
            } else if ("gps_system".equals(kind)) {
                Intent i = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                act.startActivity(i);
                ok = true;
            } else if ("exact_alarm".equals(kind)) {
                Intent i;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    i = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + act.getPackageName()));
                } else {
                    i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + act.getPackageName()));
                }
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                act.startActivity(i);
                ok = true;
            }
        } catch (Exception ignored) {
            ok = false;
        }
        JSObject ret = new JSObject();
        ret.put("ok", ok);
        call.resolve(ret);
    }

    @PluginMethod
    public void notifyWebSocketReady(PluginCall call) {
        boolean ready = Boolean.TRUE.equals(call.getBoolean("ready", false));
        if (getActivity() instanceof MainActivity) {
            ((MainActivity) getActivity()).notifyWebSocketReady(ready);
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
            String brokerHost = resolveBrokerHost(call.getString("brokerHost", DEFAULT_BROKER_HOST));
            Integer portObj = call.getInt("brokerPort", DEFAULT_BROKER_PORT);
            int brokerPort = (portObj != null && portObj > 0) ? portObj : DEFAULT_BROKER_PORT;
            String brokerUser = resolveBrokerUser(call.getString("brokerUser", DEFAULT_BROKER_USER));
            String brokerPass = resolveBrokerPass(call.getString("brokerPass", DEFAULT_BROKER_PASS), brokerUser);
            svc.putExtra("brokerHost", brokerHost);
            svc.putExtra("brokerPort", brokerPort);
            svc.putExtra("brokerUser", brokerUser);
            svc.putExtra("brokerPass", brokerPass);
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

    @PluginMethod
    public void setBackgroundShakeConfig(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", true);
        String sensitivity = call.getString("sensitivity", "firm");
        String mode = call.getString("mode", "hospital");
        getContext().getSharedPreferences(MainActivity.NATIVE_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(AzimuteQthService.KEY_BG_SHAKE_ENABLED, enabled)
            .putString(AzimuteQthService.KEY_BG_SHAKE_SENSITIVITY, sensitivity != null ? sensitivity : "firm")
            .putString("bg_shake_mode", mode != null ? mode : "hospital")
            .apply();
        if (AzimuteQthService.isRunning()) {
            try {
                Intent reload = new Intent(getContext(), AzimuteQthService.class);
                reload.setAction(AzimuteQthService.ACTION_RELOAD_SHAKE);
                getContext().startService(reload);
            } catch (Exception ignored) {}
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("enabled", enabled);
        ret.put("sensitivity", sensitivity);
        call.resolve(ret);
    }

    @PluginMethod
    public void bringAppToFront(PluginCall call) {
        boolean ok = false;
        try {
            Intent launch = new Intent(getContext(), MainActivity.class);
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
            getContext().startActivity(launch);
            ok = true;
        } catch (Exception ignored) {}
        JSObject ret = new JSObject();
        ret.put("ok", ok);
        call.resolve(ret);
    }

    @PluginMethod
    public void setTorch(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        boolean ok = false;
        try {
            android.hardware.camera2.CameraManager cm = (android.hardware.camera2.CameraManager) getContext().getSystemService(Context.CAMERA_SERVICE);
            if (cm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                for (String cid : cm.getCameraIdList()) {
                    android.hardware.camera2.CameraCharacteristics cc = cm.getCameraCharacteristics(cid);
                    Boolean hasFlash = cc.get(android.hardware.camera2.CameraCharacteristics.FLASH_INFO_AVAILABLE);
                    Integer lens = cc.get(android.hardware.camera2.CameraCharacteristics.LENS_FACING);
                    if (Boolean.TRUE.equals(hasFlash) && (lens == null || lens == android.hardware.camera2.CameraCharacteristics.LENS_FACING_BACK)) {
                        cm.setTorchMode(cid, on);
                        ok = true;
                        break;
                    }
                }
            }
        } catch (Throwable ignored) {}
        JSObject ret = new JSObject();
        ret.put("ok", ok);
        ret.put("on", on);
        call.resolve(ret);
    }

    public static boolean hasConnectedHeadphones(Context ctx) {
        if (ctx == null) return false;
        try {
            AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                AudioDeviceInfo[] outs = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
                if (outs != null) {
                    for (AudioDeviceInfo dev : outs) {
                        if (dev == null) continue;
                        int t = dev.getType();
                        if (t == AudioDeviceInfo.TYPE_WIRED_HEADSET
                            || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                            || t == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
                            || t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
                            || t == AudioDeviceInfo.TYPE_USB_HEADSET
                            || t == 26 /* TYPE_BLE_HEADSET */
                            || t == 27 /* TYPE_BLE_SPEAKER headset bridge */) {
                            return true;
                        }
                    }
                }
            }
            @SuppressWarnings("deprecation")
            boolean wiredLegacy = am.isWiredHeadsetOn();
            @SuppressWarnings("deprecation")
            boolean btA2dpLegacy = am.isBluetoothA2dpOn();
            @SuppressWarnings("deprecation")
            boolean btScoLegacy = am.isBluetoothScoOn();
            return wiredLegacy || btA2dpLegacy || btScoLegacy;
        } catch (Throwable ignored) {
            return false;
        }
    }

    public static String getAudioRouteKind(Context ctx) {
        if (ctx == null) return "speaker";
        try {
            AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return "speaker";
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                AudioDeviceInfo[] outs = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
                if (outs != null) {
                    for (AudioDeviceInfo dev : outs) {
                        if (dev == null) continue;
                        int t = dev.getType();
                        if (t == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || t == 26) {
                            return "bluetooth";
                        }
                        if (t == AudioDeviceInfo.TYPE_WIRED_HEADSET || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || t == AudioDeviceInfo.TYPE_USB_HEADSET) {
                            return "wired";
                        }
                    }
                }
            }
            @SuppressWarnings("deprecation")
            boolean btLegacy = am.isBluetoothA2dpOn() || am.isBluetoothScoOn();
            if (btLegacy) return "bluetooth";
            @SuppressWarnings("deprecation")
            boolean wiredLegacy = am.isWiredHeadsetOn();
            if (wiredLegacy) return "wired";
        } catch (Throwable ignored) {}
        return "speaker";
    }

    private void emitAudioRouteToJs() {
        try {
            boolean hp = hasConnectedHeadphones(getContext());
            String kind = getAudioRouteKind(getContext());
            String lbl = hp ? ("bluetooth".equals(kind) ? "Fone Bluetooth" : "Fone com fio / USB") : "Alto-falante do aparelho";
            String js = "try{window.dispatchEvent(new CustomEvent('az:audio-route-changed',{detail:{hasHeadphones:"
                + (hp ? "true" : "false")
                + ",kind:'" + kind + "',label:'" + lbl + "'}}));}catch(_){}";
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().post(() -> getBridge().getWebView().evaluateJavascript(js, null));
            }
        } catch (Throwable ignored) {}
    }

    private void registerAudioRouteWatcher() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
        try {
            AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
            if (am == null || audioRouteCallback != null) return;
            audioRouteCallback = new AudioDeviceCallback() {
                @Override
                public void onAudioDevicesAdded(AudioDeviceInfo[] addedDevices) {
                    emitAudioRouteToJs();
                }

                @Override
                public void onAudioDevicesRemoved(AudioDeviceInfo[] removedDevices) {
                    emitAudioRouteToJs();
                }
            };
            am.registerAudioDeviceCallback(audioRouteCallback, new Handler(Looper.getMainLooper()));
        } catch (Throwable ignored) {}
    }

    private void unregisterAudioRouteWatcher() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M || audioRouteCallback == null) return;
        try {
            AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
            if (am != null) am.unregisterAudioDeviceCallback(audioRouteCallback);
        } catch (Throwable ignored) {}
        audioRouteCallback = null;
    }

    @PluginMethod
    public void getAudioRouteStatus(PluginCall call) {
        boolean hp = hasConnectedHeadphones(getContext());
        String kind = getAudioRouteKind(getContext());
        JSObject ret = new JSObject();
        ret.put("hasHeadphones", hp);
        ret.put("kind", kind);
        ret.put("label", hp ? ("bluetooth".equals(kind) ? "Fone Bluetooth" : "Fone com fio / USB") : "Alto-falante do aparelho");
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPostNotificationsPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("notifications", call, "postNotifsOnlyPermCallback");
    }

    @PermissionCallback
    private void postNotifsOnlyPermCallback(PluginCall call) {
        boolean granted = getPermissionState("notifications") == PermissionState.GRANTED;
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    public static void ensureGroupMessagesChannels(NotificationManager mgr) {
        if (mgr == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try { mgr.deleteNotificationChannel(CHANNEL_GROUP_MSGS); } catch (Exception ignored) {}
        NotificationChannel chSound = new NotificationChannel(
            CHANNEL_GROUP_MSGS_SOUND,
            "Mensagens do Grupo AZIMUTE (Com Fone)",
            NotificationManager.IMPORTANCE_HIGH
        );
        chSound.setDescription("Mensagens taticas e fotos recebidas com fone de ouvido ativo.");
        chSound.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        chSound.enableVibration(true);
        chSound.setVibrationPattern(new long[] { 0L, 140L, 70L, 140L });
        chSound.setShowBadge(true);
        try {
            Uri snd = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            if (snd != null) {
                chSound.setSound(
                    snd,
                    new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION_COMMUNICATION_INSTANT)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                );
            }
        } catch (Exception ignored) {}
        mgr.createNotificationChannel(chSound);

        NotificationChannel chSilent = new NotificationChannel(
            CHANNEL_GROUP_MSGS_SILENT,
            "Mensagens do Grupo AZIMUTE (Sigilo / Sem Fone)",
            NotificationManager.IMPORTANCE_HIGH
        );
        chSilent.setDescription("Notificacao visual Heads-Up silenciosa quando nenhum fone de ouvido estiver conectado.");
        chSilent.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        chSilent.setSound(null, null);
        chSilent.enableVibration(false);
        chSilent.setShowBadge(true);
        mgr.createNotificationChannel(chSilent);
    }

    @PluginMethod
    public void showGroupMessageNotification(PluginCall call) {
        try {
            NotificationManager mgr = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
            if (mgr == null) {
                JSObject r = new JSObject();
                r.put("ok", false);
                r.put("reason", "notification_manager_unavailable");
                call.resolve(r);
                return;
            }
            if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
                JSObject r = new JSObject();
                r.put("ok", false);
                r.put("reason", "permission_required");
                call.resolve(r);
                return;
            }
            ensureGroupMessagesChannels(mgr);

            boolean hasHp = hasConnectedHeadphones(getContext());
            boolean silent = call.getBoolean("silent", !hasHp);
            String channelId = silent ? CHANNEL_GROUP_MSGS_SILENT : CHANNEL_GROUP_MSGS_SOUND;

            String qra = call.getString("qra", "OPERADOR");
            String room = call.getString("room", "GRUPO");
            String text = call.getString("text", "Nova mensagem recebida");
            long ts = call.getLong("ts", System.currentTimeMillis());
            int unreadCount = call.getInt("unreadCount", 1);
            String imageDataUrl = call.getString("imageDataUrl", "");
            String historyJson = call.getString("historyJson", "[]");

            Person selfPerson = new Person.Builder().setName("VOCE").build();
            NotificationCompat.MessagingStyle style = new NotificationCompat.MessagingStyle(selfPerson)
                .setGroupConversation(true)
                .setConversationTitle("GRUPO • " + room);

            boolean appendedAny = false;
            try {
                JSONArray arr = new JSONArray(historyJson != null ? historyJson : "[]");
                int start = Math.max(0, arr.length() - 6);
                for (int i = start; i < arr.length(); i++) {
                    JSONObject item = arr.optJSONObject(i);
                    if (item == null) continue;
                    String mQra = item.optString("qra", qra);
                    String mText = item.optString("text", "");
                    long mTs = item.optLong("ts", ts);
                    if (mText.isEmpty()) continue;
                    Person sender = new Person.Builder().setName(mQra).build();
                    style.addMessage(mText, mTs, sender);
                    appendedAny = true;
                }
            } catch (Exception ignored) {}

            if (!appendedAny) {
                Person sender = new Person.Builder().setName(qra).build();
                style.addMessage(text, ts, sender);
            }

            Bitmap previewBmp = null;
            if (imageDataUrl != null && imageDataUrl.startsWith("data:image/")) {
                try {
                    int comma = imageDataUrl.indexOf(',');
                    if (comma > 0) {
                        byte[] raw = Base64.decode(imageDataUrl.substring(comma + 1), Base64.DEFAULT);
                        Bitmap decoded = BitmapFactory.decodeByteArray(raw, 0, raw.length);
                        if (decoded != null) {
                            int maxW = Math.max(1, decoded.getWidth());
                            int maxH = Math.max(1, decoded.getHeight());
                            float sc = Math.min(1.0f, 384.0f / Math.max(maxW, maxH));
                            previewBmp = Bitmap.createScaledBitmap(decoded, Math.max(1, Math.round(maxW * sc)), Math.max(1, Math.round(maxH * sc)), true);
                            if (decoded != previewBmp) decoded.recycle();
                        }
                    }
                } catch (Throwable ignored) {}
            }

            Intent openIntent = new Intent(getContext(), MainActivity.class);
            openIntent.setAction("br.com.azimute.app.OPEN_GROUP_CHAT");
            openIntent.putExtra("az_open_group_chat", true);
            openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
                : PendingIntent.FLAG_UPDATE_CURRENT;
            PendingIntent pendingIntent = PendingIntent.getActivity(getContext(), 9401, openIntent, piFlags);

            NotificationCompat.Builder b = new NotificationCompat.Builder(getContext(), channelId)
                .setSmallIcon(R.drawable.ic_stat_azimute)
                .setColor(0xFFC5A869)
                .setContentTitle(qra + " (" + room + ")")
                .setContentText(text)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setSilent(silent)
                .setNumber(Math.max(1, unreadCount))
                .setAutoCancel(true)
                .setWhen(ts)
                .setShowWhen(true)
                .setContentIntent(pendingIntent);

            if (previewBmp != null) {
                b.setLargeIcon(previewBmp);
            }
            b.setStyle(style);

            mgr.notify(NOTIF_ID_GROUP_MSGS, b.build());
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("silent", silent);
            ret.put("unreadCount", unreadCount);
            call.resolve(ret);
        } catch (Throwable err) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("error", err.getMessage() != null ? err.getMessage() : "notify_error");
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void clearGroupMessageNotifications(PluginCall call) {
        try {
            NotificationManager mgr = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
            if (mgr != null) mgr.cancel(NOTIF_ID_GROUP_MSGS);
        } catch (Exception ignored) {}
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void playFindDeviceAlarm(PluginCall call) {
        int durationMs = Math.max(3000, Math.min(120000, call.getInt("durationMs", 30000)));
        boolean ok = startNativeAlarmStream(getContext(), durationMs);
        JSObject ret = new JSObject();
        ret.put("ok", ok);
        ret.put("bypassSilent", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void stopFindDeviceAlarm(PluginCall call) {
        stopNativeAlarmStream(getContext());
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    private boolean startNativeAlarmStream(Context ctx, int durationMs) {
        if (ctx == null) return false;
        try {
            stopNativeAlarmStream(ctx);
            AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                prevAlarmVolume = am.getStreamVolume(AudioManager.STREAM_ALARM);
                int maxVol = am.getStreamMaxVolume(AudioManager.STREAM_ALARM);
                am.setStreamVolume(AudioManager.STREAM_ALARM, maxVol, 0);
            }
            Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (uri == null) uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            if (uri == null) uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            Ringtone rt = uri != null ? RingtoneManager.getRingtone(ctx.getApplicationContext(), uri) : null;
            if (rt != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    rt.setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build());
                    rt.setLooping(true);
                } else {
                    @SuppressWarnings("deprecation")
                    int streamType = AudioManager.STREAM_ALARM;
                    rt.setStreamType(streamType);
                }
                rt.play();
                activeFindAlarmRingtone = rt;
            }
            Runnable stopTask = () -> stopNativeAlarmStream(ctx);
            activeFindAlarmStopTask = stopTask;
            pluginMainHandler.postDelayed(stopTask, durationMs);
            return rt != null;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private void stopNativeAlarmStream(Context ctx) {
        try {
            if (activeFindAlarmStopTask != null) {
                pluginMainHandler.removeCallbacks(activeFindAlarmStopTask);
                activeFindAlarmStopTask = null;
            }
            if (activeFindAlarmRingtone != null) {
                try { activeFindAlarmRingtone.stop(); } catch (Throwable ignored) {}
                activeFindAlarmRingtone = null;
            }
            if (prevAlarmVolume >= 0 && ctx != null) {
                AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
                if (am != null) am.setStreamVolume(AudioManager.STREAM_ALARM, prevAlarmVolume, 0);
                prevAlarmVolume = -1;
            }
        } catch (Throwable ignored) {}
    }

    @PluginMethod
    public void setRemoteSecurityConfig(PluginCall call) {
        String pol = call.getString("policeNumber", "").trim();
        String passHash = call.getString("passwordHash", "").trim();
        try {
            SharedPreferences sp = getContext().getSharedPreferences("azimute_remote_sec", Context.MODE_PRIVATE);
            sp.edit()
                .putString("policeNumber", pol)
                .putString("passwordHash", passHash)
                .apply();
        } catch (Throwable ignored) {}
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void openInAppWebView(PluginCall call) {
        final String rawUrl = call.getString("url", "").trim();
        final String titleTxt = call.getString("title", "VISOR INTERNO AZIMUTE").trim();
        if (!(rawUrl.startsWith("https://") || rawUrl.startsWith("http://"))) {
            call.reject("URL invalida para visor interno");
            return;
        }
        Activity act = getActivity();
        if (act == null || act.isFinishing()) {
            call.reject("Activity indisponivel");
            return;
        }
        act.runOnUiThread(() -> {
            try {
                dismissInAppWebDialogLocked();
                final Dialog dlg = new Dialog(act, android.R.style.Theme_Black_NoTitleBar_Fullscreen);
                LinearLayout root = new LinearLayout(act);
                root.setOrientation(LinearLayout.VERTICAL);
                root.setBackgroundColor(Color.parseColor("#0D0D0D"));

                LinearLayout topBar = new LinearLayout(act);
                topBar.setOrientation(LinearLayout.HORIZONTAL);
                topBar.setGravity(Gravity.CENTER_VERTICAL);
                topBar.setBackgroundColor(Color.parseColor("#161616"));
                int padH = (int) (10 * act.getResources().getDisplayMetrics().density);
                int padV = (int) (8 * act.getResources().getDisplayMetrics().density);
                topBar.setPadding(padH, padV, padH, padV);

                TextView titleView = new TextView(act);
                titleView.setText(titleTxt.isEmpty() ? "VISOR TV AZIMUTE" : titleTxt);
                titleView.setTextColor(Color.parseColor("#C5A869"));
                titleView.setTextSize(13f);
                titleView.setSingleLine(true);
                LinearLayout.LayoutParams tvLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
                topBar.addView(titleView, tvLp);

                Button backBtn = new Button(act);
                backBtn.setText("VOLTAR");
                backBtn.setTextColor(Color.parseColor("#F2F0EA"));
                backBtn.setBackgroundColor(Color.parseColor("#242424"));
                backBtn.setTextSize(11f);
                topBar.addView(backBtn);

                Button extBtn = new Button(act);
                extBtn.setText("AUXILIAR");
                extBtn.setTextColor(Color.parseColor("#C5A869"));
                extBtn.setBackgroundColor(Color.parseColor("#1C1C1C"));
                extBtn.setTextSize(11f);
                topBar.addView(extBtn);

                Button closeBtn = new Button(act);
                closeBtn.setText("FECHAR");
                closeBtn.setTextColor(Color.parseColor("#FCA5A5"));
                closeBtn.setBackgroundColor(Color.parseColor("#2B1111"));
                closeBtn.setTextSize(11f);
                topBar.addView(closeBtn);

                final WebView wv = new WebView(act);
                WebSettings ws = wv.getSettings();
                ws.setJavaScriptEnabled(true);
                ws.setDomStorageEnabled(true);
                ws.setDatabaseEnabled(true);
                ws.setLoadWithOverviewMode(true);
                ws.setUseWideViewPort(true);
                ws.setSupportZoom(true);
                ws.setBuiltInZoomControls(true);
                ws.setDisplayZoomControls(false);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    ws.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
                    CookieManager.getInstance().setAcceptThirdPartyCookies(wv, true);
                }
                CookieManager.getInstance().setAcceptCookie(true);
                wv.setWebChromeClient(new WebChromeClient() {
                    @Override
                    public void onReceivedTitle(WebView view, String title) {
                        if (title != null && !title.trim().isEmpty()) {
                            titleView.setText(title.trim());
                        }
                    }
                });
                wv.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                        Uri u = request != null ? request.getUrl() : null;
                        String scheme = u != null && u.getScheme() != null ? u.getScheme().toLowerCase(Locale.US) : "";
                        if ("http".equals(scheme) || "https".equals(scheme)) {
                            return false;
                        }
                        return tryLaunchUri(u != null ? u.toString() : "", null);
                    }
                });

                backBtn.setOnClickListener(v -> {
                    if (wv.canGoBack()) wv.goBack();
                    else dismissInAppWebDialogLocked();
                });
                extBtn.setOnClickListener(v -> {
                    String cur = wv.getUrl() != null ? wv.getUrl() : rawUrl;
                    tryLaunchUri(cur, null);
                });
                closeBtn.setOnClickListener(v -> dismissInAppWebDialogLocked());
                dlg.setOnKeyListener((d, keyCode, event) -> {
                    if (keyCode == KeyEvent.KEYCODE_BACK && event.getAction() == KeyEvent.ACTION_UP) {
                        if (wv.canGoBack()) wv.goBack();
                        else dismissInAppWebDialogLocked();
                        return true;
                    }
                    return false;
                });
                dlg.setOnDismissListener(d -> {
                    inAppWebDialog = null;
                    inAppWebView = null;
                });

                root.addView(topBar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
                root.addView(wv, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
                dlg.setContentView(root);
                inAppWebDialog = dlg;
                inAppWebView = wv;
                dlg.show();
                wv.loadUrl(rawUrl);

                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("url", rawUrl);
                ret.put("mode", "in_app_webview");
                call.resolve(ret);
            } catch (Throwable err) {
                JSObject ret = new JSObject();
                ret.put("ok", false);
                ret.put("error", err.getMessage() != null ? err.getMessage() : "webview_error");
                call.resolve(ret);
            }
        });
    }

    @PluginMethod
    public void closeInAppWebView(PluginCall call) {
        Activity act = getActivity();
        if (act != null && !act.isFinishing()) {
            act.runOnUiThread(this::dismissInAppWebDialogLocked);
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    private static final String APH_TIMER_CHANNEL_ID = "azimute_aph_timer_v1";
    private static final int APH_TIMER_NOTIF_ID = 30102;

    @PluginMethod
    public void updateAphTourniquetNotification(PluginCall call) {
        try {
            Context ctx = getContext();
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) {
                call.reject("NotificationManager unavailable");
                return;
            }
            boolean active = call.getBoolean("active", false);
            if (!active) {
                nm.cancel(APH_TIMER_NOTIF_ID);
                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("active", false);
                call.resolve(ret);
                return;
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel ch = nm.getNotificationChannel(APH_TIMER_CHANNEL_ID);
                if (ch == null) {
                    ch = new NotificationChannel(
                        APH_TIMER_CHANNEL_ID,
                        "Cronômetro APH / Torniquete",
                        NotificationManager.IMPORTANCE_LOW
                    );
                    ch.setDescription("Exibe o tempo decorrido dos torniquetes ativos na tela bloqueada.");
                    ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                    ch.setSound(null, null);
                    ch.enableVibration(false);
                    nm.createNotificationChannel(ch);
                }
            }

            String title = call.getString("title", "APH • Torniquete Ativo");
            String text = call.getString("text", "Cronômetro em andamento");
            Long startedAtObj = call.getLong("startedAtMs");
            long startedAtMs = (startedAtObj != null && startedAtObj > 0L) ? startedAtObj : System.currentTimeMillis();

            Intent launchIntent = new Intent(ctx, MainActivity.class);
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent pi = PendingIntent.getActivity(ctx, APH_TIMER_NOTIF_ID, launchIntent, piFlags);

            NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, APH_TIMER_CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setUsesChronometer(true)
                .setWhen(startedAtMs)
                .setShowWhen(true)
                .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setColor(0xFFC5A869)
                .setContentIntent(pi);

            nm.notify(APH_TIMER_NOTIF_ID, builder.build());

            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("active", true);
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("updateAphTourniquetNotification failed: " + err.getMessage());
        }
    }

    @PluginMethod
    public void vibrateHaptic(PluginCall call) {
        try {
            Context ctx = getContext();
            Vibrator vibrator = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null) vibrator = vm.getDefaultVibrator();
            } else {
                vibrator = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vibrator == null || !vibrator.hasVibrator()) {
                JSObject ret = new JSObject();
                ret.put("ok", false);
                call.resolve(ret);
                return;
            }

            JSArray arr = call.getArray("pattern");
            long[] pattern = null;
            if (arr != null && arr.length() > 0) {
                pattern = new long[arr.length()];
                for (int i = 0; i < arr.length(); i++) {
                    pattern[i] = Math.max(0L, arr.optLong(i, 60L));
                }
            }
            int durationMs = Math.max(15, call.getInt("durationMs", 70));

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (pattern != null && pattern.length > 1) {
                    vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1));
                } else {
                    long d = (pattern != null && pattern.length == 1) ? Math.max(15L, pattern[0]) : durationMs;
                    vibrator.vibrate(VibrationEffect.createOneShot(d, VibrationEffect.DEFAULT_AMPLITUDE));
                }
            } else {
                if (pattern != null && pattern.length > 1) {
                    vibrator.vibrate(pattern, -1);
                } else {
                    vibrator.vibrate(durationMs);
                }
            }

            JSObject ret = new JSObject();
            ret.put("ok", true);
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("vibrateHaptic failed: " + err.getMessage());
        }
    }

    private void dismissInAppWebDialogLocked() {
        try {
            if (inAppWebView != null) {
                inAppWebView.stopLoading();
                inAppWebView.destroy();
                inAppWebView = null;
            }
            if (inAppWebDialog != null) {
                if (inAppWebDialog.isShowing()) inAppWebDialog.dismiss();
                inAppWebDialog = null;
            }
        } catch (Throwable ignored) {}
    }

    private volatile AzimuteAprsAudioBridge aprsBridge;
    private BroadcastReceiver aprsBgReceiver;

    private void registerAprsBgReceiver() {
        try {
            if (aprsBgReceiver != null) return;
            aprsBgReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    if (intent == null || !AzimuteBgMqttService.ACTION_APRS_RX_PACKET.equals(intent.getAction())) return;
                    JSObject ev = new JSObject();
                    ev.put("src", intent.getStringExtra("src"));
                    ev.put("srcCall", intent.getStringExtra("srcCall"));
                    ev.put("srcSsid", intent.getIntExtra("srcSsid", 0));
                    ev.put("dst", intent.getStringExtra("dst"));
                    ev.put("path", intent.getStringExtra("path"));
                    ev.put("info", intent.getStringExtra("info"));
                    ev.put("timestampMs", intent.getLongExtra("timestampMs", System.currentTimeMillis()));
                    notifyListeners("aprsPacketReceived", ev);
                }
            };
            IntentFilter filter = new IntentFilter(AzimuteBgMqttService.ACTION_APRS_RX_PACKET);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                getContext().registerReceiver(aprsBgReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                getContext().registerReceiver(aprsBgReceiver, filter);
            }
        } catch (Exception ignored) {}
    }

    @PluginMethod
    public void startAprsBgK1(PluginCall call) {
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("reason", "record_audio_permission_required");
            call.resolve(ret);
            return;
        }
        if (aprsBridge != null) {
            aprsBridge.stopRx();
        }
        Intent svc = new Intent(getContext(), AzimuteBgMqttService.class);
        svc.setAction(AzimuteBgMqttService.ACTION_APRS_BG_START);
        ContextCompat.startForegroundService(getContext(), svc);
        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("background", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void stopAprsBgK1(PluginCall call) {
        Intent svc = new Intent(getContext(), AzimuteBgMqttService.class);
        svc.setAction(AzimuteBgMqttService.ACTION_APRS_BG_STOP);
        getContext().startService(svc);
        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("background", false);
        call.resolve(ret);
    }

    private synchronized AzimuteAprsAudioBridge getOrCreateAprsBridge() {
        if (aprsBridge == null) {
            aprsBridge = new AzimuteAprsAudioBridge(getContext(), pkt -> {
                JSObject ev = new JSObject();
                ev.put("src", pkt.getFullSrc());
                ev.put("srcCall", pkt.srcCall);
                ev.put("srcSsid", pkt.srcSsid);
                ev.put("dst", pkt.getFullDst());
                ev.put("path", pkt.path);
                ev.put("info", pkt.info);
                ev.put("timestampMs", pkt.timestampMs);
                notifyListeners("aprsPacketReceived", ev);
            });
        }
        return aprsBridge;
    }

    @PluginMethod
    public void startAprsK1(PluginCall call) {
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            Activity act = getActivity();
            if (act != null) {
                ActivityCompat.requestPermissions(act, new String[]{Manifest.permission.RECORD_AUDIO}, 30421);
            }
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("running", false);
            ret.put("reason", "record_audio_permission_required");
            call.resolve(ret);
            return;
        }
        boolean started = getOrCreateAprsBridge().startRx();
        JSObject ret = new JSObject();
        ret.put("ok", started);
        ret.put("running", started);
        call.resolve(ret);
    }

    @PluginMethod
    public void stopAprsK1(PluginCall call) {
        if (aprsBridge != null) {
            aprsBridge.stopRx();
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("running", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void sendAprsPacket(PluginCall call) {
        String srcCall = call.getString("srcCall", "AZIMUT");
        int srcSsid = call.getInt("srcSsid", 7);
        String dstCall = call.getString("dstCall", "APAZM1");
        int dstSsid = call.getInt("dstSsid", 0);
        String path = call.getString("path", "WIDE1-1");
        String info = call.getString("info", "");
        int preambleMs = call.getInt("preambleMs", 450);
        Double gainObj = call.getDouble("gain", 0.55);
        double gain = gainObj != null ? gainObj.doubleValue() : 0.55;

        if (info == null || info.trim().isEmpty()) {
            call.reject("Payload APRS vazio");
            return;
        }

        getOrCreateAprsBridge().sendPacketAsync(
            srcCall, srcSsid, dstCall, dstSsid, path, info, preambleMs, gain,
            () -> {
                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("txPackets", getOrCreateAprsBridge().getTxPacketsCount());
                call.resolve(ret);
            }
        );
    }

    @PluginMethod
    public void testAprsTone(PluginCall call) {
        Double freqObj = call.getDouble("freqHz", 1200.0);
        double freqHz = freqObj != null ? freqObj.doubleValue() : 1200.0;
        int durationMs = call.getInt("durationMs", 600);
        Double gainObj = call.getDouble("gain", 0.50);
        double gain = gainObj != null ? gainObj.doubleValue() : 0.50;

        getOrCreateAprsBridge().playTestToneAsync(freqHz, durationMs, gain, () -> {
            JSObject ret = new JSObject();
            ret.put("ok", true);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void getAprsStatus(PluginCall call) {
        AzimuteAprsAudioBridge bridge = aprsBridge;
        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("running", bridge != null && bridge.isRunning());
        ret.put("rxLevel", bridge != null ? bridge.getRxLevelPct() : 0);
        ret.put("rxPackets", bridge != null ? bridge.getRxPacketsCount() : 0);
        ret.put("txPackets", bridge != null ? bridge.getTxPacketsCount() : 0);
        if (bridge != null && bridge.getLastPacket() != null) {
            AzimuteAprsModem.AprsPacket lp = bridge.getLastPacket();
            JSObject pktObj = new JSObject();
            pktObj.put("src", lp.getFullSrc());
            pktObj.put("dst", lp.getFullDst());
            pktObj.put("path", lp.path);
            pktObj.put("info", lp.info);
            pktObj.put("timestampMs", lp.timestampMs);
            ret.put("lastPacket", pktObj);
        }
        call.resolve(ret);
    }

    private static final String SOS_PRIORITY_CHANNEL_ID = "azimute_sos_priority_v1";
    private static final int SOS_PRIORITY_NOTIF_ID = 9050;
    private static final UUID UUID_HR_SERVICE = UUID.fromString("0000180d-0000-1000-8000-00805f9b34fb");
    private static final UUID UUID_HR_CHAR = UUID.fromString("00002a37-0000-1000-8000-00805f9b34fb");
    private static final UUID UUID_BAT_SERVICE = UUID.fromString("0000180f-0000-1000-8000-00805f9b34fb");
    private static final UUID UUID_BAT_CHAR = UUID.fromString("00002a19-0000-1000-8000-00805f9b34fb");
    private static final UUID UUID_CCCD = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");

    private BluetoothGatt bioGatt = null;
    private ScanCallback bioScanCb = null;
    private int bioLastFc = -1;
    private int bioLastBattery = -1;
    private long bioLastTs = 0L;
    private String bioStatus = "Desconectado";
    private String bioDeviceName = "";

    @PluginMethod
    public void showSosPriorityAlert(PluginCall call) {
        String title = call.getString("title", "MODO DE SOCORRO ATIVO");
        String body = call.getString("body", "Alerta prioritario da sala");
        try {
            Context ctx = getContext();
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) { call.reject("NotificationManager unavailable"); return; }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel ch = nm.getNotificationChannel(SOS_PRIORITY_CHANNEL_ID);
                if (ch == null) {
                    ch = new NotificationChannel(SOS_PRIORITY_CHANNEL_ID, "Modo de Socorro Prioritario", NotificationManager.IMPORTANCE_HIGH);
                    ch.setDescription("Alertas criticos de socorro acima da tela bloqueada");
                    ch.enableVibration(true);
                    ch.setVibrationPattern(new long[]{800, 200, 800, 200, 1200});
                    ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                    try { ch.setBypassDnd(true); } catch (Throwable ignored) {}
                    Uri alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
                    if (alarmUri != null) {
                        AudioAttributes attrs = new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ALARM)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build();
                        ch.setSound(alarmUri, attrs);
                    }
                    nm.createNotificationChannel(ch);
                }
            }

            Intent openIntent = new Intent(ctx, MainActivity.class);
            openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent fullPi = PendingIntent.getActivity(ctx, SOS_PRIORITY_NOTIF_ID, openIntent, piFlags);

            NotificationCompat.Builder nb = new NotificationCompat.Builder(ctx, SOS_PRIORITY_CHANNEL_ID)
                .setSmallIcon(ctx.getApplicationInfo().icon)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .setVibrate(new long[]{800, 200, 800, 200, 1200})
                .setContentIntent(fullPi)
                .setFullScreenIntent(fullPi, true);

            nm.notify(SOS_PRIORITY_NOTIF_ID, nb.build());
            JSObject ret = new JSObject();
            ret.put("ok", true);
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("showSosPriorityAlert failed: " + err.getMessage());
        }
    }

    @PluginMethod
    public void cancelSosPriorityAlert(PluginCall call) {
        try {
            NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(SOS_PRIORITY_NOTIF_ID);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("cancelSosPriorityAlert failed: " + err.getMessage());
        }
    }

    @PluginMethod
    public void connectBiometricBle(PluginCall call) {
        try {
            Context ctx = getContext();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.BLUETOOTH_SCAN) != PackageManager.PERMISSION_GRANTED ||
                    ContextCompat.checkSelfPermission(ctx, Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) {
                    call.reject("Permissao Bluetooth pendente");
                    return;
                }
            }
            BluetoothManager bm = (BluetoothManager) ctx.getSystemService(Context.BLUETOOTH_SERVICE);
            BluetoothAdapter adapter = bm != null ? bm.getAdapter() : null;
            if (adapter == null || !adapter.isEnabled()) {
                call.reject("Bluetooth desativado");
                return;
            }
            BluetoothLeScanner scanner = adapter.getBluetoothLeScanner();
            if (scanner == null) { call.reject("Scanner BLE indisponivel"); return; }

            bioStatus = "Reconectando";
            ScanFilter filter = new ScanFilter.Builder().setServiceUuid(new ParcelUuid(UUID_HR_SERVICE)).build();
            ScanSettings settings = new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_POWER).build();
            bioScanCb = new ScanCallback() {
                @Override
                public void onScanResult(int callbackType, ScanResult result) {
                    if (result == null || result.getDevice() == null) return;
                    try { scanner.stopScan(this); } catch (Throwable ignored) {}
                    BluetoothDevice dev = result.getDevice();
                    bioDeviceName = dev.getName() != null ? dev.getName() : "Relogio BLE";
                    bioGatt = dev.connectGatt(ctx, true, new BluetoothGattCallback() {
                        @Override
                        public void onConnectionStateChange(BluetoothGatt gatt, int status, int newState) {
                            if (newState == BluetoothProfile.STATE_CONNECTED) {
                                bioStatus = "Conectado";
                                gatt.discoverServices();
                            } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                                bioStatus = "Reconectando";
                            }
                            emitBioSnapshot();
                        }
                        @Override
                        public void onServicesDiscovered(BluetoothGatt gatt, int status) {
                            BluetoothGattService hrSvc = gatt.getService(UUID_HR_SERVICE);
                            if (hrSvc != null) {
                                BluetoothGattCharacteristic hrChar = hrSvc.getCharacteristic(UUID_HR_CHAR);
                                if (hrChar != null) {
                                    gatt.setCharacteristicNotification(hrChar, true);
                                    BluetoothGattDescriptor desc = hrChar.getDescriptor(UUID_CCCD);
                                    if (desc != null) {
                                        desc.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
                                        gatt.writeDescriptor(desc);
                                    }
                                }
                            }
                            BluetoothGattService batSvc = gatt.getService(UUID_BAT_SERVICE);
                            if (batSvc != null) {
                                BluetoothGattCharacteristic batChar = batSvc.getCharacteristic(UUID_BAT_CHAR);
                                if (batChar != null) gatt.readCharacteristic(batChar);
                            }
                        }
                        @Override
                        public void onCharacteristicChanged(BluetoothGatt gatt, BluetoothGattCharacteristic characteristic) {
                            if (UUID_HR_CHAR.equals(characteristic.getUuid())) {
                                byte[] val = characteristic.getValue();
                                if (val != null && val.length >= 2) {
                                    int flags = val[0] & 0xFF;
                                    int hr = ((flags & 0x01) != 0 && val.length >= 3)
                                        ? ((val[1] & 0xFF) | ((val[2] & 0xFF) << 8))
                                        : (val[1] & 0xFF);
                                    if (hr > 0) {
                                        bioLastFc = hr;
                                        bioLastTs = System.currentTimeMillis();
                                        emitBioSnapshot();
                                    }
                                }
                            }
                        }
                        @Override
                        public void onCharacteristicRead(BluetoothGatt gatt, BluetoothGattCharacteristic characteristic, int status) {
                            if (status == BluetoothGatt.GATT_SUCCESS && UUID_BAT_CHAR.equals(characteristic.getUuid())) {
                                byte[] val = characteristic.getValue();
                                if (val != null && val.length >= 1) {
                                    bioLastBattery = val[0] & 0xFF;
                                    emitBioSnapshot();
                                }
                            }
                        }
                    });
                }
            };
            scanner.startScan(Collections.singletonList(filter), settings, bioScanCb);
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                try { if (bioScanCb != null) scanner.stopScan(bioScanCb); } catch (Throwable ignored) {}
            }, 12000L);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("status", bioStatus);
            call.resolve(ret);
        } catch (SecurityException se) {
            call.reject("Permissao BLE negada: " + se.getMessage());
        } catch (Exception err) {
            call.reject("connectBiometricBle failed: " + err.getMessage());
        }
    }

    @PluginMethod
    public void disconnectBiometricBle(PluginCall call) {
        try {
            if (bioGatt != null) {
                bioGatt.disconnect();
                bioGatt.close();
                bioGatt = null;
            }
            bioStatus = "Desconectado";
            emitBioSnapshot();
            JSObject ret = new JSObject();
            ret.put("ok", true);
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("disconnectBiometricBle failed: " + err.getMessage());
        }
    }

    @PluginMethod
    public void getBiometricSnapshot(PluginCall call) {
        call.resolve(buildBioSnapshotObj());
    }

    private JSObject buildBioSnapshotObj() {
        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("status", bioStatus);
        ret.put("deviceName", bioDeviceName);
        if (bioLastFc > 0) ret.put("fc", bioLastFc);
        if (bioLastBattery >= 0) ret.put("batteryPct", bioLastBattery);
        ret.put("ts", bioLastTs);
        return ret;
    }

    private void emitBioSnapshot() {
        try {
            notifyListeners("azBiometricReading", buildBioSnapshotObj());
        } catch (Throwable ignored) {}
    }

    private final Object pmtilesIoLock = new Object();

    @PluginMethod
    public void getDevicePerformanceStats(PluginCall call) {
        try {
            Context ctx = getContext();
            android.app.ActivityManager am = (android.app.ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
            android.app.ActivityManager.MemoryInfo mi = new android.app.ActivityManager.MemoryInfo();
            if (am != null) am.getMemoryInfo(mi);
            android.os.StatFs sf = new android.os.StatFs(ctx.getFilesDir().getAbsolutePath());
            long availBytes = sf.getAvailableBytes();
            long totalBytes = sf.getTotalBytes();
            int cores = Runtime.getRuntime().availableProcessors();
            boolean isWifi = false;
            try {
                android.net.ConnectivityManager cm = (android.net.ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
                if (cm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    android.net.Network nw = cm.getActiveNetwork();
                    android.net.NetworkCapabilities caps = nw != null ? cm.getNetworkCapabilities(nw) : null;
                    isWifi = caps != null && caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI);
                }
            } catch (Throwable ignored) {}
            JSObject ret = new JSObject();
            ret.put("totalMem", mi.totalMem);
            ret.put("availMem", mi.availMem);
            ret.put("lowMemory", mi.lowMemory);
            ret.put("availableBytes", availBytes);
            ret.put("totalBytes", totalBytes);
            ret.put("cores", cores);
            ret.put("isWifiConnected", isWifi);
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("getDevicePerformanceStats failed: " + err.getMessage());
        }
    }

    private JSONArray readManifestArrayLocked(java.io.File mapsDir) {
        java.io.File mf = new java.io.File(mapsDir, "manifest.json");
        if (!mf.exists() || !mf.isFile()) return new JSONArray();
        try (java.io.FileInputStream fis = new java.io.FileInputStream(mf)) {
            byte[] data = new byte[(int) Math.min(mf.length(), 1024 * 1024)];
            int off = 0;
            while (off < data.length) {
                int r = fis.read(data, off, data.length - off);
                if (r < 0) break;
                off += r;
            }
            JSONObject obj = new JSONObject(new String(data, 0, off, java.nio.charset.StandardCharsets.UTF_8));
            JSONArray arr = obj.optJSONArray("packs");
            return arr != null ? arr : new JSONArray();
        } catch (Throwable ignored) {
            return new JSONArray();
        }
    }

    private void writeManifestArrayLocked(java.io.File mapsDir, JSONArray packs) {
        if (!mapsDir.exists()) mapsDir.mkdirs();
        java.io.File tmp = new java.io.File(mapsDir, "manifest.json.tmp");
        java.io.File dest = new java.io.File(mapsDir, "manifest.json");
        try {
            JSONObject root = new JSONObject();
            root.put("schema", 1);
            root.put("updatedAt", System.currentTimeMillis());
            root.put("packs", packs != null ? packs : new JSONArray());
            byte[] bytes = root.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8);
            try (java.io.FileOutputStream fos = new java.io.FileOutputStream(tmp, false)) {
                fos.write(bytes);
                fos.flush();
            }
            if (dest.exists()) dest.delete();
            tmp.renameTo(dest);
        } catch (Throwable ignored) {
            try { tmp.delete(); } catch (Throwable ignored2) {}
        }
    }

    private void upsertManifestPackLocked(java.io.File mapsDir, java.io.File packFile, String id, String version, String sha256) {
        JSONArray arr = readManifestArrayLocked(mapsDir);
        JSONArray next = new JSONArray();
        long now = System.currentTimeMillis();
        boolean replaced = false;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject it = arr.optJSONObject(i);
            if (it == null) continue;
            if (packFile.getName().equals(it.optString("fileName"))) {
                try {
                    it.put("id", id);
                    it.put("version", version != null ? version : "1.0");
                    it.put("sizeBytes", packFile.length());
                    if (sha256 != null) it.put("sha256", sha256);
                    it.put("type", packFile.getName().contains("dem") ? "dem-terrain" : "base-vector");
                    it.put("downloadedAt", it.optLong("downloadedAt", now));
                    it.put("lastUsedAt", now);
                    next.put(it);
                    replaced = true;
                } catch (Throwable ignored) {}
            } else {
                next.put(it);
            }
        }
        if (!replaced) {
            try {
                JSONObject item = new JSONObject();
                item.put("id", id);
                item.put("fileName", packFile.getName());
                item.put("version", version != null ? version : "1.0");
                item.put("sizeBytes", packFile.length());
                item.put("sha256", sha256 != null ? sha256 : "");
                item.put("type", packFile.getName().contains("dem") ? "dem-terrain" : "base-vector");
                item.put("downloadedAt", now);
                item.put("lastUsedAt", now);
                next.put(item);
            } catch (Throwable ignored) {}
        }
        writeManifestArrayLocked(mapsDir, next);
    }

    @PluginMethod
    public void listOfflineMapPacks(PluginCall call) {
        synchronized (pmtilesIoLock) {
            try {
                java.io.File mapsDir = new java.io.File(getContext().getFilesDir(), "maps");
                JSONArray packs = readManifestArrayLocked(mapsDir);
                java.io.File defPack = new java.io.File(mapsDir, "bh-rmbh.pmtiles");
                if (packs.length() == 0 && defPack.exists() && defPack.isFile()) {
                    upsertManifestPackLocked(mapsDir, defPack, "az-bh-rmbh", "1.0", "");
                    packs = readManifestArrayLocked(mapsDir);
                }
                JSObject ret = new JSObject();
                ret.put("packsJson", packs.toString());
                call.resolve(ret);
            } catch (Exception err) {
                call.reject("listOfflineMapPacks failed: " + err.getMessage());
            }
        }
    }

    @PluginMethod
    public void touchOfflineMapPackUsage(PluginCall call) {
        String fileName = call.getString("fileName", "bh-rmbh.pmtiles").replaceAll("[^a-zA-Z0-9._-]", "");
        synchronized (pmtilesIoLock) {
            try {
                java.io.File mapsDir = new java.io.File(getContext().getFilesDir(), "maps");
                JSONArray packs = readManifestArrayLocked(mapsDir);
                long now = System.currentTimeMillis();
                for (int i = 0; i < packs.length(); i++) {
                    JSONObject it = packs.optJSONObject(i);
                    if (it != null && fileName.equals(it.optString("fileName"))) {
                        it.put("lastUsedAt", now);
                    }
                }
                writeManifestArrayLocked(mapsDir, packs);
                call.resolve(new JSObject().put("ok", true));
            } catch (Exception err) {
                call.reject("touchOfflineMapPackUsage failed: " + err.getMessage());
            }
        }
    }

    @PluginMethod
    public void extractKmzDocKml(PluginCall call) {
        String b64 = call.getString("base64", "");
        if (b64 == null || b64.isEmpty()) {
            call.reject("Empty KMZ payload");
            return;
        }
        try {
            byte[] zipBytes = Base64.decode(b64, Base64.DEFAULT);
            final int MAX_KML_BYTES = 4 * 1024 * 1024;
            try (java.util.zip.ZipInputStream zis = new java.util.zip.ZipInputStream(new java.io.ByteArrayInputStream(zipBytes))) {
                java.util.zip.ZipEntry entry;
                String fallbackKml = null;
                while ((entry = zis.getNextEntry()) != null) {
                    String name = entry.getName() != null ? entry.getName() : "";
                    if (name.contains("..") || name.startsWith("/") || name.startsWith("\\")) {
                        zis.closeEntry();
                        continue;
                    }
                    String lower = name.toLowerCase(Locale.ROOT);
                    if (!entry.isDirectory() && lower.endsWith(".kml")) {
                        java.io.ByteArrayOutputStream baos = new java.io.ByteArrayOutputStream();
                        byte[] buf = new byte[16 * 1024];
                        int total = 0;
                        int n;
                        while ((n = zis.read(buf)) >= 0) {
                            total += n;
                            if (total > MAX_KML_BYTES) {
                                call.reject("KMZ doc.kml excede limite de 4 MB");
                                return;
                            }
                            baos.write(buf, 0, n);
                        }
                        String xml = new String(baos.toByteArray(), java.nio.charset.StandardCharsets.UTF_8);
                        if ("doc.kml".equals(lower) || lower.endsWith("/doc.kml")) {
                            JSObject ret = new JSObject();
                            ret.put("kml", xml);
                            ret.put("entryName", name);
                            call.resolve(ret);
                            return;
                        }
                        if (fallbackKml == null) fallbackKml = xml;
                    }
                    zis.closeEntry();
                }
                if (fallbackKml != null) {
                    JSObject ret = new JSObject();
                    ret.put("kml", fallbackKml);
                    call.resolve(ret);
                    return;
                }
            }
            call.reject("Nenhum doc.kml encontrado no KMZ");
        } catch (Exception err) {
            call.reject("extractKmzDocKml failed: " + err.getMessage());
        }
    }

    @PluginMethod
    public void getOfflineMapPackStatus(PluginCall call) {
        String rawName = call.getString("fileName", "bh-rmbh.pmtiles");
        String safeName = (rawName != null ? rawName.replaceAll("[^a-zA-Z0-9._-]", "") : "bh-rmbh.pmtiles");
        if (safeName.isEmpty()) safeName = "bh-rmbh.pmtiles";
        synchronized (pmtilesIoLock) {
            try {
                java.io.File mapsDir = new java.io.File(getContext().getFilesDir(), "maps");
                java.io.File pack = new java.io.File(mapsDir, safeName);
                JSObject ret = new JSObject();
                boolean exists = pack.exists() && pack.isFile();
                ret.put("exists", exists);
                ret.put("fileName", safeName);
                ret.put("sizeBytes", exists ? pack.length() : 0L);
                ret.put("modifiedAt", exists ? pack.lastModified() : 0L);
                ret.put("path", pack.getAbsolutePath());
                call.resolve(ret);
            } catch (Exception err) {
                call.reject("getOfflineMapPackStatus failed: " + err.getMessage());
            }
        }
    }

    @PluginMethod
    public void importPmtilesFromPicker(PluginCall call) {
        try {
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("*/*");
            startActivityForResult(call, intent, "onPmtilesPicked");
        } catch (Exception err) {
            call.reject("importPmtilesFromPicker failed: " + err.getMessage());
        }
    }

    @ActivityCallback
    private void onPmtilesPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result == null || result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject canceled = new JSObject();
            canceled.put("imported", false);
            canceled.put("canceled", true);
            call.resolve(canceled);
            return;
        }
        final Uri uri = result.getData().getData();
        mlOcrExec.execute(() -> {
            java.io.File mapsDir = new java.io.File(getContext().getFilesDir(), "maps");
            if (!mapsDir.exists()) mapsDir.mkdirs();
            java.io.File tmpFile = new java.io.File(mapsDir, "bh-rmbh.pmtiles.tmp");
            java.io.File destFile = new java.io.File(mapsDir, "bh-rmbh.pmtiles");
            try (java.io.InputStream in = getContext().getContentResolver().openInputStream(uri);
                 java.io.OutputStream out = new java.io.FileOutputStream(tmpFile, false)) {
                if (in == null) {
                    call.reject("Falha ao abrir arquivo selecionado");
                    return;
                }
                byte[] buf = new byte[64 * 1024];
                int n;
                while ((n = in.read(buf)) >= 0) {
                    if (n > 0) out.write(buf, 0, n);
                }
                out.flush();
            } catch (Exception err) {
                try { tmpFile.delete(); } catch (Exception ignored) {}
                call.reject("Erro ao copiar .pmtiles: " + err.getMessage());
                return;
            }
            synchronized (pmtilesIoLock) {
                if (destFile.exists()) destFile.delete();
                if (!tmpFile.renameTo(destFile)) {
                    try { tmpFile.delete(); } catch (Exception ignored) {}
                    call.reject("Falha ao finalizar gravacao de bh-rmbh.pmtiles");
                    return;
                }
                upsertManifestPackLocked(mapsDir, destFile, "az-bh-rmbh", "1.0", "");
                JSObject ret = new JSObject();
                ret.put("imported", true);
                ret.put("sizeBytes", destFile.length());
                ret.put("modifiedAt", destFile.lastModified());
                ret.put("fileName", "bh-rmbh.pmtiles");
                call.resolve(ret);
            }
        });
    }

    @PluginMethod
    public void deleteOfflineMapPack(PluginCall call) {
        String rawName = call.getString("fileName", "bh-rmbh.pmtiles");
        String safeName = (rawName != null ? rawName.replaceAll("[^a-zA-Z0-9._-]", "") : "bh-rmbh.pmtiles");
        if (safeName.isEmpty()) safeName = "bh-rmbh.pmtiles";
        synchronized (pmtilesIoLock) {
            try {
                java.io.File mapsDir = new java.io.File(getContext().getFilesDir(), "maps");
                java.io.File pack = new java.io.File(mapsDir, safeName);
                boolean existed = pack.exists();
                boolean deleted = !existed || pack.delete();
                if (deleted) {
                    JSONArray arr = readManifestArrayLocked(mapsDir);
                    JSONArray next = new JSONArray();
                    for (int i = 0; i < arr.length(); i++) {
                        JSONObject it = arr.optJSONObject(i);
                        if (it != null && !safeName.equals(it.optString("fileName"))) next.put(it);
                    }
                    writeManifestArrayLocked(mapsDir, next);
                }
                JSObject ret = new JSObject();
                ret.put("deleted", deleted);
                ret.put("existed", existed);
                call.resolve(ret);
            } catch (Exception err) {
                call.reject("deleteOfflineMapPack failed: " + err.getMessage());
            }
        }
    }

    @PluginMethod
    public void readPmtilesRange(PluginCall call) {
        long offset = call.getLong("offset", 0L);
        int length = call.getInt("length", 0);
        String fileName = call.getString("fileName", "bh-rmbh.pmtiles");
        if (offset < 0 || length <= 0 || length > 4 * 1024 * 1024) {
            call.reject("Invalid PMTiles range parameters");
            return;
        }
        String safeName = (fileName != null ? fileName.replaceAll("[^a-zA-Z0-9._-]", "") : "bh-rmbh.pmtiles");
        if (safeName.isEmpty()) safeName = "bh-rmbh.pmtiles";
        synchronized (pmtilesIoLock) {
            java.io.File pack = new java.io.File(new java.io.File(getContext().getFilesDir(), "maps"), safeName);
            if (!pack.exists() || !pack.isFile()) {
                call.reject("PMTiles file not found in filesDir/maps");
                return;
            }
            try (java.io.RandomAccessFile raf = new java.io.RandomAccessFile(pack, "r")) {
                long fileLen = raf.length();
                if (offset >= fileLen) {
                    JSObject empty = new JSObject();
                    empty.put("data", "");
                    empty.put("bytesRead", 0);
                    call.resolve(empty);
                    return;
                }
                int toRead = (int) Math.min((long) length, fileLen - offset);
                byte[] buf = new byte[toRead];
                java.nio.ByteBuffer bb = java.nio.ByteBuffer.wrap(buf);
                java.nio.channels.FileChannel ch = raf.getChannel();
                long pos = offset;
                while (bb.hasRemaining()) {
                    int r = ch.read(bb, pos);
                    if (r < 0) break;
                    pos += r;
                }
                int actual = bb.position();
                String b64 = Base64.encodeToString(buf, 0, actual, Base64.NO_WRAP);
                JSObject ret = new JSObject();
                ret.put("data", b64);
                ret.put("bytesRead", actual);
                call.resolve(ret);
            } catch (Exception err) {
                call.reject("readPmtilesRange failed: " + err.getMessage());
            }
        }
    }

    @PluginMethod
    public void shareAzmapPack(PluginCall call) {
        String rawName = call.getString("fileName", "pacote.azmap.json");
        String jsonContent = call.getString("jsonContent", "");
        String summaryText = call.getString("summaryText", "");
        if (jsonContent == null || jsonContent.isEmpty()) {
            call.reject("jsonContent vazio");
            return;
        }
        String safeName = (rawName != null ? rawName.replaceAll("[^a-zA-Z0-9._-]", "_") : "pacote.azmap.json");
        if (safeName.isEmpty()) safeName = "pacote.azmap.json";
        try {
            java.io.File shareDir = new java.io.File(getContext().getCacheDir(), "shared_packs");
            if (!shareDir.exists()) shareDir.mkdirs();
            java.io.File outFile = new java.io.File(shareDir, safeName);
            try (java.io.FileOutputStream fos = new java.io.FileOutputStream(outFile, false)) {
                fos.write(jsonContent.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                fos.flush();
            }
            Uri contentUri = androidx.core.content.FileProvider.getUriForFile(
                getContext(),
                getContext().getPackageName() + ".fileprovider",
                outFile
            );
            Intent sendIntent = new Intent(Intent.ACTION_SEND);
            sendIntent.setType("application/json");
            sendIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
            if (summaryText != null && !summaryText.isEmpty()) {
                sendIntent.putExtra(Intent.EXTRA_TEXT, summaryText);
            }
            sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(sendIntent, "Compartilhar pacote .azmap");
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(chooser);
            JSObject ret = new JSObject();
            ret.put("shared", true);
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("shareAzmapPack failed: " + err.getMessage());
        }
    }

    @PluginMethod
    public void consumePendingIncomingPackUri(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("uri", MainActivity.consumePendingIncomingPackUri());
        call.resolve(ret);
    }

    private String resolveDisplayName(Uri uri) {
        String fallback = "anexo.azmap.json";
        if (uri == null) return fallback;
        try (android.database.Cursor c = getContext().getContentResolver().query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    String name = c.getString(idx);
                    if (name != null && !name.trim().isEmpty()) return name.trim();
                }
            }
        } catch (Exception ignored) {}
        String seg = uri.getLastPathSegment();
        return (seg != null && !seg.trim().isEmpty()) ? seg.trim() : fallback;
    }

    @PluginMethod
    public void readIncomingPackUri(PluginCall call) {
        final String uriStr = call.getString("uri", "");
        if (uriStr == null || uriStr.trim().isEmpty()) {
            call.reject("URI vazio");
            return;
        }
        mlOcrExec.execute(() -> {
            final long MAX_BYTES = 16L * 1024L * 1024L;
            try {
                Uri uri = Uri.parse(uriStr);
                String fileName = resolveDisplayName(uri);
                try (java.io.InputStream rawIn = getContext().getContentResolver().openInputStream(uri)) {
                    if (rawIn == null) {
                        call.reject("Nao foi possivel abrir o anexo");
                        return;
                    }
                    java.io.BufferedInputStream bis = new java.io.BufferedInputStream(rawIn);
                    bis.mark(8);
                    byte[] hdr = new byte[4];
                    int hdrRead = bis.read(hdr);
                    bis.reset();
                    boolean isZip = (hdrRead >= 4 && hdr[0] == 0x50 && hdr[1] == 0x4B && hdr[2] == 0x03 && hdr[3] == 0x04)
                        || fileName.toLowerCase(java.util.Locale.ROOT).endsWith(".kmz");

                    if (isZip) {
                        String firstKml = null;
                        String docKml = null;
                        try (java.util.zip.ZipInputStream zis = new java.util.zip.ZipInputStream(bis)) {
                            java.util.zip.ZipEntry entry;
                            byte[] buf = new byte[16 * 1024];
                            while ((entry = zis.getNextEntry()) != null) {
                                String eName = entry.getName();
                                if (entry.isDirectory() || eName == null || eName.contains("..")) continue;
                                if (!eName.toLowerCase(java.util.Locale.ROOT).endsWith(".kml")) continue;
                                java.io.ByteArrayOutputStream baos = new java.io.ByteArrayOutputStream();
                                long total = 0;
                                int r;
                                while ((r = zis.read(buf)) >= 0) {
                                    total += r;
                                    if (total > 4L * 1024L * 1024L) {
                                        call.reject("KML dentro do KMZ excede limite de 4 MB");
                                        return;
                                    }
                                    baos.write(buf, 0, r);
                                }
                                String kmlText = new String(baos.toByteArray(), java.nio.charset.StandardCharsets.UTF_8);
                                if ("doc.kml".equalsIgnoreCase(eName) || eName.toLowerCase(java.util.Locale.ROOT).endsWith("/doc.kml")) {
                                    docKml = kmlText;
                                    break;
                                }
                                if (firstKml == null) firstKml = kmlText;
                            }
                        }
                        String chosen = docKml != null ? docKml : firstKml;
                        if (chosen == null) {
                            call.reject("KMZ sem arquivo .kml valido");
                            return;
                        }
                        JSObject ret = new JSObject();
                        ret.put("kind", "kml");
                        ret.put("fileName", fileName);
                        ret.put("text", chosen);
                        call.resolve(ret);
                        return;
                    }

                    java.io.ByteArrayOutputStream baos = new java.io.ByteArrayOutputStream();
                    byte[] buf = new byte[32 * 1024];
                    long total = 0;
                    int r;
                    while ((r = bis.read(buf)) >= 0) {
                        total += r;
                        if (total > MAX_BYTES) {
                            call.reject("Arquivo excede limite defensivo de 16 MB");
                            return;
                        }
                        if (r > 0) baos.write(buf, 0, r);
                    }
                    String text = new String(baos.toByteArray(), java.nio.charset.StandardCharsets.UTF_8);
                    String kind = fileName.toLowerCase(java.util.Locale.ROOT).endsWith(".kml") ? "kml" : "azmap";
                    JSObject ret = new JSObject();
                    ret.put("kind", kind);
                    ret.put("fileName", fileName);
                    ret.put("text", text);
                    call.resolve(ret);
                }
            } catch (Exception err) {
                call.reject("readIncomingPackUri failed: " + err.getMessage());
            }
        });
    }

    @PluginMethod
    public void downloadRegionalPackWifiOnly(PluginCall call) {
        final String urlStr = call.getString("url", "");
        final String rawName = call.getString("fileName", "bh-rmbh.pmtiles");
        final String expectedSha = call.getString("expectedSha256", "");
        final long expectedSize = call.getLong("sizeBytes", 0L);
        final String version = call.getString("version", "1.0");
        final String packId = call.getString("packId", "az-bh-rmbh");
        final boolean allowMobile = Boolean.TRUE.equals(call.getBoolean("allowMobile", false));

        if (urlStr == null || (!urlStr.startsWith("https://") && !urlStr.startsWith("http://"))) {
            call.reject("URL de catalogo invalida");
            return;
        }
        String cleanName = (rawName != null ? rawName.replaceAll("[^a-zA-Z0-9._-]", "") : "bh-rmbh.pmtiles");
        if (cleanName.isEmpty()) cleanName = "bh-rmbh.pmtiles";
        final String safeName = cleanName;

        boolean wifiNow = false;
        try {
            android.net.ConnectivityManager cm = (android.net.ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm != null) {
                android.net.Network active = cm.getActiveNetwork();
                android.net.NetworkCapabilities nc = active != null ? cm.getNetworkCapabilities(active) : null;
                wifiNow = nc != null && nc.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI);
            }
        } catch (Exception ignored) {}
        if (!wifiNow && !allowMobile) {
            call.reject("NO_WIFI");
            return;
        }

        mlOcrExec.execute(() -> {
            java.io.File mapsDir = new java.io.File(getContext().getFilesDir(), "maps");
            if (!mapsDir.exists()) mapsDir.mkdirs();
            if (expectedSize > 0L) {
                try {
                    android.os.StatFs stat = new android.os.StatFs(mapsDir.getAbsolutePath());
                    long freeBytes = stat.getAvailableBytes();
                    if (freeBytes < (long) (expectedSize * 1.5d)) {
                        call.reject("Espaco interno insuficiente (necessario 1.5x o tamanho do pacote)");
                        return;
                    }
                } catch (Exception ignored) {}
            }

            java.io.File partFile = new java.io.File(mapsDir, safeName + ".part");
            java.io.File destFile = new java.io.File(mapsDir, safeName);
            long existingLen = (partFile.exists() && partFile.isFile()) ? partFile.length() : 0L;

            java.net.HttpURLConnection conn = null;
            try {
                java.net.URL u = new java.net.URL(urlStr);
                conn = (java.net.HttpURLConnection) u.openConnection();
                conn.setConnectTimeout(12000);
                conn.setReadTimeout(25000);
                conn.setInstanceFollowRedirects(true);
                if (existingLen > 0L) {
                    conn.setRequestProperty("Range", "bytes=" + existingLen + "-");
                }
                int code = conn.getResponseCode();
                boolean append = (code == 206 && existingLen > 0L);
                if (code != 200 && code != 206) {
                    call.reject("HTTP " + code + " ao baixar pacote regional");
                    return;
                }
                if (code == 200 && partFile.exists()) {
                    try { partFile.delete(); } catch (Exception ignored) {}
                    append = false;
                }
                try (java.io.InputStream in = conn.getInputStream();
                     java.io.FileOutputStream fos = new java.io.FileOutputStream(partFile, append)) {
                    byte[] buf = new byte[64 * 1024];
                    int r;
                    while ((r = in.read(buf)) >= 0) {
                        if (r > 0) fos.write(buf, 0, r);
                    }
                    fos.flush();
                }

                String computedSha = "";
                java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
                try (java.io.FileInputStream fis = new java.io.FileInputStream(partFile)) {
                    byte[] buf = new byte[64 * 1024];
                    int r;
                    while ((r = fis.read(buf)) >= 0) {
                        if (r > 0) md.update(buf, 0, r);
                    }
                }
                byte[] digest = md.digest();
                StringBuilder hex = new StringBuilder(digest.length * 2);
                for (byte b : digest) {
                    hex.append(String.format(java.util.Locale.ROOT, "%02x", b & 0xff));
                }
                computedSha = hex.toString();

                if (expectedSha != null && !expectedSha.trim().isEmpty()
                    && !computedSha.equalsIgnoreCase(expectedSha.trim())) {
                    try { partFile.delete(); } catch (Exception ignored) {}
                    call.reject("SHA-256 divergente (arquivo corrompido)");
                    return;
                }

                synchronized (pmtilesIoLock) {
                    if (destFile.exists()) destFile.delete();
                    if (!partFile.renameTo(destFile)) {
                        call.reject("Falha ao concluir renameTo de " + safeName);
                        return;
                    }
                    upsertManifestPackLocked(mapsDir, destFile, packId, version, computedSha);
                    JSObject ret = new JSObject();
                    ret.put("updated", true);
                    ret.put("fileName", safeName);
                    ret.put("version", version);
                    ret.put("sha256", computedSha);
                    ret.put("sizeBytes", destFile.length());
                    call.resolve(ret);
                }
            } catch (Exception err) {
                call.reject("downloadRegionalPackWifiOnly failed: " + err.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private String normQthQuery(String raw) {
        if (raw == null) return "";
        String n = java.text.Normalizer.normalize(raw, java.text.Normalizer.Form.NFD)
            .replaceAll("\\p{InCombiningDiacriticalMarks}+", "");
        return n.toLowerCase(java.util.Locale.ROOT).replaceAll("\\s+", " ").trim();
    }

    @PluginMethod
    public void lookupOfflineQthCell(PluginCall call) {
        final double lat = call.getDouble("lat", Double.NaN);
        final double lng = call.getDouble("lng", Double.NaN);
        final int limit = Math.max(1, Math.min(20, call.getInt("limit", 5)));
        if (Double.isNaN(lat) || Double.isNaN(lng)) {
            JSObject empty = new JSObject();
            empty.put("available", false);
            empty.put("items", new JSArray());
            call.resolve(empty);
            return;
        }
        mlOcrExec.execute(() -> {
            java.io.File dbFile = new java.io.File(new java.io.File(getContext().getFilesDir(), "maps"), "bh-rmbh-qth.sqlite");
            if (!dbFile.exists() || !dbFile.isFile()) {
                JSObject empty = new JSObject();
                empty.put("available", false);
                empty.put("items", new JSArray());
                call.resolve(empty);
                return;
            }
            int cLat = (int) Math.round(lat * 100.0);
            int cLng = (int) Math.round(lng * 100.0);
            try (android.database.sqlite.SQLiteDatabase db = android.database.sqlite.SQLiteDatabase.openDatabase(
                    dbFile.getAbsolutePath(), null, android.database.sqlite.SQLiteDatabase.OPEN_READONLY);
                 android.database.Cursor cur = db.rawQuery(
                    "SELECT name, suburb, city, lat, lng, corner FROM qth_streets " +
                    "WHERE cell_lat BETWEEN ? AND ? AND cell_lng BETWEEN ? AND ? LIMIT 250",
                    new String[] {
                        String.valueOf(cLat - 1), String.valueOf(cLat + 1),
                        String.valueOf(cLng - 1), String.valueOf(cLng + 1)
                    })) {
                java.util.List<JSONObject> hits = new java.util.ArrayList<>();
                while (cur != null && cur.moveToNext()) {
                    double rLat = cur.getDouble(3);
                    double rLng = cur.getDouble(4);
                    double dLat = rLat - lat;
                    double dLng = (rLng - lng) * Math.cos(Math.toRadians(lat));
                    double d2 = dLat * dLat + dLng * dLng;
                    JSONObject obj = new JSONObject();
                    obj.put("street", cur.getString(0));
                    obj.put("suburb", cur.getString(1));
                    obj.put("city", cur.getString(2));
                    obj.put("lat", rLat);
                    obj.put("lng", rLng);
                    obj.put("corner", cur.getString(5));
                    obj.put("_d2", d2);
                    hits.add(obj);
                }
                hits.sort((a, b) -> Double.compare(a.optDouble("_d2", 999), b.optDouble("_d2", 999)));
                JSArray arr = new JSArray();
                for (int i = 0; i < Math.min(limit, hits.size()); i++) {
                    JSONObject it = hits.get(i);
                    it.remove("_d2");
                    arr.put(it);
                }
                JSObject ret = new JSObject();
                ret.put("available", true);
                ret.put("items", arr);
                call.resolve(ret);
            } catch (Exception err) {
                JSObject fail = new JSObject();
                fail.put("available", false);
                fail.put("items", new JSArray());
                call.resolve(fail);
            }
        });
    }

    @PluginMethod
    public void searchOfflineQthIndex(PluginCall call) {
        final String qNorm = normQthQuery(call.getString("query", ""));
        final int limit = Math.max(1, Math.min(30, call.getInt("limit", 12)));
        if (qNorm.length() < 2) {
            JSObject empty = new JSObject();
            empty.put("available", false);
            empty.put("items", new JSArray());
            call.resolve(empty);
            return;
        }
        mlOcrExec.execute(() -> {
            java.io.File dbFile = new java.io.File(new java.io.File(getContext().getFilesDir(), "maps"), "bh-rmbh-qth.sqlite");
            if (!dbFile.exists() || !dbFile.isFile()) {
                JSObject empty = new JSObject();
                empty.put("available", false);
                empty.put("items", new JSArray());
                call.resolve(empty);
                return;
            }
            try (android.database.sqlite.SQLiteDatabase db = android.database.sqlite.SQLiteDatabase.openDatabase(
                    dbFile.getAbsolutePath(), null, android.database.sqlite.SQLiteDatabase.OPEN_READONLY);
                 android.database.Cursor cur = db.rawQuery(
                    "SELECT name, suburb, city, lat, lng FROM qth_streets WHERE name_norm LIKE ? LIMIT ?",
                    new String[] { "%" + qNorm + "%", String.valueOf(limit) })) {
                JSArray arr = new JSArray();
                while (cur != null && cur.moveToNext()) {
                    JSONObject obj = new JSONObject();
                    obj.put("title", cur.getString(0));
                    obj.put("suburb", cur.getString(1));
                    obj.put("city", cur.getString(2));
                    obj.put("lat", cur.getDouble(3));
                    obj.put("lng", cur.getDouble(4));
                    arr.put(obj);
                }
                JSObject ret = new JSObject();
                ret.put("available", true);
                ret.put("items", arr);
                call.resolve(ret);
            } catch (Exception err) {
                JSObject fail = new JSObject();
                fail.put("available", false);
                fail.put("items", new JSArray());
                call.resolve(fail);
            }
        });
    }

    @PluginMethod
    public void openExternalGeoUri(PluginCall call) {
        double lat = call.getDouble("lat", Double.NaN);
        double lng = call.getDouble("lng", Double.NaN);
        String label = call.getString("label", "Destino");
        if (Double.isNaN(lat) || Double.isNaN(lng)) {
            call.reject("Coordenadas invalidas");
            return;
        }
        try {
            String encoded = Uri.encode(label != null ? label : "Destino");
            String geo = String.format(java.util.Locale.ROOT, "geo:%.6f,%.6f?q=%.6f,%.6f(%s)", lat, lng, lat, lng, encoded);
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(geo));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (android.content.ActivityNotFoundException err) {
            JSObject ret = new JSObject();
            ret.put("opened", false);
            ret.put("reason", "NO_APP");
            call.resolve(ret);
        } catch (Exception err) {
            JSObject ret = new JSObject();
            ret.put("opened", false);
            ret.put("reason", err.getMessage());
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void getLastBgFix(PluginCall call) {
        try {
            JSONObject fix = AzimuteBgMqttService.getLastFixJson(getContext());
            int batPct = -1;
            try {
                BatteryManager bm = (BatteryManager) getContext().getSystemService(Context.BATTERY_SERVICE);
                if (bm != null) batPct = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
            } catch (Exception ignored) {}
            boolean ignoringBat = true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                try {
                    android.os.PowerManager pm = (android.os.PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
                    if (pm != null) ignoringBat = pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
                } catch (Exception ignored) {}
            }
            JSObject ret = new JSObject();
            ret.put("hasFix", fix.has("lat") && fix.has("lng"));
            if (fix.has("lat")) ret.put("lat", fix.optDouble("lat"));
            if (fix.has("lng")) ret.put("lng", fix.optDouble("lng"));
            ret.put("accuracy", fix.optDouble("accuracy", 0.0));
            ret.put("speed", fix.optDouble("speed", 0.0));
            ret.put("bearing", fix.optDouble("bearing", 0.0));
            ret.put("ts", fix.optLong("ts", 0L));
            ret.put("provider", fix.optString("provider", ""));
            ret.put("isOffline", AzimuteBgMqttService.isOfflineState());
            ret.put("pendingQueueCount", AzimuteBgMqttService.getPendingQueueCount());
            ret.put("batteryPct", batPct >= 0 && batPct <= 100 ? batPct : -1);
            ret.put("isIgnoringBatteryOptimizations", ignoringBat);
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("getLastBgFix failed: " + err.getMessage());
        }
    }

    private boolean isAccessibilityServiceActive() {
        try {
            String enabled = Settings.Secure.getString(
                getContext().getContentResolver(),
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            );
            if (enabled == null || enabled.isEmpty()) return false;
            String target = getContext().getPackageName() + "/" + AzimuteKeyAccessibilityService.class.getName();
            String shortTarget = getContext().getPackageName() + "/.AzimuteKeyAccessibilityService";
            for (String part : enabled.split(":")) {
                if (target.equalsIgnoreCase(part) || shortTarget.equalsIgnoreCase(part) || part.endsWith("AzimuteKeyAccessibilityService")) {
                    return true;
                }
            }
        } catch (Throwable ignored) {}
        return false;
    }

    @PluginMethod
    public void getShortcutConfig(PluginCall call) {
        try {
            SharedPreferences prefs = getContext().getSharedPreferences(
                AzimuteKeyAccessibilityService.PREFS_KEY_SHORTCUT, Context.MODE_PRIVATE
            );
            String mode = prefs.getString("mode", "default");
            JSObject ret = new JSObject();
            ret.put("mode", mode);
            ret.put("accessibilityEnabled", isAccessibilityServiceActive());
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("getShortcutConfig failed: " + err.getMessage());
        }
    }

    @PluginMethod
    public void setShortcutConfig(PluginCall call) {
        try {
            String mode = call.getString("mode", "default");
            if (!"torch".equals(mode) && !"disabled".equals(mode)) {
                mode = "default";
            }
            SharedPreferences prefs = getContext().getSharedPreferences(
                AzimuteKeyAccessibilityService.PREFS_KEY_SHORTCUT, Context.MODE_PRIVATE
            );
            prefs.edit().putString("mode", mode).apply();
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("mode", mode);
            ret.put("accessibilityEnabled", isAccessibilityServiceActive());
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("setShortcutConfig failed: " + err.getMessage());
        }
    }

    @PluginMethod
    public void isAccessibilityShortcutEnabled(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("enabled", isAccessibilityServiceActive());
        call.resolve(ret);
    }

    @PluginMethod
    public void openAccessibilitySettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception err) {
            JSObject ret = new JSObject();
            ret.put("opened", false);
            ret.put("reason", err.getMessage());
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void consumePendingQuickPins(PluginCall call) {
        try {
            SharedPreferences prefs = getContext().getSharedPreferences(
                AzimuteBgMqttService.PREFS_QUICK_PINS, Context.MODE_PRIVATE
            );
            String itemsJson = prefs.getString("items", "[]");
            prefs.edit().remove("items").apply();
            JSObject ret = new JSObject();
            ret.put("itemsJson", itemsJson != null && !itemsJson.isEmpty() ? itemsJson : "[]");
            call.resolve(ret);
        } catch (Exception err) {
            JSObject ret = new JSObject();
            ret.put("itemsJson", "[]");
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void consumePendingEditQuickPinId(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("id", MainActivity.consumePendingEditQuickPinId());
        call.resolve(ret);
    }

    @PluginMethod
    public void consumePendingMapperDrafts(PluginCall call) {
        try {
            SharedPreferences prefs = getContext().getSharedPreferences(
                AzimuteBgMqttService.PREFS_MAPPER_DRAFTS, Context.MODE_PRIVATE
            );
            String itemsJson = prefs.getString("items", "[]");
            prefs.edit().remove("items").apply();
            JSObject ret = new JSObject();
            ret.put("itemsJson", itemsJson != null && !itemsJson.isEmpty() ? itemsJson : "[]");
            call.resolve(ret);
        } catch (Exception err) {
            JSObject ret = new JSObject();
            ret.put("itemsJson", "[]");
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void getShortcutsConfig(PluginCall call) {
        try {
            Context ctx = getContext();
            String json = AzimuteShortcutsConfig.getJson(ctx);
            boolean micGranted = ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
            boolean notifGranted = Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
            boolean fineLoc = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
            boolean bgLoc = Build.VERSION.SDK_INT < Build.VERSION_CODES.Q
                ? fineLoc
                : (fineLoc && ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED);

            JSObject ret = new JSObject();
            ret.put("configJson", json);
            ret.put("accessibilityEnabled", isAccessibilityServiceActive());
            ret.put("micGranted", micGranted);
            ret.put("notifGranted", notifGranted);
            ret.put("bgLocGranted", bgLoc);
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("getShortcutsConfig failed: " + err.getMessage());
        }
    }

    @PluginMethod
    public void setShortcutsConfig(PluginCall call) {
        try {
            String configJson = call.getString("configJson", "{}");
            AzimuteShortcutsConfig.saveJson(getContext(), configJson);
            if (AzimuteBgMqttService.isRunning()) {
                Intent ref = new Intent(getContext(), AzimuteBgMqttService.class);
                ref.setAction(AzimuteBgMqttService.ACTION_REFRESH_COMMANDS_CARD);
                getContext().startService(ref);
            }
            AzimuteWidgetsUpdater.updateAll(getContext());
            JSObject ret = new JSObject();
            ret.put("ok", true);
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("setShortcutsConfig failed: " + err.getMessage());
        }
    }

    @PluginMethod
    public void triggerCatalogAction(PluginCall call) {
        String action = call.getString("action", "none");
        String source = call.getString("source", "js");
        AzimuteShortcutsConfig.dispatchAction(getContext(), action, source);
        JSObject ret = new JSObject();
        ret.put("ok", !"none".equals(action));
        call.resolve(ret);
    }

    @PluginMethod
    public void consumePendingAnoteNotes(PluginCall call) {
        try {
            SharedPreferences prefs = getContext().getSharedPreferences(
                AzimuteBgMqttService.PREFS_ANOTE_NOTES, Context.MODE_PRIVATE
            );
            String itemsJson = prefs.getString("items", "[]");
            prefs.edit().remove("items").apply();
            JSObject ret = new JSObject();
            ret.put("itemsJson", itemsJson != null && !itemsJson.isEmpty() ? itemsJson : "[]");
            call.resolve(ret);
        } catch (Exception err) {
            JSObject ret = new JSObject();
            ret.put("itemsJson", "[]");
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void readAnoteAudioBase64(PluginCall call) {
        String path = call.getString("path", "");
        if (path == null || path.isEmpty()) {
            call.reject("Caminho vazio");
            return;
        }
        try {
            File baseDir = new File(getContext().getFilesDir(), "anote").getCanonicalFile();
            File f = new File(path).getCanonicalFile();
            if (!f.getPath().startsWith(baseDir.getPath() + File.separator) || !f.exists()) {
                call.reject("Arquivo invalido");
                return;
            }
            byte[] bytes = new byte[(int) Math.min(f.length(), 4L * 1024L * 1024L)];
            try (java.io.FileInputStream fis = new java.io.FileInputStream(f)) {
                int read = fis.read(bytes);
                if (read <= 0) {
                    call.reject("Audio vazio");
                    return;
                }
                String b64 = android.util.Base64.encodeToString(bytes, 0, read, android.util.Base64.NO_WRAP);
                JSObject ret = new JSObject();
                ret.put("mime", "audio/wav");
                ret.put("base64", b64);
                call.resolve(ret);
            }
        } catch (Exception err) {
            call.reject("readAnoteAudioBase64 failed: " + err.getMessage());
        }
    }

    @PluginMethod
    public void getDeviceSensorsSupport(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            android.hardware.SensorManager sm = (android.hardware.SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
            ret.put("gyroscope", sm != null && sm.getDefaultSensor(android.hardware.Sensor.TYPE_GYROSCOPE) != null);
            ret.put("magnetometer", sm != null && sm.getDefaultSensor(android.hardware.Sensor.TYPE_MAGNETIC_FIELD) != null);
            ret.put("proximity", sm != null && sm.getDefaultSensor(android.hardware.Sensor.TYPE_PROXIMITY) != null);
            ret.put("light", sm != null && sm.getDefaultSensor(android.hardware.Sensor.TYPE_LIGHT) != null);
            ret.put("barometer", sm != null && sm.getDefaultSensor(android.hardware.Sensor.TYPE_PRESSURE) != null);
        } catch (Exception ignored) {}
        call.resolve(ret);
    }

    @PluginMethod
    public void consumePendingTriggerAction(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("action", MainActivity.consumePendingTriggerAction());
        call.resolve(ret);
    }

    private volatile boolean apkDownloadCancelled = false;
    private volatile boolean apkDownloadRunning = false;

    private long getInstalledVersionCodeLong() {
        try {
            android.content.pm.PackageInfo pi = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                return pi.getLongVersionCode();
            }
            return pi.versionCode;
        } catch (Exception ignored) {
            return 0L;
        }
    }

    private boolean canInstallUnknownApps() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                return getContext().getPackageManager().canRequestPackageInstalls();
            } catch (Exception ignored) {
                return false;
            }
        }
        return true;
    }

    @PluginMethod
    public void getInstalledAppVersion(PluginCall call) {
        try {
            android.content.pm.PackageInfo pi = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            JSObject ret = new JSObject();
            ret.put("versionName", pi.versionName != null ? pi.versionName : "1.0.0");
            ret.put("versionCode", getInstalledVersionCodeLong());
            ret.put("canInstallPackages", canInstallUnknownApps());
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("getInstalledAppVersion failed: " + err.getMessage());
        }
    }

    @PluginMethod
    public void openInstallUnknownAppsSettings(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            }
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("openInstallUnknownAppsSettings failed: " + err.getMessage());
        }
    }

    @PluginMethod
    public void cancelApkDownload(PluginCall call) {
        apkDownloadCancelled = true;
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void installDownloadedApk(PluginCall call) {
        File apkFile = new File(getContext().getCacheDir(), "azimute-update.apk");
        if (!apkFile.exists() || apkFile.length() < 100_000L) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("reason", "not_found");
            call.resolve(ret);
            return;
        }
        if (!canInstallUnknownApps()) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("needsPermission", true);
            call.resolve(ret);
            return;
        }
        boolean launched = launchApkInstaller(apkFile);
        JSObject ret = new JSObject();
        ret.put("ok", launched);
        call.resolve(ret);
    }

    private boolean launchApkInstaller(File apkFile) {
        try {
            Uri contentUri = androidx.core.content.FileProvider.getUriForFile(
                getContext(),
                getContext().getPackageName() + ".fileprovider",
                apkFile
            );
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(installIntent);
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private void emitApkProgress(long downloaded, long total, int percent, String status) {
        JSObject ev = new JSObject();
        ev.put("bytesDownloaded", downloaded);
        ev.put("totalBytes", total);
        ev.put("percent", percent);
        ev.put("status", status);
        notifyListeners("apkDownloadProgress", ev);
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        String urlStr = call.getString("url", "");
        long expectedCode = call.getInt("expectedVersionCode", 0);
        if (urlStr == null || !urlStr.startsWith("https://")) {
            call.reject("URL HTTPS invalida");
            return;
        }
        long installedCode = getInstalledVersionCodeLong();
        if (expectedCode > 0 && installedCode >= expectedCode) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("reason", "already_installed");
            ret.put("installedVersionCode", installedCode);
            call.resolve(ret);
            return;
        }
        if (apkDownloadRunning) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("reason", "already_downloading");
            call.resolve(ret);
            return;
        }

        apkDownloadCancelled = false;
        apkDownloadRunning = true;

        new Thread(() -> {
            File partFile = new File(getContext().getCacheDir(), "azimute-update.apk.part");
            File finalFile = new File(getContext().getCacheDir(), "azimute-update.apk");
            HttpURLConnection conn = null;
            try {
                String curUrl = urlStr;
                int code = 0;
                for (int hop = 0; hop < 6; hop++) {
                    if (apkDownloadCancelled) throw new InterruptedException("cancelled");
                    conn = (HttpURLConnection) new java.net.URL(curUrl).openConnection();
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(25000);
                    conn.setInstanceFollowRedirects(false);
                    conn.setRequestProperty("User-Agent", "AzimuteUpdater/1.0");
                    code = conn.getResponseCode();
                    if (code >= 300 && code < 400) {
                        String loc = conn.getHeaderField("Location");
                        conn.disconnect();
                        if (loc == null || !loc.startsWith("https://")) {
                            throw new IOException("Redirecionamento invalido");
                        }
                        curUrl = loc;
                        continue;
                    }
                    break;
                }
                if (code != 200 || conn == null) {
                    throw new IOException("HTTP " + code);
                }
                long totalBytes = conn.getContentLengthLong();
                if (partFile.exists()) partFile.delete();
                emitApkProgress(0L, totalBytes, 0, "downloading");

                byte[] buf = new byte[16384];
                long downloaded = 0L;
                long lastEmitAt = 0L;
                int lastPct = -1;
                try (InputStream is = conn.getInputStream();
                     java.io.FileOutputStream fos = new java.io.FileOutputStream(partFile)) {
                    int n;
                    while ((n = is.read(buf)) != -1) {
                        if (apkDownloadCancelled) {
                            throw new InterruptedException("cancelled");
                        }
                        fos.write(buf, 0, n);
                        downloaded += n;
                        int pct = totalBytes > 0 ? (int) Math.min(99L, (downloaded * 100L) / totalBytes) : 0;
                        long now = System.currentTimeMillis();
                        if (pct != lastPct || (now - lastEmitAt) >= 180L) {
                            lastPct = pct;
                            lastEmitAt = now;
                            emitApkProgress(downloaded, totalBytes, pct, "downloading");
                        }
                    }
                    fos.flush();
                }

                if (downloaded < 100_000L || (totalBytes > 0 && downloaded < totalBytes)) {
                    throw new IOException("Download incompleto");
                }
                try (java.io.FileInputStream fis = new java.io.FileInputStream(partFile)) {
                    if (fis.read() != 'P' || fis.read() != 'K') {
                        throw new IOException("Arquivo baixado nao e um APK valido");
                    }
                }
                if (finalFile.exists()) finalFile.delete();
                if (!partFile.renameTo(finalFile)) {
                    throw new IOException("Falha ao finalizar arquivo APK");
                }

                emitApkProgress(downloaded, downloaded, 100, "downloaded");
                if (!canInstallUnknownApps()) {
                    emitApkProgress(downloaded, downloaded, 100, "needs_permission");
                    JSObject ret = new JSObject();
                    ret.put("ok", false);
                    ret.put("needsPermission", true);
                    ret.put("bytesDownloaded", downloaded);
                    call.resolve(ret);
                    return;
                }

                boolean launched = launchApkInstaller(finalFile);
                JSObject ret = new JSObject();
                ret.put("ok", launched);
                ret.put("bytesDownloaded", downloaded);
                if (!launched) ret.put("reason", "installer_launch_failed");
                call.resolve(ret);
            } catch (InterruptedException cancelled) {
                try { if (partFile.exists()) partFile.delete(); } catch (Throwable ignored) {}
                emitApkProgress(0L, 0L, 0, "cancelled");
                JSObject ret = new JSObject();
                ret.put("ok", false);
                ret.put("cancelled", true);
                call.resolve(ret);
            } catch (Exception err) {
                try { if (partFile.exists()) partFile.delete(); } catch (Throwable ignored) {}
                emitApkProgress(0L, 0L, 0, "error");
                JSObject ret = new JSObject();
                ret.put("ok", false);
                ret.put("reason", err.getMessage() != null ? err.getMessage() : "download_failed");
                call.resolve(ret);
            } finally {
                apkDownloadRunning = false;
                if (conn != null) {
                    try { conn.disconnect(); } catch (Throwable ignored) {}
                }
            }
        }, "AzApkUpdater").start();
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
