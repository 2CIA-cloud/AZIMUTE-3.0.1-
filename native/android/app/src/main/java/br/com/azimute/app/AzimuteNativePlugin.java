package br.com.azimute.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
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

@CapacitorPlugin(
    name = "AzimuteNative",
    permissions = {
        @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" })
    }
)
public class AzimuteNativePlugin extends Plugin {

    @PluginMethod
    public void startQthService(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notificationsPermCallback");
            return;
        }
        dispatchService(call, AzimuteQthService.ACTION_START);
    }

    @PermissionCallback
    private void notificationsPermCallback(PluginCall call) {
        dispatchService(call, AzimuteQthService.ACTION_START);
    }

    @PluginMethod
    public void updateLockScreenQth(PluginCall call) {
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
        ret.put("androidSdk", Build.VERSION.SDK_INT);
        call.resolve(ret);
    }

    @PluginMethod
    public void startScreenCapture(PluginCall call) {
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
