package uy.gervital.ronda;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.content.ContextCompat;

/** Llega la hora de la ronda: arranca el servicio que hace sonar la alarma. */
public class AlarmaReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        // El aviso de atraso primero pregunta al servidor si otro celular ya registró esas tomas (máximo unos segundos).
        // Si no se puede saber, suena igual. La alarma de la ronda no pregunta nada: suena siempre.
        if ("atraso".equals(intent.getStringExtra("kind")) && intent.getStringExtra("ids") != null) {
            final PendingResult pr = goAsync();
            final Context app = ctx.getApplicationContext();
            new Thread(() -> {
                boolean sonar = true;
                try { sonar = !Alarmas.yaRegistradas(app, intent.getStringExtra("ids"), intent.getStringExtra("aus")); } catch (Throwable e) { sonar = true; }
                try { if (sonar) arrancar(app, intent); } finally { pr.finish(); }
            }).start();
            return;
        }
        arrancar(ctx, intent);
    }

    static void arrancar(Context ctx, Intent intent) {
        try {
            Intent s = new Intent(ctx, AlarmaService.class);
            s.setAction(AlarmaService.SONAR);
            if (intent.getExtras() != null) s.putExtras(intent.getExtras());
            ContextCompat.startForegroundService(ctx, s);
        } catch (Exception e) {
            // Android no dejó arrancar el servicio (pasa si no hay permiso de alarmas exactas): queda un aviso que suena
            Alarmas.avisoSimple(ctx, intent.getStringExtra("title"), intent.getStringExtra("body"));
        }
    }
}
