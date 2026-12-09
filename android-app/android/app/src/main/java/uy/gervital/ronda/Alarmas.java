package uy.gervital.ronda;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;

/** Guarda la lista de alarmas y la programa en el sistema (AlarmManager.setAlarmClock). */
public final class Alarmas {
    static final String CANAL = "ronda-alarma";
    static final String PREFS = "ronda-alarmas";
    private Alarmas() {}

    static void crearCanal(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CANAL) != null) return;
        NotificationChannel ch = new NotificationChannel(CANAL, "Alarma de la ronda", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Suena en cada ronda de medicación");
        ch.setSound(null, null); // el sonido lo pone el servicio, en el canal de alarmas
        ch.enableVibration(false);
        ch.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(ch);
    }

    /** Reemplaza todas las alarmas por la lista nueva. */
    static void guardarYProgramar(Context ctx, JSONArray lista, JSONObject consulta) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        cancelarTodas(ctx, p.getInt("cantidad", 0));
        p.edit().putString("lista", lista.toString()).putInt("cantidad", lista.length())
            .putString("consulta", consulta == null ? "" : consulta.toString()).apply();
        programar(ctx, lista);
    }

    /** Vuelve a programar lo guardado (después de reiniciar el celular o actualizar la app). */
    static void reprogramar(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try { programar(ctx, new JSONArray(p.getString("lista", "[]"))); } catch (Exception e) { /* nada guardado */ }
    }

    static boolean puedeExactas(Context ctx) {
        if (Build.VERSION.SDK_INT < 31) return true;
        return ctx.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }

    private static void programar(Context ctx, JSONArray lista) {
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        long ahora = System.currentTimeMillis();
        for (int i = 0; i < lista.length(); i++) {
            JSONObject a = lista.optJSONObject(i);
            if (a == null) continue;
            long cuando = a.optLong("at", 0);
            if (cuando <= ahora) continue;
            PendingIntent pi = disparo(ctx, i, a, PendingIntent.FLAG_UPDATE_CURRENT);
            Intent abrir = new Intent(ctx, MainActivity.class);
            PendingIntent ver = PendingIntent.getActivity(ctx, 0, abrir, PendingIntent.FLAG_IMMUTABLE);
            try {
                if (puedeExactas(ctx)) {
                    am.setAlarmClock(new AlarmManager.AlarmClockInfo(cuando, ver), pi);
                } else if (Build.VERSION.SDK_INT >= 23) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cuando, pi);
                } else {
                    am.set(AlarmManager.RTC_WAKEUP, cuando, pi);
                }
            } catch (SecurityException e) {
                am.set(AlarmManager.RTC_WAKEUP, cuando, pi);
            }
        }
    }

    /* ---------- Alarmas al día con el servidor ----------
       Otro celular puede cambiar un horario o registrar la ronda entera mientras esta app está cerrada.
       Por eso este celular le pregunta al servidor qué rondas siguen con tomas sin registrar:
       cada tanto (RefrescoWorker) y justo antes de sonar (AlarmaReceiver). */

    /** 0 = respondió · 1 = sin conexión o error de red · 2 = no se puede preguntar (sin sesión guardada o servidor sin la función)
     *  · 3 = el servidor dice que la sesión de este celular ya no vale (cambiaron la contraseña, quitaron el acceso o venció). */
    static volatile int ultimoFallo = 0;

    private static JSONObject consulta(Context ctx) {
        try {
            String g = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("consulta", "");
            return g.isEmpty() ? null : new JSONObject(g);
        } catch (Exception e) { return null; }
    }

    /** Hay sesión con el servidor nuevo (se puede usar ronda_alarmas). */
    static boolean conSesion(Context ctx) {
        JSONObject q = consulta(ctx);
        return q != null && !q.optString("token", "").isEmpty() && !q.optString("url", "").isEmpty();
    }

    /** Este celular tiene cambios propios sin subir: su lista vale más que la del servidor, no se reemplaza. */
    static boolean sucio(Context ctx) {
        JSONObject q = consulta(ctx);
        return q != null && q.optBoolean("sucio", false);
    }

    /** Rondas con tomas sin registrar según el servidor. null = no se pudo saber (ver ultimoFallo). */
    static JSONObject servidor(Context ctx, int esperaMs) {
        JSONObject q = consulta(ctx);
        String url = q == null ? "" : q.optString("url", ""), key = q == null ? "" : q.optString("key", ""), token = q == null ? "" : q.optString("token", "");
        if (url.isEmpty() || key.isEmpty() || token.isEmpty()) { ultimoFallo = 2; return null; }
        java.net.HttpURLConnection c = null;
        try {
            c = (java.net.HttpURLConnection) new java.net.URL(url + "/rest/v1/rpc/ronda_alarmas").openConnection();
            c.setConnectTimeout(esperaMs); c.setReadTimeout(esperaMs);
            c.setRequestMethod("POST"); c.setDoOutput(true);
            c.setRequestProperty("apikey", key);
            c.setRequestProperty("Authorization", "Bearer " + key);
            c.setRequestProperty("Content-Type", "application/json");
            JSONObject cuerpo = new JSONObject().put("p_token", token).put("p_dias", 7);
            try (java.io.OutputStream o = c.getOutputStream()) { o.write(cuerpo.toString().getBytes("UTF-8")); }
            int cod = c.getResponseCode();
            if (cod != 200) {
                String err = "";
                try { err = leer(c.getErrorStream()); } catch (Throwable e) { /* sin cuerpo */ }
                ultimoFallo = cod >= 500 ? 1 : err.contains("sesion vencida") ? 3 : 2;
                return null;
            }
            JSONObject r = new JSONObject(leer(c.getInputStream()));
            if (r.optJSONArray("rondas") == null) { ultimoFallo = 2; return null; }
            ultimoFallo = 0;
            return r;
        } catch (Throwable e) {
            ultimoFallo = 1; return null;
        } finally { if (c != null) c.disconnect(); }
    }

    private static String leer(java.io.InputStream in) throws java.io.IOException {
        if (in == null) return "";
        java.io.ByteArrayOutputStream buf = new java.io.ByteArrayOutputStream();
        try (java.io.InputStream i = in) { byte[] b = new byte[8192]; int n; while ((n = i.read(b)) > 0) buf.write(b, 0, n); }
        return buf.toString("UTF-8");
    }

    /** La última alarma que sonó en este celular (la app la consulta para no repetir en pantalla una ronda que ya se atendió acá). */
    static void anotarUltima(Context ctx, String id, String tipo) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString("ultimaId", id == null ? "" : id).putString("ultimaTipo", tipo == null ? "ronda" : tipo).putLong("ultimaTs", System.currentTimeMillis()).apply();
    }

    /** La ronda (fecha "AAAA-MM-DD", hora "HH:MM") en la respuesta del servidor, o null si ya no tiene tomas sin registrar o cambió de hora. */
    static JSONObject buscar(JSONObject r, String fecha, String hora) {
        JSONArray rondas = r.optJSONArray("rondas");
        for (int i = 0; rondas != null && i < rondas.length(); i++) {
            JSONObject x = rondas.optJSONObject(i);
            if (x != null && fecha.equals(x.optString("fecha")) && hora.equals(x.optString("hora"))) return x;
        }
        return null;
    }

    private static String plural(int n, String uno) { return n + " " + uno + (n == 1 ? "" : "s"); }
    static String tituloRonda(JSONObject x) { return "Ronda de las " + x.optString("hora"); }
    // La alarma se ve con el celular bloqueado: lleva cantidades, nunca nombres ni remedios.
    static String textoRonda(JSONObject x) { return plural(x.optInt("personas", 1), "persona") + " · " + plural(x.optInt("tomas", 1), "toma") + " sin registrar"; }
    static String tituloAtraso(JSONObject x) { return "Ronda atrasada · " + x.optString("hora"); }
    static String textoAtraso(JSONObject x) { return textoRonda(x); }

    /** Reemplaza las alarmas de este celular por las que salen de la respuesta del servidor. */
    static boolean aplicar(Context ctx, JSONObject r) {
        try {
            JSONArray rondas = r.optJSONArray("rondas");
            if (rondas == null) return false;
            long ahora = System.currentTimeMillis();
            long margen = (r.optInt("margen", 30) + 1) * 60_000L;
            JSONArray lista = new JSONArray();
            for (int i = 0; i < rondas.length() && lista.length() < 60; i++) {
                JSONObject x = rondas.optJSONObject(i);
                if (x == null) continue;
                long at = x.optLong("at", 0); String id = x.optString("fecha") + " " + x.optString("hora");
                if (at > ahora + 5000) lista.put(new JSONObject().put("id", id).put("kind", "ronda").put("at", at).put("hora", x.optString("hora"))
                    .put("title", tituloRonda(x)).put("body", textoRonda(x)));
                if (at + margen > ahora + 5000) lista.put(new JSONObject().put("id", id + " atraso").put("kind", "atraso").put("at", at + margen).put("hora", x.optString("hora"))
                    .put("title", tituloAtraso(x)).put("body", textoAtraso(x)));
            }
            guardarYProgramar(ctx, lista, consulta(ctx));
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong("actualizado", ahora).apply();
            return true;
        } catch (Exception e) { return false; }
    }

    /** Pone al día las alarmas de este celular (lo llama RefrescoWorker cada tanto, con la app cerrada). */
    static boolean refrescar(Context ctx) {
        if (!conSesion(ctx) || sucio(ctx)) return false;
        JSONObject r = servidor(ctx, 8000);
        return r != null && aplicar(ctx, r);
    }

    /** Camino anterior (servidor sin sesiones): antes del aviso de atraso pregunta si esas tomas ya se registraron desde otro celular.
     *  Devuelve true solo si TODAS figuran registradas (o la persona figura como que no vino).
     *  Ante cualquier duda (sin internet, error, demora) devuelve false y la alarma suena. */
    static boolean yaRegistradas(Context ctx, String idsJson, String ausJson) throws Exception {
        if (idsJson == null) return false;
        JSONArray ids = new JSONArray(idsJson);
        JSONArray aus = ausJson == null ? new JSONArray() : new JSONArray(ausJson);
        if (ids.length() == 0) return false;
        String guardado = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("consulta", "");
        if (guardado.isEmpty()) return false;
        JSONObject q = new JSONObject(guardado);
        String url = q.optString("url", ""), key = q.optString("key", ""), clave = q.optString("clave", "");
        if (url.isEmpty() || key.isEmpty() || clave.isEmpty()) return false;
        java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(url + "/rest/v1/rpc/ronda_bajar").openConnection();
        try {
            c.setConnectTimeout(3000); c.setReadTimeout(3000);
            c.setRequestMethod("POST"); c.setDoOutput(true);
            c.setRequestProperty("apikey", key);
            c.setRequestProperty("Authorization", "Bearer " + key);
            c.setRequestProperty("Content-Type", "application/json");
            JSONObject cuerpo = new JSONObject().put("p_clave", clave).put("p_desde", q.optLong("desde", 0));
            try (java.io.OutputStream o = c.getOutputStream()) { o.write(cuerpo.toString().getBytes("UTF-8")); }
            if (c.getResponseCode() != 200) return false;
            java.io.ByteArrayOutputStream buf = new java.io.ByteArrayOutputStream();
            try (java.io.InputStream in = c.getInputStream()) { byte[] b = new byte[8192]; int n; while ((n = in.read(b)) > 0) buf.write(b, 0, n); }
            JSONArray filas = new JSONArray(buf.toString("UTF-8"));
            java.util.HashSet<String> hechas = new java.util.HashSet<>(), ausentes = new java.util.HashSet<>();
            for (int i = 0; i < filas.length(); i++) {
                JSONObject f = filas.optJSONObject(i);
                if (f == null) continue;
                String tienda = f.optString("tienda", ""), id = f.optString("id", "");
                boolean borrado = f.optBoolean("borrado", false);
                if ("registros".equals(tienda)) {
                    JSONObject d = f.optJSONObject("data");
                    String estado = d == null ? "" : d.optString("estado", "");
                    if (!borrado && ("dada".equals(estado) || "nodada".equals(estado))) hechas.add(id); else hechas.remove(id);
                } else if ("ausencias".equals(tienda)) {
                    if (!borrado) ausentes.add(id); else ausentes.remove(id);
                }
            }
            for (int i = 0; i < ids.length(); i++) {
                if (!hechas.contains(ids.optString(i)) && !ausentes.contains(aus.optString(i, "-"))) return false;
            }
            return true;
        } finally { c.disconnect(); }
    }

    /** Respaldo: si Android no deja arrancar la alarma completa, al menos sale un aviso que suena por el canal de alarmas. */
    static void avisoSimple(Context ctx, String titulo, String texto) {
        try {
            NotificationManager nm = ctx.getSystemService(NotificationManager.class);
            String canal = "ronda-aviso";
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(canal) == null) {
                NotificationChannel ch = new NotificationChannel(canal, "Aviso de la ronda", NotificationManager.IMPORTANCE_HIGH);
                ch.setSound(android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_ALARM),
                    new android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_ALARM).build());
                ch.enableVibration(true);
                ch.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
                nm.createNotificationChannel(ch);
            }
            PendingIntent ver = PendingIntent.getActivity(ctx, 0, new Intent(ctx, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
            android.app.Notification n = new androidx.core.app.NotificationCompat.Builder(ctx, canal)
                .setSmallIcon(R.drawable.ic_stat_ronda)
                .setContentTitle(titulo == null ? "Ronda de medicación" : titulo)
                .setContentText(texto == null ? "" : texto)
                .setPriority(androidx.core.app.NotificationCompat.PRIORITY_MAX)
                .setCategory(androidx.core.app.NotificationCompat.CATEGORY_ALARM)
                .setVisibility(androidx.core.app.NotificationCompat.VISIBILITY_PUBLIC)
                .setContentIntent(ver).setAutoCancel(true).build();
            nm.notify(4243, n);
        } catch (Exception e) { /* sin permiso de notificaciones: no hay más que hacer */ }
    }

    /** Si ya se registró la ronda, la alarma pospuesta no tiene que sonar. */
    static void cancelarPospuesta(Context ctx) {
        Intent it = new Intent(ctx, AlarmaReceiver.class);
        it.setAction("uy.gervital.ronda.ALARMA");
        it.setData(Uri.parse("ronda://alarma/pospuesta"));
        PendingIntent pi = PendingIntent.getBroadcast(ctx, 2000, it, PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
        if (pi != null) { ctx.getSystemService(AlarmManager.class).cancel(pi); pi.cancel(); }
    }

    /** Vuelve a sonar dentro de unos minutos (botón "Posponer 10 minutos"). */
    static void posponer(Context ctx, String titulo, String texto, int minutos, String id, String kind) {
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        long cuando = System.currentTimeMillis() + minutos * 60_000L;
        Intent it = new Intent(ctx, AlarmaReceiver.class);
        it.setAction("uy.gervital.ronda.ALARMA");
        it.setData(Uri.parse("ronda://alarma/pospuesta"));
        it.putExtra("title", titulo);
        it.putExtra("body", texto);
        // Con el id de la ronda, la alarma pospuesta también consulta al servidor antes de volver a sonar:
        // si mientras tanto otra persona registró la ronda desde otro celular, no suena.
        if (id != null) it.putExtra("id", id);
        if (kind != null) it.putExtra("kind", kind);
        PendingIntent pi = PendingIntent.getBroadcast(ctx, 2000, it, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent ver = PendingIntent.getActivity(ctx, 0, new Intent(ctx, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        try {
            if (puedeExactas(ctx)) am.setAlarmClock(new AlarmManager.AlarmClockInfo(cuando, ver), pi);
            else if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cuando, pi);
            else am.set(AlarmManager.RTC_WAKEUP, cuando, pi);
        } catch (SecurityException e) { am.set(AlarmManager.RTC_WAKEUP, cuando, pi); }
    }

    private static void cancelarTodas(Context ctx, int cantidad) {
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        for (int i = 0; i < Math.max(cantidad, 120); i++) {
            PendingIntent pi = disparo(ctx, i, null, PendingIntent.FLAG_NO_CREATE);
            if (pi != null) { am.cancel(pi); pi.cancel(); }
        }
    }

    private static PendingIntent disparo(Context ctx, int i, JSONObject a, int flag) {
        Intent it = new Intent(ctx, AlarmaReceiver.class);
        it.setAction("uy.gervital.ronda.ALARMA");
        it.setData(Uri.parse("ronda://alarma/" + i));
        if (a != null) {
            it.putExtra("title", a.optString("title", "Ronda de medicación"));
            it.putExtra("body", a.optString("body", ""));
            it.putExtra("hora", a.optString("hora", ""));
            it.putExtra("kind", a.optString("kind", "ronda"));
            it.putExtra("id", a.optString("id", ""));
            if (a.has("ids")) it.putExtra("ids", String.valueOf(a.optJSONArray("ids")));
            if (a.has("aus")) it.putExtra("aus", String.valueOf(a.optJSONArray("aus")));
        }
        return PendingIntent.getBroadcast(ctx, 1000 + i, it, flag | PendingIntent.FLAG_IMMUTABLE);
    }
}
