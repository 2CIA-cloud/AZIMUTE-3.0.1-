package br.com.azimute.app;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.view.WindowManager;
import androidx.core.app.NotificationCompat;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;

public class AzimuteScreenCaptureService extends Service {
    public static final String CHANNEL_ID = "azimute_screen_live";
    public static final int NOTIF_ID = 30102;
    public static final String ACTION_START = "br.com.azimute.app.ACTION_START_SCREEN_CAP";
    public static final String ACTION_STOP = "br.com.azimute.app.ACTION_STOP_SCREEN_CAP";

    public interface FrameListener {
        void onFrame(String dataUrl, int width, int height, long seq);
        void onStopped();
    }

    private static volatile FrameListener frameListener = null;
    private static volatile boolean running = false;

    private MediaProjection mediaProjection;
    private MediaProjection.Callback projectionCallback;
    private VirtualDisplay virtualDisplay;
    private ImageReader imageReader;
    private HandlerThread captureThread;
    private Handler captureHandler;
    private int capWidth = 480;
    private int capHeight = 854;
    private int jpegQuality = 55;
    private long minIntervalMs = 110L;
    private long lastFrameMs = 0L;
    private long seqCounter = 0L;

    public static void setFrameListener(FrameListener listener) {
        frameListener = listener;
    }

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
            frameListener = null;
            teardownCapture(false, true);
            stopSelf();
            return START_NOT_STICKY;
        }

        ensureChannel();
        Notification notif = buildNotification();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        } else {
            startForeground(NOTIF_ID, notif);
        }

        int resultCode = intent != null ? intent.getIntExtra("resultCode", Activity.RESULT_CANCELED) : Activity.RESULT_CANCELED;
        Intent dataIntent = intent != null ? intent.getParcelableExtra("data") : null;
        int reqMaxW = intent != null ? intent.getIntExtra("maxWidth", 480) : 480;
        int reqFps = intent != null ? intent.getIntExtra("fps", 9) : 9;
        jpegQuality = intent != null ? Math.max(30, Math.min(85, intent.getIntExtra("quality", 55))) : 55;
        minIntervalMs = Math.max(65L, 1000L / Math.max(2, Math.min(15, reqFps)));

        if (resultCode != Activity.RESULT_OK || dataIntent == null) {
            teardownCapture(false, true);
            stopSelf();
            return START_NOT_STICKY;
        }

        teardownCapture(false, false);
        startProjection(resultCode, dataIntent, Math.max(320, Math.min(720, reqMaxW)));
        return START_NOT_STICKY;
    }

    private void startProjection(int resultCode, Intent dataIntent, int maxW) {
        MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        if (mpm == null) return;
        mediaProjection = mpm.getMediaProjection(resultCode, dataIntent);
        if (mediaProjection == null) return;

        int srcW = 1080;
        int srcH = 1920;
        int densityDpi = 320;
        WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
        if (wm != null) {
            DisplayMetrics dm = new DisplayMetrics();
            getResources().getDisplayMetrics();
            densityDpi = getResources().getDisplayMetrics().densityDpi;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Rect bounds = wm.getCurrentWindowMetrics().getBounds();
                srcW = Math.max(320, bounds.width());
                srcH = Math.max(320, bounds.height());
            } else {
                wm.getDefaultDisplay().getRealMetrics(dm);
                srcW = Math.max(320, dm.widthPixels);
                srcH = Math.max(320, dm.heightPixels);
                densityDpi = dm.densityDpi;
            }
        }

        float scale = srcW > maxW ? ((float) maxW / (float) srcW) : 1.0f;
        capWidth = Math.max(240, (Math.round(srcW * scale) / 2) * 2);
        capHeight = Math.max(240, (Math.round(srcH * scale) / 2) * 2);

        captureThread = new HandlerThread("AzimuteScreenCap");
        captureThread.start();
        captureHandler = new Handler(captureThread.getLooper());

        projectionCallback = new MediaProjection.Callback() {
            @Override
            public void onStop() {
                teardownCapture(true, true);
                stopSelf();
            }
        };
        mediaProjection.registerCallback(projectionCallback, captureHandler);

        imageReader = ImageReader.newInstance(capWidth, capHeight, PixelFormat.RGBA_8888, 2);
        imageReader.setOnImageAvailableListener(reader -> {
            Image image = null;
            try {
                image = reader.acquireLatestImage();
                if (image == null) return;
                long now = System.currentTimeMillis();
                if (now - lastFrameMs < minIntervalMs) return;
                lastFrameMs = now;

                Image.Plane[] planes = image.getPlanes();
                if (planes == null || planes.length == 0) return;
                ByteBuffer buffer = planes[0].getBuffer();
                int pixelStride = planes[0].getPixelStride();
                int rowStride = planes[0].getRowStride();
                int rowPadding = rowStride - pixelStride * capWidth;
                int bmpWidth = capWidth + (pixelStride > 0 ? rowPadding / pixelStride : 0);

                Bitmap rawBmp = Bitmap.createBitmap(bmpWidth, capHeight, Bitmap.Config.ARGB_8888);
                rawBmp.copyPixelsFromBuffer(buffer);
                Bitmap finalBmp = (bmpWidth != capWidth)
                    ? Bitmap.createBitmap(rawBmp, 0, 0, capWidth, capHeight)
                    : rawBmp;
                if (finalBmp != rawBmp) rawBmp.recycle();

                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                finalBmp.compress(Bitmap.CompressFormat.JPEG, jpegQuality, baos);
                finalBmp.recycle();

                String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                FrameListener l = frameListener;
                if (l != null) {
                    seqCounter++;
                    l.onFrame("data:image/jpeg;base64," + b64, capWidth, capHeight, seqCounter);
                }
            } catch (Exception ignored) {
            } finally {
                if (image != null) {
                    try { image.close(); } catch (Exception ignored) {}
                }
            }
        }, captureHandler);

        virtualDisplay = mediaProjection.createVirtualDisplay(
            "AzimuteScreenLive",
            capWidth,
            capHeight,
            densityDpi,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            imageReader.getSurface(),
            null,
            captureHandler
        );
        running = true;
    }

    private void teardownCapture(boolean notifyStop, boolean stopFgs) {
        running = false;
        if (virtualDisplay != null) {
            try { virtualDisplay.release(); } catch (Exception ignored) {}
            virtualDisplay = null;
        }
        if (imageReader != null) {
            try { imageReader.setOnImageAvailableListener(null, null); imageReader.close(); } catch (Exception ignored) {}
            imageReader = null;
        }
        if (mediaProjection != null) {
            if (projectionCallback != null) {
                try { mediaProjection.unregisterCallback(projectionCallback); } catch (Exception ignored) {}
                projectionCallback = null;
            }
            try { mediaProjection.stop(); } catch (Exception ignored) {}
            mediaProjection = null;
        }
        if (captureThread != null) {
            try { captureThread.quitSafely(); } catch (Exception ignored) {}
            captureThread = null;
            captureHandler = null;
        }
        if (stopFgs) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
        }
        FrameListener l = frameListener;
        if (notifyStop && l != null) {
            try { l.onStopped(); } catch (Exception ignored) {}
        }
        if (stopFgs) frameListener = null;
    }

    @Override
    public void onDestroy() {
        teardownCapture(false, true);
        super.onDestroy();
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
            ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
            : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pendingIntent = PendingIntent.getActivity(this, 1, openIntent, piFlags);

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(getApplicationInfo().icon)
            .setContentTitle("AZIMUTE • Transmissão de Tela Ativa")
            .setContentText("Compartilhamento tático de tela em segundo plano")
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
            "AZIMUTE Transmissão de Tela",
            NotificationManager.IMPORTANCE_LOW
        );
        ch.setDescription("Captura de tela tática (DJI Pilot 2 / Monitor)");
        ch.setShowBadge(false);
        mgr.createNotificationChannel(ch);
    }
}
