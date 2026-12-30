package br.com.azimute.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.Toast;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

public class AzimuteFeedWidgetProvider extends AppWidgetProvider {
    public static final String ACTION_COPY_ANOTE = "br.com.azimute.app.ACTION_WIDGET_COPY_ANOTE";

    private static final class FeedEntry {
        long ts;
        String text;
        String pinId;
        String copyText;
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        updateWidgets(context, appWidgetManager, appWidgetIds);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && ACTION_COPY_ANOTE.equals(intent.getAction())) {
            String txt = intent.getStringExtra("copy_text");
            if (txt != null && !txt.trim().isEmpty()) {
                try {
                    ClipboardManager cm = (ClipboardManager) context.getSystemService(Context.CLIPBOARD_SERVICE);
                    if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("AZIMUTE ANOTE", txt.trim()));
                    Toast.makeText(context, "Copiado: " + txt.trim(), Toast.LENGTH_SHORT).show();
                } catch (Throwable ignored) {}
            }
        }
    }

    public static void refreshAll(Context context) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(context, AzimuteFeedWidgetProvider.class));
            if (ids != null && ids.length > 0) {
                updateWidgets(context, mgr, ids);
            }
        } catch (Throwable ignored) {}
    }

    public static void updateWidgets(Context context, AppWidgetManager mgr, int[] ids) {
        List<FeedEntry> entries = collectEntries(context);
        int[] rowIds = new int[]{ R.id.azWdgFeedRow1, R.id.azWdgFeedRow2, R.id.azWdgFeedRow3, R.id.azWdgFeedRow4 };
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
            ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
            : PendingIntent.FLAG_UPDATE_CURRENT;

        for (int appWidgetId : ids) {
            RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.az_widget_feed);
            if (entries.isEmpty()) {
                rv.setViewVisibility(rowIds[0], View.VISIBLE);
                rv.setTextViewText(rowIds[0], "Nenhum item pendente");
                rv.setTextColor(rowIds[0], 0xFFA8A8A8);
                for (int j = 1; j < rowIds.length; j++) {
                    rv.setViewVisibility(rowIds[j], View.GONE);
                }
            } else {
                for (int i = 0; i < rowIds.length; i++) {
                    if (i < entries.size()) {
                        FeedEntry e = entries.get(i);
                        rv.setViewVisibility(rowIds[i], View.VISIBLE);
                        rv.setTextViewText(rowIds[i], e.text);
                        rv.setTextColor(rowIds[i], 0xFFF2F2F2);
                        if (e.pinId != null && !e.pinId.isEmpty()) {
                            Intent ed = new Intent(context, MainActivity.class);
                            ed.setAction("br.com.azimute.app.EDIT_QUICK_PIN");
                            ed.putExtra("az_edit_quick_pin_id", e.pinId);
                            ed.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                            PendingIntent pi = PendingIntent.getActivity(context, 9700 + i, ed, piFlags);
                            rv.setOnClickPendingIntent(rowIds[i], pi);
                        } else if (e.copyText != null && !e.copyText.isEmpty()) {
                            Intent cp = new Intent(context, AzimuteFeedWidgetProvider.class);
                            cp.setAction(ACTION_COPY_ANOTE);
                            cp.putExtra("copy_text", e.copyText);
                            PendingIntent pi = PendingIntent.getBroadcast(context, 9710 + i, cp, piFlags);
                            rv.setOnClickPendingIntent(rowIds[i], pi);
                        }
                    } else {
                        rv.setViewVisibility(rowIds[i], View.GONE);
                    }
                }
            }
            mgr.updateAppWidget(appWidgetId, rv);
        }
    }

    private static List<FeedEntry> collectEntries(Context ctx) {
        List<FeedEntry> out = new ArrayList<>();
        SimpleDateFormat fmt = new SimpleDateFormat("HH:mm", Locale.US);
        try {
            SharedPreferences spPins = ctx.getSharedPreferences(AzimuteBgMqttService.PREFS_QUICK_PINS, Context.MODE_PRIVATE);
            JSONArray pins = new JSONArray(spPins.getString("items", "[]"));
            for (int i = 0; i < pins.length(); i++) {
                JSONObject o = pins.optJSONObject(i);
                if (o == null) continue;
                FeedEntry e = new FeedEntry();
                e.ts = o.optLong("ts", 0L);
                e.pinId = o.optString("id", "");
                String hora = e.ts > 0 ? fmt.format(new Date(e.ts)) : "--:--";
                e.text = "Pin " + hora + " · " + String.format(Locale.US, "%.4f, %.4f", o.optDouble("lat", 0), o.optDouble("lng", 0));
                out.add(e);
            }
        } catch (Throwable ignored) {}

        try {
            SharedPreferences spAnote = ctx.getSharedPreferences(AzimuteBgMqttService.PREFS_ANOTE_NOTES, Context.MODE_PRIVATE);
            JSONArray notes = new JSONArray(spAnote.getString("items", "[]"));
            for (int i = 0; i < notes.length(); i++) {
                JSONObject o = notes.optJSONObject(i);
                if (o == null) continue;
                FeedEntry e = new FeedEntry();
                e.ts = o.optLong("ts", 0L);
                String raw = o.optString("rawText", "").trim();
                String hora = e.ts > 0 ? fmt.format(new Date(e.ts)) : "--:--";
                e.copyText = raw;
                e.text = "ANOTE " + hora + " · " + (raw.isEmpty() ? "Áudio salvo" : raw);
                out.add(e);
            }
        } catch (Throwable ignored) {}

        Collections.sort(out, (a, b) -> Long.compare(b.ts, a.ts));
        return out.size() > 4 ? out.subList(0, 4) : out;
    }
}
