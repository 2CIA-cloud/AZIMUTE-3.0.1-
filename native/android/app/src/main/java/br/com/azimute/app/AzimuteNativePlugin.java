package br.com.azimute.app;

import android.app.Activity;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.Locale;

@CapacitorPlugin(
    name = "AzimuteNative",
    permissions = {
        @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" }),
        @Permission(alias = "microphone", strings = { "android.permission.RECORD_AUDIO" }),
        @Permission(alias = "location", strings = { "android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION" })
    }
)
public class AzimuteNativePlugin extends Plugin {

    @PluginMethod
    public void ensureMicrophonePermission(PluginCall call) {
        try {
            if (getPermissionState("microphone") == PermissionState.GRANTED) {
                JSObject ret = new JSObject();
                ret.put("granted", true);
                call.resolve(ret);
                return;
            }
            requestPermissionForAlias("microphone", call, "microphonePermCallback");
        } catch (Exception err) {
            JSObject ret = new JSObject();
            ret.put("granted", false);
            ret.put("error", err.getMessage() != null ? err.getMessage() : "mic_permission_error");
            call.resolve(ret);
        }
    }

    @PermissionCallback
    private void microphonePermCallback(PluginCall call) {
        if (call == null) return;
        boolean ok = getPermissionState("microphone") == PermissionState.GRANTED;
        JSObject ret = new JSObject();
        ret.put("granted", ok);
        call.resolve(ret);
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

    @PluginMethod
    public void setOverlaySessionState(PluginCall call) {
        boolean active = call.getBoolean("active", false);
        String room = call.getString("roomCode", "");
        String secretKey = call.getString("secretKey", room);
        String uid = call.getString("uid", "");
        String qra = call.getString("qra", "OPERADOR");
        String brokerHost = call.getString("brokerHost", "broker.emqx.io");
        int brokerPort = call.getInt("brokerPort", 8883);
        String brokerUser = call.getString("brokerUser", "");
        String brokerPass = call.getString("brokerPass", "");
        String tenantPrefix = call.getString("tenantPrefix", "azimute/v3");
        Double lat = call.hasOption("lat") ? call.getDouble("lat") : null;
        Double lng = call.hasOption("lng") ? call.getDouble("lng") : null;
        double dLat = lat != null ? lat.doubleValue() : Double.NaN;
        double dLng = lng != null ? lng.doubleValue() : Double.NaN;
        if (getActivity() instanceof MainActivity) {
            ((MainActivity) getActivity()).setOverlaySessionState(
                active, room, secretKey, uid, qra, brokerHost, brokerPort, brokerUser, brokerPass, tenantPrefix, dLat, dLng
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
            svc.putExtra("brokerHost", call.getString("brokerHost", "broker.emqx.io"));
            svc.putExtra("brokerPort", call.getInt("brokerPort", 8883));
            svc.putExtra("brokerUser", call.getString("brokerUser", ""));
            svc.putExtra("brokerPass", call.getString("brokerPass", ""));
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
