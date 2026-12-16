package uy.gervital.ronda;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.lang.ref.WeakReference;

/** Pantalla completa de la alarma: aparece aunque el celular esté bloqueado. */
public class AlarmaActivity extends Activity {
    private static WeakReference<AlarmaActivity> abierta = new WeakReference<>(null);

    /** true mientras se espera que la persona desbloquee el celular para abrir Ronda: la pantalla no se cierra sola. */
    private volatile boolean esperandoDesbloqueo = false;

    static void cerrarSiAbierta() {
        AlarmaActivity a = abierta.get();
        if (a != null && !a.esperandoDesbloqueo) a.runOnUiThread(a::finish);
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        abierta = new WeakReference<>(this);
        if (Build.VERSION.SDK_INT >= 27) {
            // Se muestra sobre la pantalla de bloqueo. No se pide desbloquear al aparecer: el PIN taparía la alarma.
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        armar();
        // Android 16 ya no llama a onBackPressed: el gesto de «atrás» se frena con este registro (la alarma se apaga con sus botones)
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, () -> { });
        }
        if (!AlarmaService.sonando) finish();
    }

    private int dp(int v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }

    private void armar() {
        // Igual que la alarma de la web: la de ronda en bordó noche y la de atraso en bermellón, para que no se confundan
        boolean atraso = "atraso".equals(AlarmaService.tipoActual);
        int noche = atraso ? Color.parseColor("#B5330A") : Color.parseColor("#46182C");
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);
        col.setBackgroundColor(noche);
        col.setPadding(dp(24), dp(40), dp(24), dp(24));

        TextView k = new TextView(this);
        k.setText("atraso".equals(AlarmaService.tipoActual) ? "RONDA ATRASADA" : "RONDA ACTUAL");
        k.setTextColor(atraso ? Color.WHITE : Color.parseColor("#D9BFCA"));
        k.setTextSize(13);
        k.setLetterSpacing(0.14f);
        k.setGravity(Gravity.START);

        TextView t = new TextView(this);
        t.setText(horaDe(AlarmaService.tituloActual));
        t.setTextColor(Color.WHITE);
        t.setTextSize(88);
        t.setTypeface(Typeface.create("sans-serif-light", Typeface.NORMAL));
        t.setLetterSpacing(-0.04f);
        t.setGravity(Gravity.CENTER);

        TextView c = new TextView(this);
        c.setText(AlarmaService.textoActual);
        c.setTextColor(atraso ? Color.WHITE : Color.parseColor("#EBDCE2"));
        c.setTextSize(20);
        c.setGravity(Gravity.CENTER);
        c.setPadding(0, dp(10), 0, 0);

        Button ver = boton("Registrar Ronda", Color.WHITE, noche, 21);
        ver.setOnClickListener(v -> registrar());
        Button posp = boton("Posponer 10 minutos", Color.TRANSPARENT, Color.WHITE, 19);
        posp.setOnClickListener(v -> { AlarmaService.posponer(this); finish(); });
        TextView apagar = new TextView(this);
        apagar.setText("Apagar");
        apagar.setTextColor(atraso ? Color.WHITE : Color.parseColor("#9EFFFFFF"));
        apagar.setTextSize(14);
        apagar.setGravity(Gravity.CENTER);
        apagar.setPadding(dp(24), dp(12), dp(24), dp(4));
        apagar.setMinHeight(dp(48)); // zona tocable de 48 dp, como en la web
        apagar.setMinWidth(dp(120));
        apagar.setOnClickListener(v -> { AlarmaService.parar(this); finish(); });

        col.addView(k, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        LinearLayout medio = new LinearLayout(this);
        medio.setOrientation(LinearLayout.VERTICAL);
        medio.setGravity(Gravity.CENTER);
        medio.addView(t);
        medio.addView(c);
        col.addView(medio, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(72));
        lp.bottomMargin = dp(10);
        col.addView(ver, lp);
        col.addView(posp, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(60)));
        col.addView(apagar, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        // Android 15 y 16 dibujan la app de borde a borde: se deja lugar para la barra de estado y la de gestos
        col.setOnApplyWindowInsetsListener((v, in) -> {
            v.setPadding(dp(24), dp(40) + in.getSystemWindowInsetTop(), dp(24), dp(24) + in.getSystemWindowInsetBottom());
            return in;
        });
        setContentView(col);
    }

    /** «Registrar Ronda»: apaga la alarma y abre la app. Si el celular está bloqueado, recién acá pide el PIN o el patrón.
     *  «Posponer» y «Apagar» funcionan sin desbloquear, como en cualquier despertador. */
    private void registrar() {
        esperandoDesbloqueo = true;
        AlarmaService.parar(this);
        KeyguardManager km = getSystemService(KeyguardManager.class);
        if (Build.VERSION.SDK_INT >= 26 && km != null && km.isKeyguardLocked()) {
            km.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
                @Override public void onDismissSucceeded() { abrirRonda(); }
                @Override public void onDismissCancelled() { esperandoDesbloqueo = false; finish(); }
                @Override public void onDismissError() { abrirRonda(); }
            });
        } else {
            abrirRonda();
        }
    }

    private void abrirRonda() {
        esperandoDesbloqueo = false;
        try {
            Intent it = new Intent(this, MainActivity.class);
            it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(it);
        } catch (Exception e) { /* si Android no deja abrirla, queda el ícono de Ronda */ }
        finish();
    }

    /** "Ronda de las 16:20" → "16:20" (si no hay hora, deja el título como está) */
    private static String horaDe(String titulo) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("(\\d{1,2}:\\d{2})").matcher(titulo == null ? "" : titulo);
        return m.find() ? m.group(1) : (titulo == null ? "" : titulo);
    }

    private Button boton(String texto, int fondo, int letra, int tam) {
        Button b = new Button(this);
        b.setText(texto);
        b.setAllCaps(false);
        b.setTextSize(tam);
        b.setTextColor(letra);
        b.setStateListAnimator(null);
        GradientDrawable g = new GradientDrawable();
        g.setColor(fondo);
        g.setCornerRadius(dp(16)); // diseño de la alarma del 1/12: esquinas de 16 y borde de 2 en «Posponer»
        if (fondo == Color.TRANSPARENT) g.setStroke(dp(2), Color.parseColor("#73FFFFFF"));
        b.setBackground(g);
        return b;
    }

    @Override
    public void onBackPressed() { /* no se cierra con "atrás": hay que apagarla */ }

    @Override
    protected void onDestroy() {
        if (abierta.get() == this) abierta = new WeakReference<>(null);
        super.onDestroy();
    }
}
