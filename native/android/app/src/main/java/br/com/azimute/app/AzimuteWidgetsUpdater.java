package br.com.azimute.app;

import android.content.Context;

public final class AzimuteWidgetsUpdater {
    public static void updateAll(Context context) {
        if (context == null) return;
        AzimuteQuickPanelWidgetProvider.refreshAll(context);
        AzimuteFeedWidgetProvider.refreshAll(context);
    }
}
