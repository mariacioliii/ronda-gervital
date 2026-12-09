/* Ronda · Gervital — puente con la alarma nativa de Android.
   Programa en el sistema una alarma por cada ronda con tomas pendientes (hoy y los próximos días),
   así suena fuerte y a pantalla completa aunque la app esté cerrada o el celular en silencio. */
"use strict";

const Nativa = {
  get plugin() { try { return window.Capacitor?.Plugins?.RondaAlarma || null; } catch (e) { return null; } },
  get activa() { return !DEMO && !!(window.Capacitor?.isNativePlatform?.() && this.plugin); }, // la demostración no programa alarmas
  ultima: "",

  /* Lista de alarmas de los próximos 7 días */
  calcular() {
    const lista = [];
    if (!S.staff.length) return lista;
    const desfase = (Clock.offsetMin || 0) * 60000;
    const ahora = Date.now();
    const hoy = today();
    for (let i = 0; i < 7; i++) {
      const iso = addDays(hoy, i);
      for (const r of rondasDe(iso)) {
        const pendientes = r.items.filter((t) => abierta(estado(t)));
        if (!pendientes.length) continue;
        const [h, m] = r.hora.split(":").map(Number);
        const d = new Date(iso + "T00:00:00"); d.setHours(h, m, 0, 0);
        const cuando = d.getTime() - desfase;
        const personas = new Set(pendientes.map((t) => t.p.id)).size;
        const nombres = [...new Set(pendientes.map((t) => primerNombre(t.p.nombre)))];
        if (cuando > ahora + 5000) lista.push({
          id: `${iso} ${r.hora}`, kind: "ronda",
          at: cuando,
          hora: r.hora,
          title: `Ronda de las ${r.hora}`,
          body: `${plural(personas, "persona")} · ${plural(pendientes.length, "toma")} sin registrar`, // sin nombres: se ve con el celular bloqueado
        });
        /* Aviso de atraso: si pasado el margen la ronda sigue con tomas sin dar. Lleva la lista de tomas para que,
           antes de sonar, el celular pregunte al servidor si otra persona ya las registró desde otro celular. */
        const atraso = cuando + (S.cfg.margen + 1) * 60000;
        if (atraso > ahora + 5000) lista.push({
          id: `${iso} ${r.hora} atraso`, kind: "atraso",
          at: atraso,
          hora: r.hora,
          title: `Ronda atrasada · ${r.hora}`,
          body: `${plural(personas, "persona")} · ${plural(pendientes.length, "toma")} sin registrar`,
          ids: pendientes.map((t) => t.id), aus: pendientes.map((t) => `${iso}|${t.p.id}`),
        });
        /* «Recordarme en…»: un aviso más a la hora elegida, solo por esas tomas */
        for (const hp of new Set(pendientes.filter((t) => t.r?.estado === "pospuesta" && t.r.posp).map((t) => t.r.posp))) {
          const [h2, m2] = hp.split(":").map(Number);
          const d2 = new Date(iso + "T00:00:00"); d2.setHours(h2, m2, 0, 0);
          const c2 = d2.getTime() - desfase, its = pendientes.filter((t) => t.r?.posp === hp);
          if (c2 > ahora + 5000) lista.push({
            id: `${iso} ${r.hora} rec ${hp}`, kind: c2 > cuando + S.cfg.margen * 60000 ? "atraso" : "ronda",
            at: c2, hora: r.hora, title: `Recordatorio · ronda de las ${r.hora}`,
            body: `${plural(new Set(its.map((t) => t.p.id)).size, "persona")} · ${plural(its.length, "toma")} sin registrar`,
            ids: its.map((t) => t.id), aus: its.map((t) => `${iso}|${t.p.id}`),
          });
        }
      }
    }
    return lista.sort((a, b) => a.at - b.at).slice(0, 60);
  },
  /* Con qué preguntar al servidor desde el celular con la app cerrada (solo lectura): qué rondas siguen con tomas sin registrar.
     «sucio» = este celular tiene cambios sin subir; mientras tanto vale su propia lista y no la del servidor. */
  consulta() {
    if (!Nube.activa) return null;
    if (Nube.token && !Nube.v1) return { url: NUBE.url, key: NUBE.key, token: Nube.token, sucio: Nube.pendientes().size > 0 };
    return { url: NUBE.url, key: NUBE.key, clave: Nube.clave, desde: Nube.seq };
  },

  async programar(forzar) {
    if (!this.activa || typeof listo === "undefined" || !listo) return;
    try { this.revisarPospuesta(); } catch (e) {}
    let lista;
    try { lista = this.calcular(); } catch (e) { return; }
    const check = this.consulta();
    const firma = JSON.stringify([lista, check && [check.token, check.sucio]]);
    if (!forzar && firma === this.ultima) return;
    try { await this.plugin.schedule({ alarms: lista, check }); this.ultima = firma; } catch (e) { console.warn("RondaAlarma", e); }
  },

  parar() { if (this.activa) this.plugin.stop().catch(() => {}); },
  posponer(hora) { if (this.activa) { this.pospuso = Date.now(); this.pospHora = hora; this.plugin.posponer().catch(() => {}); } },
  pospuso: 0, pospHora: null,
  /* Si mientras tanto se registró la ronda, la alarma pospuesta ya no suena */
  revisarPospuesta() {
    if (!this.activa || !this.pospHora || Date.now() - this.pospuso > 15 * 60000) return;
    const r = rondasDe(today()).find((x) => x.hora === this.pospHora);
    if (!r || !r.items.some((t) => abierta(estado(t)))) { this.pospHora = null; this.plugin.cancelarPospuesta().catch(() => {}); }
  },
};

/* Engancha la alarma nativa con la app web */
(function () {
  if (!window.Capacitor?.isNativePlatform?.()) return;
  // Si la alarma del sistema ya está sonando, la app no suma su propio sonido de ronda
  const playWeb = Sound.play.bind(Sound);
  Sound.play = function (kind) {
    const a = Alarm.activa;
    // Si es la alarma pospuesta y el sistema también la pospuso, suena la del sistema
    /* El aviso de atraso del sistema suena al minuto siguiente de vencer el margen: si la app lo muestra en ese momento, no suma su sonido */
    const atrasoAhora = a && kind === "atraso" && Math.abs(nowMin() - (mins(a.hora) + S.cfg.margen + 1)) <= 2;
    const nativaSuena = a && !a.prueba && (a.pospuesta ? Date.now() - Nativa.pospuso < 15 * 60000 : kind === "ronda" || atrasoAhora);
    if (Nativa.activa && nativaSuena) { this.vibrar(kind); return; }
    return playWeb(kind);
  };
  /* Si la alarma del sistema ya sonó en este celular por esta misma ronda y no sigue sonando (alguien tocó Registrar, Posponer
     o Apagar, o se cortó sola a los 10 minutos), la app no vuelve a mostrar su propia alarma al abrirse: sería pedir lo mismo dos veces. */
  const dispararWeb = Alarm.disparar.bind(Alarm);
  Alarm.disparar = function (kind, r, items, pospuesta) {
    if (!Nativa.activa) return dispararWeb(kind, r, items, pospuesta);
    const id = `${today()} ${r.hora}${kind === "atraso" ? " atraso" : ""}`;
    Nativa.plugin.estado().then((e) => {
      const u = e && e.ultima;
      if (!pospuesta && u && u.id === id && Date.now() - u.ts < 30 * 60000 && !e.sonando) return;
      dispararWeb(kind, r, items, pospuesta);
    }, () => dispararWeb(kind, r, items, pospuesta));
  };
  // Cuando alguien apaga la alarma en la app, se apaga también la del sistema
  const stopWeb = Sound.stop.bind(Sound);
  Sound.stop = function () { stopWeb(); Nativa.parar(); };
  // "Posponer 10 minutos" en la app pospone también la alarma del sistema
  const posponerWeb = Alarm.posponer.bind(Alarm);
  Alarm.posponer = function (n) { if (this.activa && !this.activa.prueba) Nativa.posponer(this.activa.hora); return posponerWeb(n); };
  // Recalcular seguido (cada vez que cambia algo, el cálculo da distinto y se reprograma)
  setInterval(() => Nativa.programar(), 15000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") Nativa.programar(true); else setTimeout(() => Nativa.programar(true), 1500); });
  document.addEventListener("click", () => setTimeout(() => Nativa.programar(), 800), true);
  window.addEventListener("load", () => setTimeout(() => Nativa.programar(true), 2500));
  // Pedir permisos la primera vez
  window.addEventListener("load", () => setTimeout(() => { try { Nativa.plugin?.permisos(); } catch (e) {} }, 1500));
})();
