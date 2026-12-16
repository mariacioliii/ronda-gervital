/* Ronda · Gervital — estado y reglas */
"use strict";

const CFG0 = {
  id: "cfg",
  centro: "Gervital",
  /* Los tres tiempos son parámetros de registro y de aviso de la app, no indicaciones médicas. Los define coordinación. */
  antes: 15,         // minutos antes de la hora desde los que se puede REGISTRAR (la app no lo indica)
  margen: 30,        // minutos: después de esto la toma figura como atrasada
  limite: 120,       // minutos: después de esto queda "sin registrar"
  sonido: true,
  vibrar: true,
  demoOffset: 0,
  inicio: null,      // fecha desde la que se cuentan tomas sin registrar
};

const S = {
  cfg: { ...CFG0 },
  staff: [],
  personas: [],
  meds: [],
  reg: new Map(),    // id de toma -> registro
  aus: new Map(),    // fecha|pid -> ausencia
  kv: new Map(),     // otros valores (responsable del día, alarmas disparadas)
  user: null,
};

const MOTIVOS = ["Se negó a tomarla", "Estaba durmiendo o descansando", "No había medicación", "Indicación médica", "Vomitó o se sintió mal", "Otro motivo"];
const ROLES = ["Enfermería", "Cuidado", "Psicomotricidad", "Coordinación", "Dirección", "Otro"];

/* ---------- Persistencia ---------- */
let saveErr = false;
function persist(store, obj) {
  Nube.encolar(store, obj);
  DB.put(store, obj).catch(() => { if (!saveErr) { saveErr = true; toast("No se pudo guardar en este dispositivo. Revisá el espacio disponible.", null, "bad"); } });
}
function unpersist(store, id, seq) { Nube.encolar(store, id, true, seq); DB.del(store, id).catch(() => {}); }

/* Lo que llega del servidor se dibuja en pantalla: un identificador o una hora con caracteres raros no entra.
   Los identificadores los genera la app (letras, números, guiones, puntos, dos puntos y barra) y las horas son siempre HH:MM. */
const idSano = (o) => !!o && /^[\w.:|-]{1,160}$/.test(String(o.id));
const horaSana = (h) => typeof h === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(h);
function medSano(m) {
  const horas = (Array.isArray(m.horas) ? m.horas : []).filter(horaSana);
  const horarios = Array.isArray(m.horarios) ? m.horarios.filter((h) => h && /^\d{4}-\d{2}-\d{2}$/.test(h.desde)).map((h) => ({ ...h, horas: (Array.isArray(h.horas) ? h.horas : []).filter(horaSana) })) : m.horarios;
  return { ...m, horas, ...(horarios ? { horarios } : {}) };
}
async function loadAll() {
  let [kv, staff, personas, meds, registros, ausencias] = await Promise.all(DB.STORES.map((s) => DB.all(s)));
  staff = staff.filter((o) => idSano(o) && typeof o.nombre === "string");
  personas = personas.filter((o) => idSano(o) && typeof o.nombre === "string");
  meds = meds.filter((o) => idSano(o) && typeof o.nombre === "string").map(medSano);
  registros = registros.filter((o) => idSano(o) && horaSana(o.hora) && /^\d{4}-\d{2}-\d{2}$/.test(o.fecha || ""));
  ausencias = ausencias.filter(idSano);
  S.kv = new Map(kv.map((o) => [o.id, o]));
  S.cfg = { ...CFG0, ...(S.kv.get("cfg") || {}) };
  S.staff = staff.sort((a, b) => a.nombre.localeCompare(b.nombre));
  S.personas = personas.sort((a, b) => a.nombre.localeCompare(b.nombre));
  S.meds = meds;
  S.reg = new Map(registros.map((r) => [r.id, r]));
  S.aus = new Map(ausencias.map((a) => [a.id, a]));
  Clock.offsetMin = DEMO ? diaDemo() + (S.cfg.demoOffset || 0) : 0; // fuera de la demostración, siempre la hora real
}

function saveCfg(patch) { Object.assign(S.cfg, patch); persist("kv", S.cfg); }
function kvGet(id) { return S.kv.get(id)?.v; }
function kvSet(id, v) { const o = { id, v }; S.kv.set(id, o); persist("kv", o); }

function upsert(list, store, obj) {
  const i = S[list].findIndex((x) => x.id === obj.id);
  if (i >= 0) S[list][i] = obj; else S[list].push(obj);
  if (list !== "meds") S[list].sort((a, b) => a.nombre.localeCompare(b.nombre));
  persist(store, obj);
}
const savePersona = (p) => upsert("personas", "personas", p);
const saveMed = (m) => upsert("meds", "meds", m);
const saveStaff = (u) => upsert("staff", "staff", u);
function removeMed(id) { S.meds = S.meds.filter((m) => m.id !== id); unpersist("meds", id); }

/* Registros con historial de cambios y "deshacer" */
let undoStack = null;
function setReg(id, data, opts = {}) {
  const prev = S.reg.get(id) || null;
  if (!opts.noUndo) undoStack = undoStack && opts.join ? undoStack : [];
  if (!opts.noUndo) undoStack.push(["reg", id, prev && clone(prev)]);
  let r;
  if (prev && opts.edit) {
    r = { ...prev, ...data, ediciones: [...(prev.ediciones || []), { por: S.user?.id, ts: Date.now(), antes: huella(prev) }] };
  } else {
    r = { ...(prev || {}), ...data, id, por: data.por || S.user?.id, ts: Date.now() };
  }
  S.reg.set(id, r); persist("registros", r);
  return r;
}
/* Un registro cerrado (la tomó / no la tomó) no se pisa ni se borra: se corrige o se anula, y queda la huella */
const esFinal = (r) => !!r && (r.estado === "dada" || r.estado === "nodada");
/* Un registro quitado deja la toma sin registro. No dice qué pasó con la medicación: por eso nunca se muestra como «no la tomó».
   El aviso sigue a la vista hasta que la toma vuelva a quedar registrada, también si mientras tanto alguien pone un recordatorio. */
const fueQuitado = (r) => !!r && !!r.quitado && !esFinal(r);
const huella = (r) => ({ estado: r.estado, horaReal: r.horaReal, motivo: r.motivo, nota: r.nota, por: r.por });
/* Quién puede quitar un registro cerrado: quien lo anotó, el mismo día, o coordinación (el servidor exige lo mismo) */
const puedeQuitar = (t) => esFinal(t.r) && (esAdmin() || (t.r.por === S.user?.id && t.fecha === today()));
const MOTIVOS_QUITAR = ["Lo anoté en la persona equivocada", "Lo anoté en el remedio equivocado", "Lo anoté antes de dársela", "Otro motivo"];
function anularReg(id, motivo = "") {
  const prev = S.reg.get(id); if (!prev) return null;
  undoStack = [];
  const q = { por: S.user?.id, ts: Date.now(), motivo, antes: huella(prev) };
  const r = { ...prev, estado: "anulada", posp: null, quitado: q, ediciones: [...(prev.ediciones || []), { por: q.por, ts: q.ts, accion: "anulada", motivo, antes: q.antes }] };
  S.reg.set(id, r); persist("registros", r);
  return r;
}
/* Dos celulares registraron la misma toma sin verse: el servidor guardó el primero y dejó el otro al lado (r.conflicto).
   Una persona del equipo elige cuál vale. Lo que se descarta queda escrito en la huella del registro. */
function resolverConflicto(id, i) {
  const prev = S.reg.get(id); if (!prev || !prev.conflicto?.length) return null;
  undoStack = [["reg", id, clone(prev)]];
  const { conflicto, ...base } = prev;
  const ed = { por: S.user?.id, ts: Date.now(), accion: "conflicto", antes: huella(prev), descartado: i < 0 ? conflicto : [huella(prev), ...conflicto.filter((_, k) => k !== i)] };
  let r = { ...base, ediciones: [...(prev.ediciones || []), ed] };
  if (i >= 0) {
    const c = conflicto[i];
    r = { ...r, estado: c.borrado ? "anulada" : c.estado, horaReal: c.horaReal ?? r.horaReal, motivo: c.motivo || "", nota: c.nota || "", por: c.por || r.por, ts: c.tsCel || c.ts || r.ts };
  }
  S.reg.set(id, r); persist("registros", r);
  return r;
}
const enConflicto = () => [...S.reg.values()].filter((r) => r.conflicto?.length);
/* Posible doble toma: los dos registros dicen «la tomó». Puede ser la misma toma anotada dos veces o dos tomas de verdad.
   Ronda no lo sabe, así que no deja cerrarlo eligiendo un registro: queda abierto hasta que coordinación diga qué pasó. */
const dobleDada = (r) => !!r && r.estado === "dada" && (r.conflicto || []).some((c) => !c.borrado && c.estado === "dada");
function revisarDoble(id, resultado, i, nota) {
  const prev = S.reg.get(id); if (!prev || !dobleDada(prev) || !esAdmin()) return null;
  const { conflicto, ...base } = prev;
  const revision = { resultado, por: S.user?.id, ts: Date.now(), nota: (nota || "").trim() };
  const ed = { por: S.user?.id, ts: Date.now(), accion: "revision", resultado, nota: revision.nota, antes: huella(prev), descartado: resultado === "dos" ? [] : i < 0 ? conflicto : [huella(prev), ...conflicto.filter((_, k) => k !== i)] };
  let r = { ...base, revision, ediciones: [...(prev.ediciones || []), ed] };
  if (resultado === "dos") r.doble = conflicto.filter((c) => !c.borrado && c.estado === "dada").map((c) => ({ por: c.por, estado: "dada", horaReal: c.horaReal || "", ts: c.tsCel || c.ts || null }));
  else if (i >= 0) { const c = conflicto[i]; r = { ...r, horaReal: c.horaReal ?? r.horaReal, nota: c.nota || "", por: c.por || r.por, ts: c.tsCel || c.ts || r.ts }; }
  S.reg.set(id, r); persist("registros", r);
  return r;
}

function setAusencia(fecha, pid, on, motivo = "") {
  const id = `${fecha}|${pid}`;
  const prev = S.aus.get(id) || null;
  undoStack = null;
  if (on) { const a = { id, fecha, pid, motivo, por: S.user?.id, ts: Date.now() }; S.aus.set(id, a); persist("ausencias", a); }
  else { S.aus.delete(id); unpersist("ausencias", id, prev?._seq); }
}
/* «Deshacer» solo existe para «Recordarme en…», que no es un registro. Un registro cerrado («Dada» / «No dada») no se deshace:
   se corrige o se quita con motivo, y queda el rastro. Si mientras el aviso estaba en pantalla la toma quedó registrada
   (acá o desde otro celular), deshacer no la toca. */
function undo() {
  if (!undoStack) return false;
  let hecho = false;
  for (const [kind, id, prev] of undoStack.reverse()) {
    if (kind !== "reg") continue;
    const cur = S.reg.get(id);
    if (!cur || cur.estado !== "pospuesta" || esFinal(prev)) continue;
    if (prev) { if (cur._seq != null) prev._seq = cur._seq; S.reg.set(id, prev); persist("registros", prev); } else { S.reg.delete(id); unpersist("registros", id, cur._seq); }
    hecho = true;
  }
  undoStack = null;
  return hecho;
}
/* Quitar un recordatorio en cualquier momento (desde «Otra opción»). La toma sigue sin registrar.
   Si antes tuvo un registro que se quitó, ese rastro se conserva: vuelve a figurar como registro quitado. */
function quitarRecordatorio(ids) {
  let n = 0;
  for (const id of ids) {
    const r = S.reg.get(id);
    if (!r || r.estado !== "pospuesta") continue;
    if (r.quitado || (r.ediciones || []).length) { const v = { ...r, estado: "anulada", posp: null }; S.reg.set(id, v); persist("registros", v); }
    else { S.reg.delete(id); unpersist("registros", id, r._seq); }
    n++;
  }
  undoStack = null;
  return n;
}

/* ---------- Consultas ---------- */
const persona = (id) => S.personas.find((p) => p.id === id);
const staffById = (id) => S.staff.find((u) => u.id === id);
const staffNombre = (id) => (id === "sistema" ? "Importado" : staffById(id)?.nombre || "—");
const medsDe = (pid, soloActivos = true) => S.meds.filter((m) => m.pid === pid && (!soloActivos || m.activo !== false)).sort((a, b) => (a.horas[0] || "").localeCompare(b.horas[0] || "") || a.nombre.localeCompare(b.nombre));
const asisteEl = (p, iso) => p.activo !== false && (p.dias || []).includes(weekday(iso));
const ausente = (iso, pid) => S.aus.has(`${iso}|${pid}`);
const esAdmin = () => !!S.user?.admin;
/* Personas, medicamentos y horarios: los cambia coordinación, salvo que el centro decida otra cosa (cfg.edicion = "todas"). El servidor exige lo mismo. */
const puedeEditar = () => esAdmin() || S.cfg.edicion === "todas" || !Nube.activa && !S.staff.some((u) => u.admin);

/* Horarios con fecha: si a un remedio le cambian la hora, las tomas de los días anteriores (y las de hoy,
   si hoy ya se registró alguna) siguen con el horario viejo. Así una toma ya dada no reaparece como pendiente
   y el historial no inventa tomas «sin registrar». m.horas guarda siempre el horario más nuevo. */
function horasEl(m, iso) {
  const hs = m.horarios;
  if (!hs || !hs.length) return m.horas || [];
  let cur = hs[0];
  for (const h of hs) if (h.desde <= iso) cur = h;
  return cur.horas || [];
}
function cambiarHoras(m, horas) {
  horas = [...new Set(horas)].sort();
  const antes = m.horas || [];
  if (antes.join() === horas.join()) return { ...m, horas };
  const hoy = today();
  const hoyRegistrada = [...S.reg.values()].some((r) => r.medId === m.id && r.fecha === hoy && esFinal(r));
  const desde = hoyRegistrada ? addDays(hoy, 1) : hoy;
  const base = m.horarios && m.horarios.length ? m.horarios : [{ desde: m.desde || "2000-01-01", horas: antes }];
  return { ...m, horas, horarios: [...base.filter((h) => h.desde < desde), { desde, horas }], _desdeManana: hoyRegistrada };
}

/* Todas las tomas programadas para una fecha */
function tomasDe(iso, { incluirAusentes = false } = {}) {
  const wd = weekday(iso);
  const out = [];
  for (const p of S.personas) {
    if (p.activo === false || !(p.dias || []).includes(wd)) continue;
    if (p.desde && iso < p.desde) continue;
    const aus = ausente(iso, p.id);
    for (const m of medsDe(p.id)) {
      if (m.dias && m.dias.length && !m.dias.includes(wd)) continue;
      if (m.desde && iso < m.desde) continue;
      for (const h of horasEl(m, iso)) {
        const id = `${iso}|${m.id}|${h}`;
        const r = S.reg.get(id) || null;
        if (aus && !incluirAusentes && !(r && (r.estado === "dada" || r.estado === "nodada"))) continue;
        out.push({ id, fecha: iso, p, m, hora: h, r, aus });
      }
    }
  }
  return out.sort((a, b) => a.hora.localeCompare(b.hora) || a.p.nombre.localeCompare(b.p.nombre) || a.m.nombre.localeCompare(b.m.nombre));
}

/* Estado de una toma: dada · nodada · ausente · proxima · pendiente · pospuesta · atrasada · sinreg */
/* El atraso se cuenta siempre desde la hora de la ronda. «Recordarme en…» no corre la hora de la toma: solo suma un recordatorio. */
function vence(t) { return mins(t.hora); }
function estado(t, ref = { fecha: today(), min: nowMin() }) {
  if (esFinal(t.r)) return t.r.estado; // «anulada» cuenta como sin registro: la toma vuelve a estar pendiente
  if (t.aus) return "ausente";
  if (t.fecha < ref.fecha) return "sinreg";
  if (t.fecha > ref.fecha) return "proxima";
  const tarde = ref.min - vence(t);
  if (tarde > S.cfg.limite) return "sinreg";
  if (tarde > S.cfg.margen) return "atrasada";
  if (t.r?.estado === "pospuesta") return "pospuesta";
  if (tarde < 0) return "proxima";
  return "pendiente";
}
const abierta = (e) => e === "pendiente" || e === "pospuesta" || e === "atrasada" || e === "proxima";
const minutosTarde = (t) => nowMin() - vence(t);

/* Rondas: salen solas de los horarios cargados */
function rondasDe(iso) {
  const ts = tomasDe(iso);
  const horas = [...new Set(ts.map((t) => t.hora))].sort();
  return horas.map((h) => {
    const items = ts.filter((t) => t.hora === h);
    const est = items.map((t) => estado(t));
    return {
      hora: h, items,
      personas: new Set(items.map((t) => t.p.id)).size,
      total: items.length,
      hechas: est.filter((e) => e === "dada" || e === "nodada").length,
      abiertas: est.filter(abierta).length,
      sinreg: est.filter((e) => e === "sinreg").length,
    };
  });
}
/* Historial: registros + tomas que quedaron sin registrar */
function historial(desde, hasta) {
  const out = [];
  const inicio = S.cfg.inicio || desde;
  for (let d = desde; d <= hasta; d = addDays(d, 1)) {
    const ts = tomasDe(d, { incluirAusentes: true });
    const vistos = new Set();
    for (const t of ts) {
      vistos.add(t.id);
      const e = estado(t);
      if (t.r && (e === "dada" || e === "nodada")) out.push({ ...t, e });
      else if (e === "sinreg" && d >= inicio) out.push({ ...t, e });
      else if (fueQuitado(t.r)) out.push({ ...t, e: "quitado" }); // hoy, con la toma otra vez abierta: el registro quitado igual queda a la vista
      else if (e === "ausente" && !t.r) { /* se agrega una vez por persona más abajo */ }
    }
    // registros de tomas que ya no están programadas (medicación quitada, persona desactivada)
    for (const r of S.reg.values()) {
      if (r.fecha !== d || vistos.has(r.id) || (r.estado !== "dada" && r.estado !== "nodada" && !fueQuitado(r))) continue;
      const p = persona(r.pid), m = S.meds.find((x) => x.id === r.medId);
      out.push({ id: r.id, fecha: d, p: p || { id: r.pid, nombre: r.pNombre || "Persona eliminada" }, m: m || { id: r.medId, nombre: r.medNombre || "Medicación", dosis: r.medDosis || "" }, hora: r.hora, r, e: fueQuitado(r) ? "quitado" : r.estado });
    }
    for (const a of S.aus.values()) if (a.fecha === d) { const p = persona(a.pid); if (p) out.push({ id: "aus|" + a.id, fecha: d, p, m: null, hora: "", r: null, e: "ausencia", a }); }
  }
  return out;
}

const ESTADO_TXT = {
  dada: "Dada", nodada: "No dada", pendiente: "Pendiente", pospuesta: "Pospuesta", atrasada: "Atrasada",
  sinreg: "Sin registrar", proxima: "Más tarde", ausente: "No vino", ausencia: "No vino", quitado: "Registro quitado",
};
