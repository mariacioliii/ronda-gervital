/* Ronda · Gervital — datos compartidos entre celulares y alarma con la app cerrada (Supabase) */
"use strict";

/* window.RONDA_NUBE: la versión «Ronda · Prueba» apunta a otro servidor, con datos ficticios */
const NUBE = window.RONDA_NUBE || {
  url: "https://udpiljwtpedlulzclbln.supabase.co",
  key: "sb_publishable_AKqdUSaPYdnPK5F2catqCg_czVejpDs",
  vapid: "BFwhmcumvJEhip-zc1c_PPkF1jElENDVUbzLzs80kZ4HJH9y4GeFsaxbSkt4BJLAWPA2FpvW-MHaDJWRaMbKWXk",
};
/* Valores que son de cada celular y no se comparten */
const soloLocal = (tienda, id) => tienda === "kv" && (id === "ultimaCopia" || String(id).startsWith("alarmas-"));

const Nube = {
  estado: "off", // off · ok · subiendo · sinred · error
  ultima: +(lsGet("ronda-ultima") || 0) || null,
  _t: null,
  get disponible() { return !DEMO && !window.RONDA_ARTIFACT && "fetch" in window; },
  get token() { return lsGet("ronda-token"); },
  get clave() { return lsGet("ronda-centro"); },
  get activa() { return this.disponible && !!this.clave; },
  get seq() { return +(lsGet("ronda-seq") || 0); },
  cola() { try { return JSON.parse(lsGet("ronda-cola") || "{}"); } catch (e) { return {}; } },
  guardarCola(c) { lsSet("ronda-cola", JSON.stringify(c)); this._pend = null; },

  async rpc(fn, args) {
    if (DEMO) throw new Error("demo"); // la demostración nunca habla con el servidor
    const r = await fetch(`${NUBE.url}/rest/v1/rpc/${fn}`, {
      method: "POST", headers: { apikey: NUBE.key, Authorization: `Bearer ${NUBE.key}`, "Content-Type": "application/json" }, body: JSON.stringify(args),
    });
    if (!r.ok) { const e = new Error((await r.text()).slice(0, 200)); e.status = r.status; throw e; }
    return r.json();
  },

  /* Cada cambio guardado en el celular se anota para subir */
  encolar(tienda, obj, borrado, seqBorrar) {
    if (!this.activa) return;
    const id = borrado ? obj : obj.id;
    if (soloLocal(tienda, id)) return;
    let data = borrado ? null : obj;
    if (tienda === "kv" && id === "cfg" && data) { data = { ...data }; delete data.demoOffset; }
    const c = this.cola(); const k = `${tienda}|${id}`;
    const fila = { tienda, id, data, borrado: !!borrado };
    if (conVersion(tienda)) {
      /* base = la versión del servidor que este celular vio por última vez (null = no sabía que existiera) */
      const visto = borrado ? (SeqBorrados[k] ?? seqBorrar) : (obj._seq ?? SeqBorrados[k]);
      fila.base = c[k] && "base" in c[k] ? c[k].base : visto ?? null;
      if (data) { fila.data = { ...data }; delete fila.data._seq; }
    }
    c[k] = fila; this.guardarCola(c);
    clearTimeout(this._t); this._t = setTimeout(() => this.sincronizar(), 1200);
  },

  /* Sube lo pendiente. Con sesión (token) usa la subida segura: el servidor no deja que un registro pise a otro
     que este celular no había visto; lo devuelve como conflicto para revisar. */
  async subir(docs) {
    const res = { conflictos: [], aceptados: [], rechazados: [] };
    for (let i = 0; i < docs.length; i += 500) {
      const lote = docs.slice(i, i + 500);
      if (this.token && !this.v1) {
        try {
          const r = await this.rpc("ronda_subir2", { p_token: this.token, p_docs: lote });
          for (const k of ["conflictos", "aceptados", "rechazados"]) res[k].push(...(r[k] || []));
          continue;
        } catch (e) {
          if (e.status === 404) this.v1 = true; // el servidor todavía no tiene la subida segura
          else if (String(e.message).includes("sesion vencida")) { e.sesion = true; throw e; }
          else throw e;
        }
      }
      await this.rpc("ronda_subir", { p_clave: this.clave, p_docs: lote.map(({ base, ...d }) => d) });
    }
    return res;
  },
  /* Baja lo que cambió. Con sesión usa la función nueva; si el servidor todavía no la tiene, la anterior. */
  async bajar(desde) {
    if (this.token && !this.v1) {
      try { return await this.rpc("ronda_bajar2", { p_token: this.token, p_desde: desde }); }
      catch (e) {
        if (e.status === 404) this.v1 = true;
        else { if (String(e.message).includes("sesion vencida")) e.sesion = true; throw e; }
      }
    }
    return this.rpc("ronda_bajar", { p_clave: this.clave, p_desde: desde });
  },
  /* Qué está guardado en este celular y todavía no llegó al servidor */
  _pend: null,
  pendientes() { if (!this._pend) this._pend = new Set(Object.keys(this.cola())); return this._pend; },
  sinEnviar(tienda, id) { return this.activa && this.pendientes().has(`${tienda}|${id}`); },
  async sincronizar() {
    if (!this.activa || this._corriendo || !navigator.onLine) { if (this.activa && !navigator.onLine) this.estado = "sinred"; return; }
    this._corriendo = true;
    try {
      const c = this.cola(); const docs = Object.values(c);
      let cambios = 0;
      if (docs.length) {
        const res = await this.subir(docs);
        const ahora = this.cola();
        for (const k of Object.keys(c)) if (JSON.stringify(ahora[k]) === JSON.stringify(c[k])) delete ahora[k];
        /* Lo aceptado queda con su número de versión; si mientras tanto se volvió a tocar, lo pendiente parte de esa versión */
        for (const a of res.aceptados) {
          if (!conVersion(a.tienda)) continue;
          const k = `${a.tienda}|${a.id}`;
          if (ahora[k]) ahora[k].base = a.seq;
          const loc = (a.tienda === "registros" ? S.reg : S.aus).get(a.id);
          if (loc) { loc._seq = a.seq; await DB.put(a.tienda, loc); }
          else SeqBorrados[k] = a.seq;
        }
        /* Conflicto: en el servidor había otro registro. Queda ese, con el nuestro al lado, y se avisa. */
        for (const x of res.conflictos) {
          delete ahora[`${x.tienda}|${x.id}`];
          await DB.put(x.tienda, { ...x.data, _seq: x.seq }); cambios++;
        }
        for (const x of res.rechazados) delete ahora[`${x.tienda}|${x.id}`];
        /* El servidor no aceptó un cambio (no le corresponde a este usuario): se vuelve a bajar todo para mostrar lo que vale */
        if (res.rechazados.length || res.conflictos.some((x) => x.motivo === "permiso")) { lsSet("ronda-seq", "0"); this.avisoPermiso = true; }
        this.guardarCola(ahora);
        const reales = res.conflictos.filter((x) => !x.silencioso).length;
        if (reales) this.avisoConflicto = reales;
      }
      let filas;
      do {
        filas = await this.bajar(this.seq);
        const pend = this.cola();
        for (const f of filas) {
          lsSet("ronda-seq", String(f.seq));
          if (soloLocal(f.tienda, f.id) || pend[`${f.tienda}|${f.id}`]) continue;
          if (f.borrado) { await DB.del(f.tienda, f.id); if (conVersion(f.tienda)) SeqBorrados[`${f.tienda}|${f.id}`] = f.seq; }
          else {
            let d = f.data;
            if (f.tienda === "kv" && f.id === "cfg") d = { ...d, demoOffset: 0 };
            if (conVersion(f.tienda)) d = { ...d, _seq: f.seq };
            await DB.put(f.tienda, d);
          }
          cambios++;
        }
      } while (filas.length >= 5000);
      const antes = this.estado;
      if (cambios || antes !== "ok") {
        const uid = S.user?.id;
        await loadAll();
        S.user = uid ? staffById(uid) || null : null;
        if (uid && !S.user) ui = UI0();
        if (listo && !ui.sheet && !isTyping()) render();
      }
      if (this.avisoPermiso && listo && S.user) { this.avisoPermiso = false; toast("Ese cambio lo hace coordinación. No se guardó.", false, "info"); }
      if (this.avisoConflicto && listo && S.user) { const n = this.avisoConflicto; this.avisoConflicto = 0; toast(enConflicto().some(dobleDada) ? (esAdmin() ? "Posible doble toma: otra persona ya la había registrado como dada. Falta tu revisión." : "Posible doble toma: otra persona ya la había registrado como dada. Avisá a coordinación.") : n === 1 ? "Otra persona ya había registrado una toma. Quedó marcada para revisar." : `Otra persona ya había registrado ${n} tomas. Quedaron marcadas para revisar.`, false, "info"); }
      this.estado = "ok"; this.ultima = Date.now(); lsSet("ronda-ultima", String(this.ultima));
      if (antes !== "ok" && listo && !ui.sheet && !isTyping()) render();
    } catch (e) {
      if (e.sesion) { this.estado = "error"; this._corriendo = false; cerrarPorSesion(); return; }
      const antes = this.estado;
      this.estado = e.status ? "error" : "sinred";
      console.warn("sincronizar", e);
      if (antes !== this.estado && listo && !ui.sheet && !isTyping()) render();
    } finally { this._corriendo = false; }
  },

  /* Primer celular: crea el centro y sube todo lo que tiene */
  async crear() {
    const b = new Uint8Array(24); crypto.getRandomValues(b);
    const clave = btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    await this.rpc("ronda_crear", { p_clave: clave, p_nombre: S.cfg.centro || "Gervital" });
    lsSet("ronda-centro", clave); lsSet("ronda-seq", "0"); this.guardarCola({});
    await this.subirTodo();
    await this.sincronizar();
  },
  async subirTodo() {
    const data = await DB.dump(); const c = {};
    for (const t of DB.STORES) for (const o of data[t]) {
      if (soloLocal(t, o.id)) continue;
      let d = o; if (t === "kv" && o.id === "cfg") { d = { ...o }; delete d.demoOffset; }
      c[`${t}|${o.id}`] = { tienda: t, id: o.id, data: d, borrado: false };
    }
    this.guardarCola(c);
  },
  /* Otro celular: se une con el link o el código del centro */
  async unirse(texto, reemplazar) {
    const clave = leerClave(texto);
    if (!clave) throw new Error("codigo");
    const filas = await this.rpc("ronda_bajar", { p_clave: clave, p_desde: 0 }).catch((e) => { throw new Error(e.status ? "codigo" : "red"); });
    if (reemplazar) await DB.clearAll();
    lsSet("ronda-centro", clave); lsSet("ronda-seq", "0"); this.guardarCola({});
    if (!filas.length) await this.subirTodo();
    S.user = null; ui = UI0();
    await this.sincronizar();
    await loadAll();
  },

  /* ---------- Cuentas: usuario y contraseña ---------- */
  async hayCuentas() { return !!(await this.rpc("ronda_hay_cuentas", {})); },
  async entrar(usuario, pass) {
    let r;
    try {
      try { r = await this.rpc("ronda_entrar2", { p_usuario: usuario, p_pass: pass }); }
      catch (e) { if (e.status !== 404) throw e; r = await this.rpc("ronda_entrar", { p_usuario: usuario, p_pass: pass }); }
    } catch (e) { throw new Error(e.status ? (String(e.message).includes("muchos") ? "muchos" : "error") : "red"); }
    /* Con sesión el servidor ya no entrega la clave del centro, solo su identificador */
    const centro = r && (r.clave || r.centro);
    if (!centro) throw new Error("datos");
    if (r.token) { lsSet("ronda-token", r.token); this.v1 = false; } else lsDel("ronda-token");
    if (centro !== this.clave) {
      await DB.clearAll();
      lsSet("ronda-centro", centro); lsSet("ronda-seq", "0"); this.guardarCola({});
    }
    await loadAll();
    /* Si este celular perdió sus datos guardados (el navegador los borró) pero conserva el contador,
       la bajada no trae nada y la persona no aparece: se baja todo de nuevo desde cero. */
    if (!staffById(r.staff)) lsSet("ronda-seq", "0");
    for (let i = 0; this._corriendo && i < 100; i++) await new Promise((ok) => setTimeout(ok, 100));
    await this.sincronizar();
    await loadAll();
    if (!staffById(r.staff) && this.estado !== "ok") throw new Error(this.estado === "sinred" ? "red" : "error");
    return r.staff;
  },
  /* La primera cuenta: crea el espacio de Gervital en la nube */
  async primerAdmin(usuario, pass, staffId) {
    if (!this.clave) await this.crear(); else await this.sincronizar();
    await this.rpc("ronda_primer_admin", { p_clave: this.clave, p_usuario: usuario, p_pass: pass, p_staff: staffId });
  },
  async cuentaGuardar(staffId, usuario, pass, activo) {
    if (DEMO) return;
    const args = { p_staff: staffId, p_usuario: usuario, p_pass: pass || null, p_activo: activo !== false };
    try {
      if (this.token && !this.v1) {
        try { await this.rpc("ronda_cuenta_guardar2", { p_token: this.token, ...args }); return; }
        catch (e) { if (e.status !== 404) throw e; this.v1 = true; }
      }
      await this.rpc("ronda_cuenta_guardar", { p_clave: this.clave, ...args });
    } catch (e) { const m = String(e.message); throw new Error(m.includes("ocupado") ? "ocupado" : m.includes("corta") ? "corta" : m.includes("comun") ? "comun" : m.includes("permiso") ? "permiso" : m.includes("sesion") ? "sesion" : e.status ? "error" : "red"); }
  },
  async cambiarPass(usuario, actual, nueva) {
    let ok;
    try {
      if (this.token && !this.v1) {
        try { ok = await this.rpc("ronda_cambiar_pass2", { p_token: this.token, p_actual: actual, p_nueva: nueva }); }
        catch (e) { if (e.status !== 404) throw e; this.v1 = true; }
      }
      if (ok === undefined) ok = await this.rpc("ronda_cambiar_pass", { p_usuario: usuario, p_actual: actual, p_nueva: nueva });
    } catch (e) { const m = String(e.message); throw new Error(m.includes("muchos") ? "muchos" : m.includes("comun") ? "comun" : m.includes("corta") ? "corta" : e.status ? "error" : "red"); }
    if (!ok) throw new Error("actual");
  },
  salir() { this.cerrarSesion(); lsDel("ronda-centro"); lsDel("ronda-seq"); lsDel("ronda-cola"); this.estado = "off"; },
  /* Cerrar sesión: el token deja de servir en el servidor */
  cerrarSesion() { const t = this.token; lsDel("ronda-token"); if (t && this.disponible) this.rpc("ronda_salir", { p_token: t }).catch(() => {}); },
  /* Una sesión abierta antes de la actualización no tiene token: si el servidor ya pide sesión, hay que entrar de nuevo */
  async pideSesion() {
    if (!this.activa || this.token || !navigator.onLine) return false;
    try { await this.rpc("ronda_subir2", { p_token: "", p_docs: [] }); return false; }
    catch (e) { return e.status !== 404 && String(e.message).includes("sesion vencida"); }
  },
  link() { return `${location.origin}${location.pathname}#centro=${this.clave}`; },

  /* ---------- Alarma con la app cerrada (Web Push) ---------- */
  get pushPosible() { return this.disponible && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window; },
  async suscripcion() { try { const r = await navigator.serviceWorker.getRegistration(); return r && (await r.pushManager.getSubscription()); } catch (e) { return null; } },
  async activarAvisos() {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") throw new Error(perm === "denied" ? "bloqueado" : "cancelado");
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlBytes(NUBE.vapid) });
    await this.conSesion("ronda_suscribir2", { p_sub: sub.toJSON() }, "ronda_suscribir", { p_sub: sub.toJSON(), p_staff: S.user?.id || null });
    lsSet("ronda-avisos", "1");
  },
  async desactivarAvisos() {
    const sub = await this.suscripcion();
    if (sub) { await this.conSesion("ronda_desuscribir2", { p_endpoint: sub.endpoint }, "ronda_desuscribir", { p_endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe().catch(() => {}); }
    lsDel("ronda-avisos");
  },
  async conSesion(fn2, a2, fn1, a1) {
    if (this.token && !this.v1) {
      try { return await this.rpc(fn2, { p_token: this.token, ...a2 }); }
      catch (e) { if (e.status !== 404) throw e; this.v1 = true; }
    }
    return this.rpc(fn1, { p_clave: this.clave, ...a1 });
  },
  probarAvisos(espera = 12) {
    return fetch(`${NUBE.url}/functions/v1/ronda-avisos`, { method: "POST", keepalive: true, headers: { apikey: NUBE.key, "Content-Type": "application/json" }, body: JSON.stringify({ prueba: true, clave: this.clave, token: this.token, espera }) });
  },
};

function leerClave(texto) {
  const s = String(texto || "").trim();
  const m = s.match(/centro=([A-Za-z0-9_-]{24,})/) || s.match(/^([A-Za-z0-9_-]{24,})$/);
  return m ? m[1] : null;
}
function b64urlBytes(s) { const b = atob(s.replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(b, (c) => c.charCodeAt(0)); }
const LS = DEMO ? "r3demo-" : "r3-";
function lsGet(k) { try { return localStorage.getItem(LS + k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(LS + k, v); } catch (e) {} }
function lsDel(k) { try { localStorage.removeItem(LS + k); } catch (e) {} }
/* Registros y ausencias llevan número de versión del servidor (_seq) para no pisarse entre celulares */
const conVersion = (tienda) => tienda === "registros" || tienda === "ausencias";
const SeqBorrados = {};
function cerrarPorSesion() {
  if (!S.user) return;
  Sound.stop(); S.user = null; lsDel("ronda-sesion"); lsDel("ronda-token"); ui = UI0();
  ui.loginMsg = "Por seguridad, entrá de nuevo con tu usuario."; render();
}
const isTyping = () => { const a = document.activeElement; return !!(a && a.matches("input,textarea,select")); };
const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const instalada = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
