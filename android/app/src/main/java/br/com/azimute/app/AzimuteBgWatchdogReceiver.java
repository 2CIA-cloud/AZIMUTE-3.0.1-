package br.com.azimute.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/**
 * Pulso de seguranca a cada 60s via AlarmManager para manter o AzimuteBgMqttService
 * ativo e validar a conexao TLS MQTT com a tela bloqueada.
 */
public class AzimuteBgWatchdogReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null) return;
        try {
            Intent svc = new Intent(context, AzimuteBgMqttService.class);
            svc.setAction(AzimuteBgMqttService.ACTION_WATCHDOG_PULSE);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(svc);
            } else {
                context.startService(svc);
            }
        } catch (IllegalStateException | SecurityException ignored) {
            // Android 12+/14+ pode bloquear inicio em 2o plano se faltar ACCESS_BACKGROUND_LOCATION
        } catch (Throwable ignored) {}
    }
}
