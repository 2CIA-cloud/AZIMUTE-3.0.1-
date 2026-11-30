package br.com.azimute.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.NotificationCompat;

public class AzimuteQthService extends Service {
    public static final String CHANNEL_ID = "azimute_qth_live";
    public static final int NOTIF_ID = 30101;
    public static final String ACTION_START = "br.com.azimute.app.ACTION_START_QTH";
    public static final String ACTION_UPDATE = "br.com.azimute.app.ACTION_UPDATE_QTH";
    public static final String ACTION_STOP = "br.com.azimute.app.ACTION_STOP_QTH";

    private static volatile boolean running = false;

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

        String street = intent != null ? intent.getStringExtra("street") : null;
        String suburb = intent != null ? intent.getStringExtra("suburb") : null;
        String unit = intent != null ? intent.getStringExtra("unit") : null;
        String acc = intent != null ? intent.getStringExtra("acc") : null;

        if (street == null || street.trim().isEmpty()) {
            street = "Sincronizando endereço via GPS...";
        }
        StringBuilder meta = new StringBuilder();
        if (suburb != null && !suburb.trim().isEmpty()) {
            meta.append(suburb.trim());
        } else {
            meta.append("Patrulhamento tático");
        }
        if (unit != null && !unit.trim().isEmpty()) {
            meta.append(" • ").append(unit.trim());
        }
        if (acc != null && !acc.trim().isEmpty()) {
            meta.append(" (").append(acc.trim()).append(")");
        }
        String subText = meta.toString();

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
            ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
            : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pendingIntent = PendingIntent.getActivity(this, 0, openIntent, piFlags);

        Notification notif = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(getApplicationInfo().icon)
            .setContentTitle("QTH: " + street)
            .setContentText(subText)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(street + "\n" + subText))
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_NAVIGATION)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(pendingIntent)
            .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
        } else {
            startForeground(NOTIF_ID, notif);
        }
        running = true;
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        super.onDestroy();
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager mgr = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (mgr == null) return;
        NotificationChannel ch = new NotificationChannel(
            CHANNEL_ID,
            "AZIMUTE QTH ao Vivo",
            NotificationManager.IMPORTANCE_LOW
        );
        ch.setDescription("Exibe rua, numeral aproximado e unidade operacional na tela bloqueada");
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        ch.setShowBadge(false);
        mgr.createNotificationChannel(ch);
    }
}
