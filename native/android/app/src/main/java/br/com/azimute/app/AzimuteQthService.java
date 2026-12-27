package br.com.azimute.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.graphics.Typeface;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.location.Address;
import android.location.Geocoder;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.RelativeSizeSpan;
import android.text.style.StyleSpan;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class AzimuteQthService extends Service implements SensorEventListener {
    public static final String CHANNEL_ID = "azimute_qth_live_v3";
    public static final int NOTIF_ID = 30101;
    public static final String ACTION_START = "br.com.azimute.app.ACTION_START_QTH";
    public static final String ACTION_UPDATE = "br.com.azimute.app.ACTION_UPDATE_QTH";
    public static final String ACTION_STOP = "br.com.azimute.app.ACTION_STOP_QTH";
    public static final String ACTION_RELOAD_SHAKE = "br.com.azimute.app.ACTION_RELOAD_SHAKE";
    public static final String ACTION_NATIVE_SHAKE_3X = "br.com.azimute.app.NATIVE_SHAKE_3X";
    public static final String KEY_BG_SHAKE_ENABLED = "bg_shake_enabled";
    public static final String KEY_BG_SHAKE_SENSITIVITY = "bg_shake_sensitivity";

    private static volatile boolean running = false;

    private String lastStreet = "Sincronizando endereço via GPS...";
    private String lastSuburb = "PATRULHAMENTO";
    private String lastUnit = "";
    private String lastAcc = "";
    private String lastCity = "";
    private String lastBearingLabel = "";
    private float lastBearingDeg = Float.NaN;
    private double prevMotionLat = Double.NaN;
    private double prevMotionLon = Double.NaN;
    private double lastResolvedLat = Double.NaN;
    private double lastResolvedLon = Double.NaN;
    private long lastJsUpdateMs = 0L;

    private LocationManager locationManager;
    private LocationListener nativeLocListener;
    private BroadcastReceiver screenOnReceiver;
    private ExecutorService geoExecutor;
    private PowerManager.WakeLock qthWakeLock;
    private long stationarySinceMs = 0L;
    private boolean lowPowerGpsActive = false;

    private SensorManager sensorManager;
    private Sensor shakeSensor;
    private boolean shakeSensorRegistered = false;
    private volatile boolean bgShakeEnabled = true;
    private volatile boolean bgShakeFirm = true;
    private final ArrayList<Long> shakePeakTimestamps = new ArrayList<>();
    private float shakeLastMag = -1f;
    private long shakeLastPeakMs = 0L;
    private long shakeLastTriggerMs = 0L;
    private int shakeJitterSamples = 0;

    public static boolean isRunning() {
        return running;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : ACTION_START;
        if (ACTION_STOP.equals(action)) {
            stopNativeLocationAndReceivers();
            running = false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
            stopSelf();
            return START_NOT_STICKY;
        }

        ensureChannel();

        if (intent != null) {
            String street = sanitizeStreetText(intent.getStringExtra("street"));
            String suburb = sanitizeSuburbText(intent.getStringExtra("suburb"));
            String unit = intent.getStringExtra("unit");
            String acc = intent.getStringExtra("acc");
            if (!street.isEmpty()) {
                lastStreet = street;
                lastJsUpdateMs = System.currentTimeMillis();
            }
            if (!suburb.isEmpty()) {
                lastSuburb = suburb;
            }
            if (unit != null && !unit.trim().isEmpty()) {
                lastUnit = unit.trim();
            }
            if (acc != null && !acc.trim().isEmpty()) {
                lastAcc = acc.trim();
            }
        }

        if (ACTION_RELOAD_SHAKE.equals(action) && running) {
            reloadBackgroundShakeConfig();
            return START_STICKY;
        }

        boolean hasFine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
        boolean hasCoarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
        if (!hasFine && !hasCoarse) {
            running = false;
            stopSelf();
            return START_NOT_STICKY;
        }

        Notification notif = buildQthNotification();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
        } else {
            startForeground(NOTIF_ID, notif);
        }
        running = true;

        try {
            if (qthWakeLock == null) {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    qthWakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "azimute:qth_wake");
                    qthWakeLock.setReferenceCounted(false);
                }
            }
            if (qthWakeLock != null && !qthWakeLock.isHeld()) qthWakeLock.acquire(10 * 60 * 1000L);
        } catch (Throwable ignored) {}
        ensureNativeLocationAndScreenListener();
        reloadBackgroundShakeConfig();
        return START_STICKY;
    }

    private void reloadBackgroundShakeConfig() {
        try {
            SharedPreferences sp = getSharedPreferences(MainActivity.NATIVE_PREFS, Context.MODE_PRIVATE);
            bgShakeEnabled = sp.getBoolean(KEY_BG_SHAKE_ENABLED, true);
            String sens = sp.getString(KEY_BG_SHAKE_SENSITIVITY, "firm");
            bgShakeFirm = !"normal".equalsIgnoreCase(sens);
        } catch (Exception ignored) {
            bgShakeEnabled = true;
            bgShakeFirm = true;
        }
        if (bgShakeEnabled) {
            registerShakeSensor();
        } else {
            unregisterShakeSensor();
        }
    }

    private void registerShakeSensor() {
        if (shakeSensorRegistered) return;
        try {
            if (sensorManager == null) {
                sensorManager = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
            }
            if (sensorManager == null) return;
            shakeSensor = sensorManager.getDefaultSensor(Sensor.TYPE_LINEAR_ACCELERATION);
            if (shakeSensor == null) {
                shakeSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            }
            if (shakeSensor != null) {
                sensorManager.registerListener(this, shakeSensor, SensorManager.SENSOR_DELAY_GAME);
                shakeSensorRegistered = true;
            }
        } catch (Exception ignored) {}
    }

    private void unregisterShakeSensor() {
        if (sensorManager != null && shakeSensorRegistered) {
            try {
                sensorManager.unregisterListener(this);
            } catch (Exception ignored) {}
        }
        shakeSensorRegistered = false;
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (!running || !bgShakeEnabled || event == null || event.values == null || event.values.length < 3) return;
        long now = System.currentTimeMillis();
        if (now - shakeLastTriggerMs < 4000L) return;

        float x = event.values[0];
        float y = event.values[1];
        float z = event.values[2];
        float mag = (float) Math.sqrt(x * x + y * y + z * z);
        float prev = shakeLastMag < 0f ? mag : shakeLastMag;
        shakeLastMag = mag;

        boolean usesLinear = event.sensor != null && event.sensor.getType() == Sensor.TYPE_LINEAR_ACCELERATION;
        float deltaFromGravity = usesLinear ? mag : Math.abs(mag - 9.81f);
        float jerkDelta = Math.abs(mag - prev);
        float effectiveImpulse = Math.max(deltaFromGravity, jerkDelta);
        float threshold = bgShakeFirm ? 17.2f : 13.5f;

        if (effectiveImpulse >= 3.2f && effectiveImpulse < threshold) {
            shakeJitterSamples = Math.min(24, shakeJitterSamples + 1);
            return;
        }
        if (effectiveImpulse < 3.2f) {
            shakeJitterSamples = Math.max(0, shakeJitterSamples - 1);
            return;
        }

        float adaptiveThreshold = shakeJitterSamples >= 4
            ? (threshold + (bgShakeFirm ? 5.5f : 3.5f))
            : threshold;
        if (effectiveImpulse < adaptiveThreshold) return;
        if (now - shakeLastPeakMs < 140L) return;

        shakeJitterSamples = 0;
        shakeLastPeakMs = now;
        shakePeakTimestamps.add(now);
        Iterator<Long> it = shakePeakTimestamps.iterator();
        while (it.hasNext()) {
            if (now - it.next() > 1500L) it.remove();
        }

        if (shakePeakTimestamps.size() >= 3) {
            shakePeakTimestamps.clear();
            shakeLastTriggerMs = now;
            onTripleShakeDetectedInBackground();
        }
    }

    @SuppressWarnings("deprecation")
    private void onTripleShakeDetectedInBackground() {
        try {
            Vibrator vib = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null) vib = vm.getDefaultVibrator();
            } else {
                vib = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vib != null && vib.hasVibrator()) {
                long[] pat = new long[] { 0L, 70L, 50L, 120L };
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vib.vibrate(VibrationEffect.createWaveform(pat, -1));
                } else {
                    vib.vibrate(pat, -1);
                }
            }
        } catch (Throwable ignored) {}

        try {
            Intent br = new Intent(ACTION_NATIVE_SHAKE_3X);
            br.setPackage(getPackageName());
            sendBroadcast(br);
        } catch (Exception ignored) {}

        try {
            Intent launch = new Intent(this, MainActivity.class);
            launch.setAction("br.com.azimute.app.ACTION_NATIVE_SHAKE_3X");
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
            launch.putExtra("az_shake_3x", true);
            startActivity(launch);
        } catch (Exception ignored) {}
    }

    @Override
    public void onDestroy() {
        stopNativeLocationAndReceivers();
        running = false;
        super.onDestroy();
    }

    private static String bearingToCardinalLabel(float deg) {
        float norm = ((deg % 360f) + 360f) % 360f;
        if (norm >= 337.5f || norm < 22.5f) return "Norte";
        if (norm < 67.5f) return "Nordeste";
        if (norm < 112.5f) return "Leste";
        if (norm < 157.5f) return "Sudeste";
        if (norm < 202.5f) return "Sul";
        if (norm < 247.5f) return "Sudoeste";
        if (norm < 292.5f) return "Oeste";
        return "Noroeste";
    }

    private void updateBearingFromLocation(Location loc) {
        if (loc == null) return;
        double lat = loc.getLatitude();
        double lon = loc.getLongitude();
        float spd = loc.hasSpeed() ? loc.getSpeed() : 0f;
        float distM = 0f;
        if (!Double.isNaN(prevMotionLat) && !Double.isNaN(prevMotionLon)) {
            float[] res = new float[1];
            Location.distanceBetween(prevMotionLat, prevMotionLon, lat, lon, res);
            distM = res[0];
        }
        boolean movingFast = spd >= 1.39f; // >= 5 km/h
        boolean movedEnough = distM >= 15f;
        if (movingFast || movedEnough) {
            float nextDeg = Float.NaN;
            if (loc.hasBearing() && movingFast) {
                nextDeg = loc.getBearing();
            } else if (!Double.isNaN(prevMotionLat) && !Double.isNaN(prevMotionLon) && distM >= 8f) {
                Location prev = new Location("prev");
                prev.setLatitude(prevMotionLat);
                prev.setLongitude(prevMotionLon);
                nextDeg = prev.bearingTo(loc);
            }
            if (!Float.isNaN(nextDeg)) {
                float normDeg = ((nextDeg % 360f) + 360f) % 360f;
                float diff = Float.isNaN(lastBearingDeg) ? 180f : Math.abs(normDeg - lastBearingDeg);
                if (diff > 180f) diff = 360f - diff;
                if (lastBearingLabel.isEmpty() || diff >= 22f) {
                    lastBearingDeg = normDeg;
                    lastBearingLabel = bearingToCardinalLabel(normDeg);
                }
            }
            prevMotionLat = lat;
            prevMotionLon = lon;
        } else if (Double.isNaN(prevMotionLat)) {
            prevMotionLat = lat;
            prevMotionLon = lon;
        }
    }

    private static String sanitizeStreetText(String raw) {
        if (raw == null) return "";
        String s = raw.trim().replaceFirst("^(?i)QTH\\s*:\\s*", "");
        s = s.replaceFirst("^(?i)BAIRRO\\s*:\\s*[^•\\n-]+(?:[•-]+\\s*)?", "");
        return s.trim();
    }

    private static String sanitizeSuburbText(String raw) {
        if (raw == null) return "";
        String s = raw.trim()
            .replaceFirst("^(?i)BAIRRO\\s*:\\s*", "")
            .replaceFirst("^(?i)BAIRRO\\s+", "");
        int bulletIdx = s.indexOf("•");
        if (bulletIdx >= 0) s = s.substring(0, bulletIdx);
        s = s.trim();
        if (s.isEmpty()) return "";
        String[] parts = s.toLowerCase(new Locale("pt", "BR")).split("\\s+");
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < parts.length; i++) {
            String p = parts[i];
            if (p.isEmpty()) continue;
            if (out.length() > 0) out.append(" ");
            if (i > 0 && ("da".equals(p) || "de".equals(p) || "do".equals(p) || "das".equals(p) || "dos".equals(p) || "e".equals(p))) {
                out.append(p);
            } else {
                out.append(Character.toUpperCase(p.charAt(0))).append(p.substring(1));
            }
        }
        return out.toString();
    }

    private Notification buildQthNotification() {
        String suburbDisplay = sanitizeSuburbText(lastSuburb);
        if (suburbDisplay.isEmpty()) {
            suburbDisplay = "Patrulhamento";
        }
        String rawStreet = sanitizeStreetText(lastStreet);
        if (rawStreet.isEmpty()) {
            rawStreet = "Sincronizando endereço via GPS...";
        } else if (!lastBearingLabel.isEmpty() && !rawStreet.toLowerCase(Locale.ROOT).contains("sentido")) {
            rawStreet = rawStreet + " • sentido " + lastBearingLabel;
        }
        if (!lastCity.isEmpty() && !suburbDisplay.toLowerCase(Locale.ROOT).contains(lastCity.toLowerCase(Locale.ROOT))) {
            suburbDisplay = suburbDisplay + ", " + lastCity;
        }

        // Título principal em negrito com a via/número (sem prefixos QTH: / BAIRRO: nem repetição no corpo)
        SpannableStringBuilder street = new SpannableStringBuilder(rawStreet);
        street.setSpan(new StyleSpan(Typeface.BOLD), 0, rawStreet.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        street.setSpan(new RelativeSizeSpan(1.12f), 0, rawStreet.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);

        StringBuilder metaTail = new StringBuilder();
        if (lastUnit != null && !lastUnit.trim().isEmpty()) {
            metaTail.append(lastUnit.trim());
        }
        if (lastAcc != null && !lastAcc.trim().isEmpty()) {
            String accFormatted = lastAcc.trim();
            if (accFormatted.matches("^\\d+(?:\\.\\d+)?$")) {
                try {
                    accFormatted = "GPS ±" + Math.round(Double.parseDouble(accFormatted)) + "m";
                } catch (NumberFormatException ignored) {}
            }
            if (metaTail.length() > 0) metaTail.append(" • ");
            metaTail.append(accFormatted);
        }
        String metaLine = metaTail.toString();
        String collapsedLine = metaLine.isEmpty() ? suburbDisplay : (suburbDisplay + " • " + metaLine);

        SpannableStringBuilder bigBody = new SpannableStringBuilder();
        bigBody.append(suburbDisplay);
        if (!metaLine.isEmpty()) {
            bigBody.append("\n").append(metaLine);
        }

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
            ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
            : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pendingIntent = PendingIntent.getActivity(this, 0, openIntent, piFlags);

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_azimute)
            .setColor(0xFFC5A869)
            .setContentTitle(street)
            .setContentText(collapsedLine)
            .setStyle(new NotificationCompat.BigTextStyle()
                .setBigContentTitle(street)
                .bigText(bigBody))
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_NAVIGATION)
            .setSortKey("000_azimute_qth")
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setShowWhen(false)
            .setContentIntent(pendingIntent)
            .build();
    }

    private void refreshPostedNotification() {
        try {
            NotificationManager mgr = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (mgr != null && running) {
                mgr.notify(NOTIF_ID, buildQthNotification());
            }
        } catch (Exception ignored) {}
    }

    private void ensureNativeLocationAndScreenListener() {
        if (geoExecutor == null) {
            geoExecutor = Executors.newSingleThreadExecutor();
        }
        if (screenOnReceiver == null) {
            screenOnReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    if (intent != null && Intent.ACTION_SCREEN_ON.equals(intent.getAction())) {
                        refreshFromLastKnownNativeLocation(true);
                    }
                }
            };
            try {
                ContextCompat.registerReceiver(this, screenOnReceiver, new IntentFilter(Intent.ACTION_SCREEN_ON), ContextCompat.RECEIVER_NOT_EXPORTED);
            } catch (Exception ignored) {}
        }

        boolean hasFine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
        boolean hasCoarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
        if (!hasFine && !hasCoarse) return;

        try {
            if (locationManager == null) {
                locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
            }
            if (locationManager != null && nativeLocListener == null) {
                nativeLocListener = new LocationListener() {
                    @Override
                    public void onLocationChanged(Location loc) {
                        handleNativeBackgroundLocation(loc, false);
                    }

                    @Override
                    public void onStatusChanged(String provider, int status, Bundle extras) {}

                    @Override
                    public void onProviderEnabled(String provider) {}

                    @Override
                    public void onProviderDisabled(String provider) {}
                };
                if (locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                    locationManager.requestLocationUpdates(
                        LocationManager.GPS_PROVIDER, 2000L, 2f, nativeLocListener
                    );
                } else if (locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                    locationManager.requestLocationUpdates(
                        LocationManager.NETWORK_PROVIDER, 4000L, 5f, nativeLocListener
                    );
                }
                refreshFromLastKnownNativeLocation(false);
            }
        } catch (SecurityException | IllegalArgumentException ignored) {}
    }

    private void refreshFromLastKnownNativeLocation(boolean forceResolve) {
        try {
            if (locationManager == null) return;
            Location loc = locationManager.getLastKnownLocation(LocationManager.GPS_PROVIDER);
            if (loc == null) {
                loc = locationManager.getLastKnownLocation(LocationManager.NETWORK_PROVIDER);
            }
            if (loc != null) {
                handleNativeBackgroundLocation(loc, forceResolve);
            }
        } catch (SecurityException ignored) {}
    }

    private void applyLocationDutyCycle(boolean lowPower) {
        if (locationManager == null || nativeLocListener == null || lowPower == lowPowerGpsActive) return;
        lowPowerGpsActive = lowPower;
        long interval = lowPower ? 15000L : 2500L;
        float dist = lowPower ? 12f : 2f;
        try {
            locationManager.removeUpdates(nativeLocListener);
            if (locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                locationManager.requestLocationUpdates(LocationManager.GPS_PROVIDER, interval, dist, nativeLocListener);
            } else if (locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                locationManager.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, Math.max(interval, 4000L), Math.max(dist, 5f), nativeLocListener);
            }
        } catch (SecurityException | IllegalArgumentException ignored) {}
    }

    private void handleNativeBackgroundLocation(final Location loc, final boolean forceResolve) {
        if (loc == null || !running) return;
        long now = System.currentTimeMillis();
        float spd = loc.hasSpeed() ? loc.getSpeed() : 0f;
        if (spd < 0.6f) {
            if (stationarySinceMs == 0L) stationarySinceMs = now;
            if ((now - stationarySinceMs) > 120000L) applyLocationDutyCycle(true);
        } else {
            stationarySinceMs = 0L;
            if (lowPowerGpsActive) applyLocationDutyCycle(false);
        }
        // If WebView JS updated QTH very recently (< 4s), only keep native accuracy updated.
        if (!forceResolve && (now - lastJsUpdateMs) < 4000L) {
            return;
        }
        updateBearingFromLocation(loc);
        final double lat = loc.getLatitude();
        final double lon = loc.getLongitude();
        final float acc = loc.hasAccuracy() ? loc.getAccuracy() : 0f;
        if (acc > 0f) {
            lastAcc = "GPS ±" + Math.round(acc) + "m";
        }
        if (!forceResolve && !Double.isNaN(lastResolvedLat) && !Double.isNaN(lastResolvedLon)) {
            float[] res = new float[1];
            Location.distanceBetween(lastResolvedLat, lastResolvedLon, lat, lon, res);
            if (res[0] < 10f) {
                return;
            }
        }
        lastResolvedLat = lat;
        lastResolvedLon = lon;
        if (geoExecutor == null) return;
        geoExecutor.execute(() -> {
            try {
                if (!Geocoder.isPresent()) {
                    refreshPostedNotification();
                    return;
                }
                Geocoder geocoder = new Geocoder(getApplicationContext(), new Locale("pt", "BR"));
                List<Address> list = geocoder.getFromLocation(lat, lon, 1);
                if (list != null && !list.isEmpty()) {
                    Address a = list.get(0);
                    String road = a.getThoroughfare();
                    String num = a.getSubThoroughfare();
                    String suburb = a.getSubLocality();
                    if (suburb == null || suburb.trim().isEmpty()) {
                        suburb = a.getLocality();
                    }
                    String resolvedRoadOnly = "";
                    String resolvedNum = "";
                    if (road != null && !road.trim().isEmpty()) {
                        resolvedRoadOnly = sanitizeStreetText(road.trim());
                        resolvedNum = (num != null) ? num.trim() : "";
                        lastStreet = sanitizeStreetText(
                            !resolvedNum.isEmpty()
                                ? (road.trim() + ", " + resolvedNum)
                                : road.trim()
                        );
                    }
                    String cleanSub = sanitizeSuburbText(suburb);
                    if (!cleanSub.isEmpty()) {
                        lastSuburb = cleanSub;
                    }
                    String cleanCity = a.getLocality() != null ? a.getLocality().trim() : (a.getSubAdminArea() != null ? a.getSubAdminArea().trim() : "");
                    if (!cleanCity.isEmpty()) {
                        lastCity = cleanCity;
                    }
                    if (!resolvedRoadOnly.isEmpty()) {
                        try {
                            Intent qthBr = new Intent("br.com.azimute.app.NATIVE_QTH_RESOLVED");
                            qthBr.setPackage(getPackageName());
                            qthBr.putExtra("road", resolvedRoadOnly);
                            qthBr.putExtra("number", resolvedNum);
                            qthBr.putExtra("suburb", cleanSub);
                            qthBr.putExtra("city", cleanCity);
                            qthBr.putExtra("lat", lat);
                            qthBr.putExtra("lon", lon);
                            sendBroadcast(qthBr);
                        } catch (Exception ignored) {}
                    }
                }
            } catch (Exception ignored) {
            } finally {
                refreshPostedNotification();
            }
        });
    }

    private void stopNativeLocationAndReceivers() {
        unregisterShakeSensor();
        try {
            if (qthWakeLock != null && qthWakeLock.isHeld()) qthWakeLock.release();
        } catch (Throwable ignored) {}
        try {
            if (locationManager != null && nativeLocListener != null) {
                locationManager.removeUpdates(nativeLocListener);
            }
        } catch (Exception ignored) {}
        nativeLocListener = null;
        if (screenOnReceiver != null) {
            try { unregisterReceiver(screenOnReceiver); } catch (Exception ignored) {}
            screenOnReceiver = null;
        }
        if (geoExecutor != null) {
            try { geoExecutor.shutdownNow(); } catch (Exception ignored) {}
            geoExecutor = null;
        }
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager mgr = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (mgr == null) return;
        try {
            mgr.deleteNotificationChannel("azimute_qth_live_v2");
        } catch (Exception ignored) {}
        NotificationChannel ch = new NotificationChannel(
            CHANNEL_ID,
            "AZIMUTE QTH Tela Bloqueada",
            NotificationManager.IMPORTANCE_HIGH
        );
        ch.setDescription("Exibe rua em destaque e bairro visiveis expandidos na tela bloqueada");
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        ch.setSound(null, null);
        ch.enableVibration(false);
        ch.setShowBadge(false);
        try {
            ch.setBypassDnd(true);
        } catch (Exception ignored) {}
        mgr.createNotificationChannel(ch);
    }
}