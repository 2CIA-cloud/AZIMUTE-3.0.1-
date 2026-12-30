package br.com.azimute.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import androidx.core.content.ContextCompat;
import org.json.JSONObject;

public final class AzimuteShortcutsConfig {
    public static final String PREFS_NAME = "az_shortcuts_config_v1";
    public static final String KEY_JSON = "json";

    public String lockBtn1 = "quick_pin";
    public String lockBtn2 = "anote";
    public String lockBtn3 = "flashlight";
    public String lockBtn4 = "empty";
    public boolean lockBtn1Enabled = true;
    public boolean lockBtn2Enabled = true;
    public boolean lockBtn3Enabled = true;
    public boolean lockBtn4Enabled = true;
    public String lockProtecao = "dois_toques";

    public String vol1Pulso = "quick_pin";
    public boolean vol1PulsoEnabled = true;
    public String vol2Pulsos = "mapper_toggle";
    public boolean vol2PulsosEnabled = true;
    public String volSegurar = "anote";
    public boolean volSegurarEnabled = true;

    public String balancar3x = "hospital_route";
    public boolean balancar3xEnabled = true;

    public int duploPulsoMs = 350;
    public int segurarMs = 900;
    public int anoteSilencioMs = 2500;
    public String balancarSensibilidade = "media";
    public int antiRepiqueMs = 600;

    public static AzimuteShortcutsConfig load(Context ctx) {
        AzimuteShortcutsConfig cfg = new AzimuteShortcutsConfig();
        try {
            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_JSON, "");
            if (raw != null && !raw.isEmpty()) {
                JSONObject o = new JSONObject(raw);
                cfg.lockBtn1 = optAction(o, "lock_btn_1", cfg.lockBtn1);
                cfg.lockBtn2 = optAction(o, "lock_btn_2", cfg.lockBtn2);
                cfg.lockBtn3 = optAction(o, "lock_btn_3", cfg.lockBtn3);
                cfg.lockBtn4 = optAction(o, "lock_btn_4", cfg.lockBtn4);
                cfg.lockBtn1Enabled = o.optBoolean("lock_btn_1_enabled", true);
                cfg.lockBtn2Enabled = o.optBoolean("lock_btn_2_enabled", true);
                cfg.lockBtn3Enabled = o.optBoolean("lock_btn_3_enabled", true);
                cfg.lockBtn4Enabled = o.optBoolean("lock_btn_4_enabled", true);
                cfg.lockProtecao = "painel_segurar".equals(o.optString("lock_protecao")) ? "painel_segurar" : "dois_toques";
                cfg.vol1Pulso = optAction(o, "vol_1_pulso", cfg.vol1Pulso);
                cfg.vol2Pulsos = optAction(o, "vol_2_pulsos", cfg.vol2Pulsos);
                cfg.volSegurar = optAction(o, "vol_segurar", cfg.volSegurar);
                cfg.vol1PulsoEnabled = o.optBoolean("vol_1_pulso_enabled", true);
                cfg.vol2PulsosEnabled = o.optBoolean("vol_2_pulsos_enabled", true);
                cfg.volSegurarEnabled = o.optBoolean("vol_segurar_enabled", true);
                cfg.balancar3x = optAction(o, "balancar_3x", cfg.balancar3x);
                cfg.balancar3xEnabled = o.optBoolean("balancar_3x_enabled", true);
                int dp = o.optInt("duplo_pulso_ms", 350);
                cfg.duploPulsoMs = (dp >= 250 && dp <= 600) ? dp : 350;
                int sg = o.optInt("segurar_ms", 900);
                cfg.segurarMs = (sg >= 600 && sg <= 2000) ? sg : 900;
                int sil = o.optInt("anote_silencio_ms", 2500);
                cfg.anoteSilencioMs = (sil == 0 || (sil >= 1500 && sil <= 5000)) ? sil : 2500;
                cfg.balancarSensibilidade = o.optString("balancar_sensibilidade", "media");
                int ar = o.optInt("anti_repique_ms", 600);
                cfg.antiRepiqueMs = (ar >= 300 && ar <= 2000) ? ar : 600;
            }
        } catch (Throwable ignored) {}
        return cfg;
    }

    public static void saveJson(Context ctx, String json) {
        try {
            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().putString(KEY_JSON, json != null ? json : "{}").apply();
        } catch (Throwable ignored) {}
    }

    public static String getJson(Context ctx) {
        try {
            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_JSON, "");
            if (raw != null && !raw.isEmpty()) return raw;
        } catch (Throwable ignored) {}
        return "{}";
    }

    private static String optAction(JSONObject o, String key, String def) {
        String v = o.optString(key, def);
        if ("quick_pin".equals(v) || "mapper_toggle".equals(v) || "anote".equals(v)
            || "flashlight".equals(v) || "hospital_route".equals(v) || "none".equals(v) || "empty".equals(v)) {
            return v;
        }
        return def;
    }

    public static String actionLabel(String actionId) {
        if ("quick_pin".equals(actionId)) return "Pin Rápido";
        if ("mapper_toggle".equals(actionId)) return "Mapeador";
        if ("anote".equals(actionId)) return "ANOTE";
        if ("flashlight".equals(actionId)) return "Lanterna";
        if ("hospital_route".equals(actionId)) return "Rota Hosp.";
        if ("empty".equals(actionId)) return "Vazio";
        return "Desativado";
    }

    public static void dispatchAction(Context ctx, String actionId, String source) {
        if (ctx == null || actionId == null || "none".equals(actionId)) return;
        try {
            Intent intent = new Intent(ctx, AzimuteBgMqttService.class);
            intent.setAction(AzimuteBgMqttService.ACTION_TRIGGER_CATALOG_ACTION);
            intent.putExtra("action", actionId);
            intent.putExtra("source", source != null ? source : "shortcut");
            ContextCompat.startForegroundService(ctx, intent);
        } catch (Throwable ignored) {}
    }
}
