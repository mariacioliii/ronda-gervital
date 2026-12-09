package uy.gervital.ronda;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.content.ContextCompat;

/** Llega la hora de la ronda: arranca el servicio que hace sonar la alarma. */
public class AlarmaReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        final String id = intent.getStringExtra("id");
        final String kind = intent.getStringExtra("kind");
        final Context app = ctx.getApplicationContext();
        // Antes de sonar, este celular le pregunta al servidor si la ronda sigue con tomas sin registrar (máximo unos segundos).
        // Así no suena una ronda que otra persona ya registró entera, ni un horario que se cambió desde otro celular.
        // Si no se puede saber (sin internet, error, demora), suena igual y lo dice.
        if (id != null && id.length() >= 16 && Alarmas.conSesion(app)) {
            final PendingResult pr = goAsync();
            new Thread(() -> {
                boolean sonar = true; Intent it = new Intent(intent);
                try {
                    org.json.JSONObject r = Alarmas.servidor(app, 3000);
                    if (r == null) {
                        if (Alarmas.ultimoFallo == 1) it.putExtra("body", (intent.getStringExtra("body") == null ? "" : intent.getStringExtra("body") + "\n") + "Sin conexión. No se pudo comprobar si ya fue registrada: abrí Ronda antes de dar nada.");
                    } else if (!Alarmas.sucio(app)) {
                        org.json.JSONObject x = Alarmas.buscar(r, id.substring(0, 10), id.substring(11, 16));
                        if (x == null) sonar = false;
                        else if ("atraso".equals(kind)) { it.putExtra("title", Alarmas.tituloAtraso(x)); it.putExtra("body", Alarmas.textoAtraso(x)); }
                        else { it.putExtra("title", Alarmas.tituloRonda(x)); it.putExtra("body", Alarmas.textoRonda(x)); }
                        Alarmas.aplicar(app, r); // de paso deja al día todas las alarmas que siguen
                    }
                } catch (Throwable e) { sonar = true; }
                try { if (sonar) arrancar(app, it); } finally { pr.finish(); }
            }).start();
            return;
        }
        // Servidor anterior (sin sesiones): solo el aviso de atraso pregunta si otro celular ya registró esas tomas.
        if ("atraso".equals(kind) && intent.getStringExtra("ids") != null) {
            final PendingResult pr = goAsync();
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
