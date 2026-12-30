package br.com.azimute.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.widget.RemoteViews;

public class AzimuteQuickPanelWidgetProvider extends AppWidgetProvider {
    public static final String ACTION_WIDGET_TAP = "br.com.azimute.app.ACTION_WIDGET_PANEL_TAP";
    private static volatile int pendingSlot = 0;
    private static volatile long pendingExpiresAt = 0L;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        updateWidgets(context, appWidgetManager, appWidgetIds);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && ACTION_WIDGET_TAP.equals(intent.getAction())) {
            int slot = intent.getIntExtra("slot", 0);
            if (slot < 1 || slot > 4) return;
            AzimuteShortcutsConfig cfg = AzimuteShortcutsConfig.load(context);
            String act = slot == 1
                ? (cfg.lockBtn1Enabled ? cfg.lockBtn1 : "empty")
                : (slot == 2 ? (cfg.lockBtn2Enabled ? cfg.lockBtn2 : "empty")
                : (slot == 3 ? (cfg.lockBtn3Enabled ? cfg.lockBtn3 : "empty") : (cfg.lockBtn4Enabled ? cfg.lockBtn4 : "empty")));
            if ("none".equals(act) || "empty".equals(act)) return;

            long now = System.currentTimeMillis();
            if (pendingSlot == slot && now <= pendingExpiresAt) {
                pendingSlot = 0;
                pendingExpiresAt = 0L;
                refreshAll(context);
                AzimuteShortcutsConfig.dispatchAction(context, act, "widget_quick_panel");
            } else {
                pendingSlot = slot;
                pendingExpiresAt = now + 2500L;
                refreshAll(context);
                new Handler(Looper.getMainLooper()).postDelayed(() -> {
                    if (pendingSlot == slot && System.currentTimeMillis() >= pendingExpiresAt) {
                        pendingSlot = 0;
                        refreshAll(context);
                    }
                }, 2600L);
            }
        }
    }

    public static void refreshAll(Context context) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(context, AzimuteQuickPanelWidgetProvider.class));
            if (ids != null && ids.length > 0) {
                updateWidgets(context, mgr, ids);
            }
        } catch (Throwable ignored) {}
    }

    public static void updateWidgets(Context context, AppWidgetManager mgr, int[] ids) {
        AzimuteShortcutsConfig cfg = AzimuteShortcutsConfig.load(context);
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
            ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
            : PendingIntent.FLAG_UPDATE_CURRENT;
        if (pendingSlot != 0 && System.currentTimeMillis() > pendingExpiresAt) {
            pendingSlot = 0;
        }
        for (int appWidgetId : ids) {
            RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.az_widget_quick_panel);
            bindSlot(context, rv, R.id.azWdgBtn1, 1, cfg.lockBtn1Enabled ? cfg.lockBtn1 : "empty", piFlags);
            bindSlot(context, rv, R.id.azWdgBtn2, 2, cfg.lockBtn2Enabled ? cfg.lockBtn2 : "empty", piFlags);
            bindSlot(context, rv, R.id.azWdgBtn3, 3, cfg.lockBtn3Enabled ? cfg.lockBtn3 : "empty", piFlags);
            bindSlot(context, rv, R.id.azWdgBtn4, 4, cfg.lockBtn4Enabled ? cfg.lockBtn4 : "empty", piFlags);
            mgr.updateAppWidget(appWidgetId, rv);
        }
    }

    private static void bindSlot(Context ctx, RemoteViews rv, int viewId, int slot, String actionId, int piFlags) {
        if ("empty".equals(actionId)) {
            rv.setViewVisibility(viewId, View.GONE);
            return;
        }
        rv.setViewVisibility(viewId, View.VISIBLE);
        boolean confirming = (pendingSlot == slot && System.currentTimeMillis() <= pendingExpiresAt);
        rv.setTextViewText(viewId, confirming ? "Confirmar?" : AzimuteShortcutsConfig.actionLabel(actionId));
        rv.setTextColor(viewId, confirming ? 0xFF0D0D0D : ("none".equals(actionId) ? 0xFF6B7280 : 0xFFF2F2F2));
        rv.setInt(viewId, "setBackgroundColor", confirming ? 0xFFC5A869 : 0xFF161616);

        Intent i = new Intent(ctx, AzimuteQuickPanelWidgetProvider.class);
        i.setAction(ACTION_WIDGET_TAP);
        i.putExtra("slot", slot);
        PendingIntent pi = PendingIntent.getBroadcast(ctx, 9600 + slot, i, piFlags);
        rv.setOnClickPendingIntent(viewId, pi);
    }
}
