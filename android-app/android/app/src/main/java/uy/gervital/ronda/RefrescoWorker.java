package uy.gervital.ronda;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.util.concurrent.TimeUnit;

/** Con la app cerrada, cada tanto pone al día las alarmas de este celular con lo que dice el servidor
 *  (por si otra persona cambió un horario o registró tomas desde otro celular).
 *  Android decide el momento exacto: el mínimo es cada 15 minutos y con ahorro de batería puede demorar más. */
public class RefrescoWorker extends Worker {
    public RefrescoWorker(@NonNull Context ctx, @NonNull WorkerParameters p) { super(ctx, p); }

    @NonNull
    @Override
    public Result doWork() {
        try { Alarmas.refrescar(getApplicationContext()); } catch (Throwable e) { /* se intenta de nuevo en la próxima vuelta */ }
        return Result.success();
    }

    static void asegurar(Context ctx) {
        try {
            Constraints c = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
            PeriodicWorkRequest w = new PeriodicWorkRequest.Builder(RefrescoWorker.class, 15, TimeUnit.MINUTES).setConstraints(c).build();
            WorkManager.getInstance(ctx.getApplicationContext()).enqueueUniquePeriodicWork("ronda-refresco", ExistingPeriodicWorkPolicy.KEEP, w);
        } catch (Throwable e) { /* sin esto las alarmas igual se comprueban antes de sonar */ }
    }
}
