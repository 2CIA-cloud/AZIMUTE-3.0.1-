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
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.graphics.Typeface;
import android.location.Address;
import android.location.Geocoder;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.RelativeSizeSpan;
import android.text.style.StyleSpan;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class AzimuteQthService extends Service {
    public static final String CHANNEL_ID = "azimute_qth_live_v3";
    public static final int NOTIF_ID = 30101;
    public static final String ACTION_START = "br.com.azimute.app.ACTION_START_QTH";
    public static final String ACTION_UPDATE = "br.com.azimute.app.ACTION_UPDATE_QTH";
    public static final String ACTION_STOP = "br.com.azimute.app.ACTION_STOP_QTH";

    private static volatile boolean running = false;

    private String lastStreet = "Sincronizando endereço via GPS...";
    private String lastSuburb = "PATRULHAMENTO TATICO";
    private String lastUnit = "";
    private String lastAcc = "";
    private double lastResolvedLat = Double.NaN;
    private double lastResolvedLon = Double.NaN;
    private long lastJsUpdateMs = 0L;

    private LocationManager locationManager;
    private LocationListener nativeLocListener;
    private BroadcastReceiver screenOnReceiver;
    private ExecutorService geoExecutor;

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
            String street = intent.getStringExtra("street");
            String suburb = intent.getStringExtra("suburb");
            String unit = intent.getStringExtra("unit");
            String acc = intent.getStringExtra("acc");
            if (street != null && !street.trim().isEmpty()) {
                lastStreet = street.trim();
                lastJsUpdateMs = System.currentTimeMillis();
            }
            if (suburb != null && !suburb.trim().isEmpty()) {
                lastSuburb = suburb.trim().toUpperCase(Locale.ROOT);
            }
            if (unit != null && !unit.trim().isEmpty()) {
                lastUnit = unit.trim();
            }
            if (acc != null && !acc.trim().isEmpty()) {
                lastAcc = acc.trim();
            }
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

        ensureNativeLocationAndScreenListener();
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        stopNativeLocationAndReceivers();
        running = false;
        super.onDestroy();
    }

    private Notification buildQthNotification() {
        String suburbUpper = (lastSuburb != null && !lastSuburb.trim().isEmpty())
            ? lastSuburb.trim().toUpperCase(Locale.ROOT)
            : "PATRULHAMENTO TATICO";
        String street = (lastStreet != null && !lastStreet.trim().isEmpty())
            ? lastStreet.trim()
            : "Sincronizando endereço via GPS...";

        StringBuilder metaTail = new StringBuilder();
        if (lastUnit != null && !lastUnit.trim().isEmpty()) {
            metaTail.append(lastUnit.trim());
        }
        if (lastAcc != null && !lastAcc.trim().isEmpty()) {
            if (metaTail.length() > 0) metaTail.append(" • ");
            metaTail.append(lastAcc.trim());
        }
        String collapsedLine = "Bairro: " + suburbUpper + (metaTail.length() > 0 ? (" • " + metaTail) : "");

        SpannableStringBuilder bigBody = new SpannableStringBuilder();
        String bigStreetLine = street + "\n";
        bigBody.append(bigStreetLine);
        bigBody.setSpan(new StyleSpan(Typeface.BOLD), 0, bigStreetLine.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        bigBody.setSpan(new RelativeSizeSpan(1.22f), 0, bigStreetLine.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        String bigSubLine = "Bairro: " + suburbUpper;
        int subStart = bigBody.length();
        bigBody.append(bigSubLine);
        bigBody.setSpan(new StyleSpan(Typeface.BOLD), subStart, bigBody.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        if (metaTail.length() > 0) {
            bigBody.append("\n").append(metaTail.toString());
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
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_NAVIGATION)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setShowWhen(true)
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
                        LocationManager.GPS_PROVIDER, 2000L, 5f, nativeLocListener
                    );
                } else if (locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                    locationManager.requestLocationUpdates(
                        LocationManager.NETWORK_PROVIDER, 5000L, 12f, nativeLocListener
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

    private void handleNativeBackgroundLocation(final Location loc, final boolean forceResolve) {
        if (loc == null || !running) return;
        long now = System.currentTimeMillis();
        // If WebView JS updated QTH very recently (< 4s), only keep native accuracy updated.
        if (!forceResolve && (now - lastJsUpdateMs) < 4000L) {
            return;
        }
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
                    if (road != null && !road.trim().isEmpty()) {
                        lastStreet = (num != null && !num.trim().isEmpty())
                            ? (road.trim() + ", " + num.trim())
                            : road.trim();
                    }
                    if (suburb != null && !suburb.trim().isEmpty()) {
                        lastSuburb = suburb.trim().toUpperCase(Locale.ROOT);
                    }
                }
            } catch (Exception ignored) {
            } finally {
                refreshPostedNotification();
            }
        });
    }

    private void stopNativeLocationAndReceivers() {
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