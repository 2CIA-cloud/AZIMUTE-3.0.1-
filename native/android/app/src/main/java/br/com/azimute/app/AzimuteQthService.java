package br.com.azimute.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Typeface;
import android.os.Build;
import android.os.IBinder;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.RelativeSizeSpan;
import android.text.style.StyleSpan;
import androidx.core.app.NotificationCompat;
import java.util.Locale;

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
        } else {
            street = street.trim();
        }
        String suburbUpper = (suburb != null && !suburb.trim().isEmpty())
            ? suburb.trim().toUpperCase(Locale.ROOT)
            : "PATRULHAMENTO TATICO";

        StringBuilder metaTail = new StringBuilder();
        if (unit != null && !unit.trim().isEmpty()) {
            metaTail.append(unit.trim());
        }
        if (acc != null && !acc.trim().isEmpty()) {
            if (metaTail.length() > 0) metaTail.append(" • ");
            metaTail.append(acc.trim());
        }
        String subText = metaTail.length() > 0 ? (suburbUpper + " • " + metaTail) : ("BAIRRO " + suburbUpper);

        SpannableStringBuilder bigBody = new SpannableStringBuilder();
        String bigSubLine = "BAIRRO: " + suburbUpper + "\n";
        bigBody.append(bigSubLine);
        bigBody.setSpan(new StyleSpan(Typeface.BOLD), 0, bigSubLine.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        bigBody.setSpan(new RelativeSizeSpan(1.45f), 0, bigSubLine.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        bigBody.append(street);
        if (metaTail.length() > 0) {
            bigBody.append("\n").append(metaTail.toString());
        }

        String titleCompact = "BAIRRO " + suburbUpper + " • QTH: " + street;

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
            ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
            : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pendingIntent = PendingIntent.getActivity(this, 0, openIntent, piFlags);

        Notification notif = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(getApplicationInfo().icon)
            .setContentTitle(titleCompact)
            .setContentText(subText)
            .setStyle(new NotificationCompat.BigTextStyle()
                .setBigContentTitle("BAIRRO " + suburbUpper)
                .bigText(bigBody))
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
