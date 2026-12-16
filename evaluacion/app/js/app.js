/* Ronda · Gervital — navegación, acciones y arranque */
"use strict";

const UI0 = () => ({
  tab: "hoy", sub: null, sheet: null, ficha: null, form: null, toast: null,
  ronda: null,
  pf: { q: "", act: true, dia: null },
  hf: { rango: "7", pid: "", estado: "" },
  modo: "login", // login · crear
  imp: null,
});
let ui = UI0();
let listo = false;
let deferredInstall = null;
let lastActivity = Date.now();
let lastMin = -1;
let prevKeys = {};

/* ---------- Tamaño de pantalla y vista de celular ---------- */
const Vista = {
  celular: false,
  init() {
    let pref = null;
    try { pref = localStorage.getItem("ronda-vista"); } catch (e) {}
    this.celular = pref ? pref === "celular" : !!window.RONDA_ARTIFACT && window.innerWidth >= 980;
    this.aplicar();
    window.addEventListener("resize", () => this.aplicar());
  },
  toggle() {
    this.celular = !this.celular;
    try { localStorage.setItem("ronda-vista", this.celular ? "celular" : "pc"); } catch (e) {}
    this.aplicar(); render();
  },
  aplicar() {
    const h = document.documentElement;
    /* «Ver como app de celular» es para mostrar Ronda en una computadora. En un celular acostado (ancho pero bajo, o táctil) no aparece:
       tapaba la pestaña Perfil y los botones de las hojas. Tampoco en la app de Android. */
    const puede = window.innerWidth >= 760 && window.innerHeight >= 560 && !window.RONDA_NATIVA && !(window.matchMedia && matchMedia("(pointer: coarse)").matches && !matchMedia("(any-pointer: fine)").matches);
    const cel = this.celular && puede;
    h.classList.toggle("phone", cel);
    const w = cel ? 400 : window.innerWidth;
    h.classList.toggle("w980", w >= 980);
    h.classList.toggle("w700", w >= 700);
    h.classList.toggle("n520", w <= 520);
    h.classList.toggle("n360", w <= 360);
    const b = $("#vista");
    if (b) { b.hidden = !puede; b.innerHTML = cel ? `${ic("chevL", "s")} Ver como en la PC` : `${ic("install", "s")} Ver como app de celular`; }
    const c = $("#vista-cap"); if (c) c.hidden = !cel;
  },
};
const scroller = () => (document.documentElement.classList.contains("phone") ? $("#app") : null);
function toTop() { const sc = scroller(); if (sc) sc.scrollTop = 0; else window.scrollTo(0, 0); }

/* ---------- Render ---------- */
/* La pantalla se redibuja entera en cada cambio. Para que eso no se note con teclado ni con lector de pantalla:
   el foco vuelve al mismo control (o a quien abrió la hoja, cuando se cierra), el fondo de una hoja queda inerte,
   y una hoja conserva su desplazamiento. */
const comillas = (v) => String(v).replace(/["\\]/g, "\\$&");
function controlSel(el) {
  if (!el || !el.matches || !el.closest("#app") || !el.matches("button, a[href], [tabindex='0']")) return null;
  let sel = el.tagName.toLowerCase();
  for (const a of el.attributes) if (/^data-(act|tab|s|id|ids|pid|uid|k|v|n|i|h|d|sub|rd)$/.test(a.name)) sel += `[${a.name}="${comillas(a.value)}"]`;
  if (sel === el.tagName.toLowerCase()) return null;
  const capa = el.closest(".alarm, .sheet, .drawer, .toast, .tabs, .side");
  return (capa ? "." + capa.classList[0] + " " : "#main ") + sel;
}
const capaActual = () => (Alarm.activa ? "a" : ui.sheet ? "s" + ui.sheet.s : ui.ficha ? "f" : "");
const TITULOS = { hoy: "Hoy", personas: "Personas", historial: "Historial", mas: "Perfil", persona: "Persona", equipo: "Usuarios", ajustes: "Alarmas y tiempos", importar: "Importar planilla" };
let tituloBase = null;
function render() {
  const root = $("#app");
  const sc = scroller();
  const scrollY = sc ? sc.scrollTop : window.scrollY;
  const a0 = document.activeElement;
  const focusSel = a0 && a0.matches("input,textarea,select") ? attrSel(a0) : null;
  const ctlSel = focusSel ? null : controlSel(a0);
  const caret = focusSel ? safeCaret(a0) : null;
  const capaAntes = render.capa || "";
  const hojaAntes = $(".sheet") || $(".drawer"), hojaTop = hojaAntes ? hojaAntes.scrollTop : 0;

  let html;
  if (!listo) html = vSplash();
  else if (!S.user) { if (!ui.form) ui.form = {}; html = ui.modo === "crear" ? vSetup() : vLogin(); }
  else {
    let content;
    if (ui.sub === "persona") content = vPersonaEdit();
    else if (ui.sub === "equipo") content = vEquipo();
    else if (ui.sub === "ajustes") content = vAjustes();
    else if (ui.sub === "importar") content = vImportar();
    else content = ({ hoy: vHoy, personas: vPersonas, historial: vHistorial, mas: vMas }[ui.tab] || vHoy)();
    html = vShell(content) + (ui.ficha ? vFicha() : "");
  }
  html += vSheet() + vAlarm() + vToast();
  /* Las entradas animadas se ven solo cuando algo aparece, no en cada re-render */
  const keys = { v: S.user ? `${ui.tab}|${ui.sub || ""}` : "gate", s: ui.sheet ? ui.sheet.s + (ui.sheet.id || "") : "", f: ui.ficha || "", a: Alarm.activa ? "1" : "", t: ui.toast ? ui.toast.msg : "" };
  for (const k in keys) root.toggleAttribute("data-k" + k, !!keys[k] && keys[k] === prevKeys[k]);
  const mismaVista = keys.v === prevKeys.v;
  prevKeys = keys;
  root.innerHTML = html;
  document.body.style.overflow = ui.sheet || Alarm.activa || ui.ficha ? "hidden" : "";

  /* Con una hoja, la ficha o la alarma abiertas, lo de atrás no recibe foco ni lo lee el lector de pantalla */
  const capa = capaActual();
  const arriba = Alarm.activa ? $(".alarm") : ui.sheet ? $(".scrim") : ui.ficha ? $(".drawer") : null;
  if (arriba) for (const el of root.children) if (el !== arriba && !el.classList.contains("toast") && !(el.classList.contains("drawer-scrim") && arriba.classList.contains("drawer"))) el.inert = true;
  const vb = $("#vista"); if (vb) vb.inert = !!arriba;
  /* Una hoja que se redibuja (al elegir un motivo, por ejemplo) no vuelve arriba */
  if (capa && capa === capaAntes && hojaTop) { const h = $(".sheet") || $(".drawer"); if (h) h.scrollTop = hojaTop; }

  if (sc) sc.scrollTop = scrollY; else window.scrollTo(0, scrollY);
  marcoScroll();
  initRuedas();
  /* Foco: 1) el campo en el que se estaba escribiendo; 2) al abrirse una hoja, la ficha o la alarma, entra ahí;
     3) al cerrarse, vuelve al control que la abrió; 4) si no, al mismo control de antes; 5) al cambiar de pantalla, al contenido. */
  const enfocar = (el) => { if (el) el.focus({ preventScroll: true }); return !!el; };
  if (focusSel && $(focusSel)) { const el = $(focusSel); enfocar(el); if (caret != null) try { el.setSelectionRange(caret, caret); } catch (e) {} }
  else if (capa && capa !== capaAntes) { if (!capaAntes) render.vuelve = ctlSel; enfocar($(".alarm") || $(".sheet") || $(".drawer")); }
  else if (!capa && capaAntes) { const v = render.vuelve; render.vuelve = null; if (!(v && enfocar($(v))) && a0 && a0 !== document.body) enfocar($("#main")); }
  else if (ctlSel && enfocar($(ctlSel))) { /* sigue donde estaba */ }
  else if (a0 && a0 !== document.body && a0.closest && a0.closest("#app")) enfocar(capa ? $(".alarm") || $(".sheet") || $(".drawer") : !mismaVista ? $("#main") : $("#main"));
  render.capa = capa;
  /* Título de la pestaña del navegador según la pantalla */
  if (tituloBase == null) tituloBase = document.title;
  const tit = !listo ? "" : !S.user ? "Entrar" : TITULOS[ui.sub] || TITULOS[ui.tab] || "";
  const titulo = tit ? `${tit} · ${tituloBase}` : tituloBase; if (document.title !== titulo) document.title = titulo;
  if (ui.scrollTo) { const el = root.querySelector(`[data-ronda="${ui.scrollTo}"]`); ui.scrollTo = null; if (el) requestAnimationFrame(() => el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" })); }
}
function marcoScroll() { const a = $("#app"); a.style.setProperty("--st", (scroller() ? a.scrollTop : 0) + "px"); }
function attrSel(el) {
  for (const a of ["data-f", "data-fm", "data-fu", "data-pf", "data-hf", "data-imp"]) if (el.hasAttribute(a)) return `[${a}="${el.getAttribute(a)}"]`;
  return null;
}
function safeCaret(el) { try { return el.selectionStart; } catch (e) { return null; } }

let toastTimer;
/* Lo que la app avisa sin cambiar de pantalla lo lee el lector desde dos regiones fijas (index.html): una tranquila y una urgente */
function decir(msg, urgente) {
  const el = document.getElementById(urgente ? "voz-ya" : "voz"); if (!el) return;
  el.textContent = ""; setTimeout(() => { el.textContent = msg; }, 60);
}
function toast(msg, undoable, kind) {
  ui.toast = { msg, undo: !!undoable, kind };
  decir(msg + (undoable ? ". Hay un botón Deshacer." : ""), kind === "bad");
  if (!undoable) undoStack = null; // solo el aviso de «Recordarme en…» ofrece deshacer
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { ui.toast = null; if (undoable) undoStack = null; renderSoft(); }, undoable ? 7000 : kind ? 9000 : 4000);
  render();
}
/* Re-render que no pisa lo que se está escribiendo */
function renderSoft() {
  const a = document.activeElement;
  if (a && a.matches("input,textarea,select")) { const t = $(".toast"); if (t && !ui.toast) t.remove(); return; }
  render();
}

/* Tamaño de letra: lo elige cada persona en su celular */
const LETRAS = [{ v: "normal", t: "Normal", px: 18 }, { v: "grande", t: "Grande", px: 22 }, { v: "mayor", t: "Más grande", px: 26 }];
const letraActual = () => { const v = lsGet("ronda-letra"); return LETRAS.some((l) => l.v === v) ? v : "normal"; };
/* Letra del sistema (Android: Pantalla → Tamaño de fuente). Si el celular agranda el texto 1,5 veces o más,
   algunas filas pasan a apilarse para que ningún botón quede cortado. Cerca del doble (el máximo de Android), se apila todo. */
function medirZoomSistema() {
  try {
    const s = document.createElement("span");
    s.textContent = "M"; s.style.cssText = "position:absolute;visibility:hidden;left:-999px;top:0;font-size:100px;line-height:1;display:block";
    document.body.appendChild(s); const z = s.getBoundingClientRect().height / 100; s.remove();
    document.documentElement.classList.toggle("zoom-alto", z >= 1.45);
    document.documentElement.classList.toggle("zoom-max", z >= 1.7); // cerca del 200 %: todo se apila
  } catch (e) {}
}
addEventListener("resize", medirZoomSistema); document.addEventListener("visibilitychange", medirZoomSistema);
function aplicarLetra() { medirZoomSistema(); document.documentElement.dataset.letra = letraActual(); }

const goTab = (t) => { ui.tab = t; if (t === "hoy") ui.ronda = null; ui.sub = null; ui.ficha = null; ui.sheet = null; toTop(); };
const openSheet = (s, extra = {}) => { ui.sheet = { s, ...extra }; };
const closeSheet = () => { ui.sheet = null; ui.form = ui.sub === "persona" ? ui.form : null; ui.medErr = ui.uErr = ui.pinErr = null; if (ui.sub === "persona" && ui.form) delete ui.form.med; };

function mostrarExport(nombre, contenido) { ui.form = { exp: { nombre, contenido } }; openSheet("export"); }

/* ---------- Registro de tomas ---------- */
function regBase(t) {
  return { fecha: t.fecha, pid: t.p.id, medId: t.m.id, hora: t.hora, pNombre: t.p.nombre, medNombre: t.m.nombre, medDosis: t.m.dosis || "" };
}
/* Si la toma ya quedó registrada (por otra persona o en otro celular), no se pisa: se avisa quién y cuándo */
function yaRegistradas(ids) { return ids.map(tomaPorId).filter((t) => esFinal(t.r)); }
function avisoYa(ya) {
  const t = ya[0], r = t.r;
  const que = ya.length > 1 ? `${ya.length} tomas de ${primerNombre(t.p.nombre)} ya estaban registradas` : `${t.m.nombre} de ${primerNombre(t.p.nombre)} ya estaba registrada`;
  return `${que} por ${primerNombre(staffNombre(r.por))}${r.estado === "dada" && r.horaReal ? ` a las ${r.horaReal}` : ""}. No se cambió nada. Para cambiarla, tocá «Corregir».`;
}
function darToma(id, horaReal, join) {
  const t = tomaPorId(id);
  if (esFinal(t.r)) return null;
  const tardio = t.fecha < today() || (t.fecha === today() && minutosTarde(t) > S.cfg.limite);
  setReg(id, { ...regBase(t), estado: "dada", horaReal: horaReal || nowHM(), motivo: "", posp: null, tardio }, { join });
  return t;
}

function iniciarSesion(u, silencioso) {
  S.user = u; lsSet("ronda-sesion", u.id); lastActivity = Date.now();
  if (!silencioso) Sound.unlock();
  ui = { ...UI0(), tab: "hoy" };
}

/* La tarjeta que se acaba de registrar se anima una sola vez */
let recienTimer;
function marcarRecien(ids) { ui.recien = ids; clearTimeout(recienTimer); recienTimer = setTimeout(() => { ui.recien = null; }, 1400); }

/* ---------- Acciones ---------- */
const A = {
  /* Entrada */
  verPass() { ui.ver = !ui.ver; },
  async entrar() {
    const f = ui.form || {};
    /* El usuario se acepta con mayúsculas, tildes o espacios de más: los usuarios se guardan sin nada de eso */
    const usuario = sinTildes(f.usuario || "").replace(/\s+/g, ""), pass = f.pass || "";
    if (!usuario || !pass) { ui.loginErr = "Escribí tu usuario y tu contraseña."; return; }
    ui.ocupado = true; ui.loginErr = null; ui.loginMsg = null; render();
    try {
      const sid = await Nube.entrar(usuario, pass);
      const u = staffById(sid);
      if (!u || u.activo === false) throw new Error("datos");
      iniciarSesion(u);
      if (pass.length < PASS_MIN) setTimeout(() => toast(`Tu contraseña tiene menos de ${PASS_MIN} caracteres. Cambiala cuando puedas en Perfil.`, false, "info"), 600);
    } catch (e) {
      ui.loginErr = e.message === "red" ? "No hay internet. Conectate y probá de nuevo." : e.message === "muchos" ? "Demasiados intentos. Esperá unos minutos." : e.message === "datos" ? "Usuario o contraseña incorrectos." : "No se pudo entrar. Probá de nuevo.";
      try { navigator.vibrate && navigator.vibrate(120); } catch (er) {}
    } finally { ui.ocupado = false; }
  },
  async crearAdmin() {
    const f = ui.form || {};
    const nombre = (f.nombre || "").trim(), usuario = (f.usuario || "").trim().toLowerCase(), pass = f.pass || "";
    if (!nombre || !usuario || !pass) { ui.loginErr = "Completá los tres datos."; return; }
    if (!/^[a-z0-9._-]{3,}$/.test(usuario)) { ui.loginErr = "El usuario va sin espacios ni tildes (mínimo 3 letras)."; return; }
    if (pass.length < PASS_MIN) { ui.loginErr = `La contraseña tiene que tener al menos ${PASS_MIN} caracteres.`; return; }
    if (passDebil(pass, usuario)) { ui.loginErr = PASS_COMUN; return; }
    ui.ocupado = true; ui.loginErr = null; render();
    try {
      const u = { id: uid("u-"), nombre, usuario, rol: "", admin: true, activo: true, creado: Date.now() };
      saveStaff(u);
      saveCfg({ inicio: today() });
      await Nube.primerAdmin(usuario, pass, u.id);
      try { await Nube.entrar(usuario, pass); } catch (e) {} // abre la sesión segura (token) desde el primer momento
      iniciarSesion(staffById(u.id) || u);
    } catch (e) {
      ui.loginErr = String(e.message).includes("ya hay") ? "Ya existe una cuenta. Entrá con tu usuario." : "No se pudo crear. Revisá la conexión y probá de nuevo.";
      if (String(e.message).includes("ya hay")) { ui.modo = "login"; await DB.clearAll(); Nube.salir(); await loadAll(); }
    } finally { ui.ocupado = false; }
  },
  /* Cerrar sesión se confirma: el celular deja de avisar las rondas hasta que alguien entre, y para entrar hace falta internet.
     Si hay registros sin enviar, la hoja lo dice antes de salir. */
  logout() {
    if (DEMO) return A.demoSalir();
    ui.form = null; openSheet("salir");
    if (Nube.activa && Nube.pendientes().size && navigator.onLine) Nube.sincronizar().then(() => { if (ui.sheet && ui.sheet.s === "salir") render(); });
  },
  /* Al cerrar sesión no quedan nombres, remedios ni registros guardados en el celular. Si había registros sin enviar, quedan aparte
     (solo esos) y suben cuando alguien del equipo vuelve a entrar. Para volver a entrar siempre hace falta internet. */
  async logoutOk() {
    if (DEMO) return A.demoSalir();
    Sound.stop();
    const nube = Nube.activa;
    for (let i = 0; Nube._corriendo && i < 60; i++) await espera(100);
    if (nube && Nube.pendientes().size && navigator.onLine) { try { await Nube.sincronizar(); } catch (e) {} }
    Nube._saliendo = true; for (let i = 0; Nube._corriendo && i < 60; i++) await espera(100);
    /* Los avisos con la app cerrada (versión web) son de quien tiene la sesión: al salir, este celular deja de recibirlos */
    if (nube && lsGet("ronda-avisos")) { try { await Promise.race([Nube.desactivarAvisos(), espera(2500)]); } catch (e) {} }
    S.user = null; lsDel("ronda-sesion"); Nube.cerrarSesion(); ui = UI0();
    if (nube) await limpiarCelular();
    Nube._saliendo = false;
    const quedan = nube ? Nube.pendientes().size : 0;
    if (quedan) ui.loginMsg = `${quedan === 1 ? "Quedó 1 registro sin enviar" : `Quedaron ${quedan} registros sin enviar`} en este celular. ${quedan === 1 ? "Se envía" : "Se envían"} cuando alguien del equipo entre con internet.`;
  },
  /* Demostración */
  demoSalir() { location.href = EVAL ? "../" : location.pathname; },
  demoRol() { location.href = location.pathname + "?demo=" + (DEMO_ROL === "cuidadora" ? "coordinacion" : "cuidadora"); },
  demoAbrir() { location.href = location.pathname + "?demo=1"; },
  async demoReiniciar() { await DB.clearAll(); for (const k of Object.keys(localStorage)) if (k.startsWith(LS)) localStorage.removeItem(k); location.reload(); },

  /* Navegación */
  tab(d) { goTab(d.tab); },
  sub(d) { ui.sub = d.sub; ui.ficha = null; ui.sheet = null; if (d.sub === "importar") ui.imp = {}; toTop(); },
  back() { ui.sub = null; ui.form = null; ui.formErr = null; toTop(); },
  ficha(d) { ui.ficha = d.pid; ui.sheet = null; },
  closeFicha() { ui.ficha = null; },
  sheet(d, el) {
    const s = d.s;
    if (s === "editreg") {
      const t = tomaPorId(d.id); const r = t.r;
      if (r?.conflicto?.length) { ui.form = { res: "", i: "", nota: "" }; openSheet("conflicto", { id: d.id }); return; }
      /* Sin registro válido (sin registrar o registro quitado) no viene nada elegido: quien registra elige el estado y escribe la hora */
      ui.form = esFinal(r) ? { estado: r.estado === "nodada" ? "nodada" : "dada", horaReal: r.horaReal || "", motivo: r.motivo || "", nota: r.nota || "" } : { estado: "", horaReal: "", motivo: "", nota: "" };
    } else if (s === "conflicto") { ui.form = { res: "", i: "", nota: "" };
    } else if (s === "nodio" || s === "cuando") {
      ui.form = { motivo: "", nota: "", horaReal: "" };
    } else if (s === "miembro") {
      const u = d.uid ? staffById(d.uid) : null;
      ui.form = { u: u ? { ...u, pass: "" } : { _nuevo: true, nombre: "", usuario: "", pass: "", admin: false, activo: true } };
    } else if (s === "pin") ui.form = {};
    else { if (s === "avisos") ui.nubeErr = null; if (ui.sub !== "persona") ui.form = null; }
    openSheet(s, { id: d.id, pid: d.pid, ids: d.ids ? d.ids.split(",") : (ui.sheet && ui.sheet.ids && ui.sheet.id === d.id ? ui.sheet.ids : null) });
  },
  closeSheet() { closeSheet(); },
  scrim(d, el, ev) { if (ev.target === el) A.closeSheet(); },
  fSet(d) { ui.form[d.k] = d.v; },
  ronda(d) { ui.ronda = d.h; toTop(); },
  irRonda(d) { ui.ag = ui.ag || {}; ui.ag[d.h] = true; ui.scrollTo = d.h; },
  verRonda(d) { ui.ag = ui.ag || {}; const cur = d.h in ui.ag ? ui.ag[d.h] : !!d.def; ui.ag[d.h] = !cur; },
  limpiarBusqueda() { ui.pf.q = ""; },
  pfAct(d) { ui.pf.act = d.v === "1"; toTop(); },
  pfDia(d) { ui.pf.dia = d.n ? +d.n : null; },
  hf(d) { ui.hf[d.k] = d.v; },
  verHist(d) { ui.hf = { rango: "30", pid: d.pid, estado: "" }; goTab("historial"); },

  /* Tomas */
  dar(d) {
    const t = tomaPorId(d.id);
    if (d.prev || minutosTarde(t) > S.cfg.margen || t.fecha !== today()) { ui.form = { horaReal: "" }; openSheet("cuando", { id: d.id }); return; }
    openSheet("confirmar", { id: d.id, ids: [d.id], tipo: "dar" });
  },
  darTodas(d) {
    const ids = d.ids.split(",");
    if (d.prev) { const t = tomaPorId(ids[0]); ui.form = { horaReal: "", ids }; openSheet("cuando", { id: ids[0], ids }); return; }
    openSheet("confirmar", { id: ids[0], ids, tipo: "dar" });
  },
  darTodasOk() {
    const ya = yaRegistradas(ui.sheet.ids);
    const ids = ui.sheet.ids.filter((id) => !ya.some((t) => t.id === id));
    if (!ids.length) { ui.sheet = null; toast(avisoYa(ya), false, "info"); return; }
    ids.forEach((id, i) => darToma(id, null, i > 0)); marcarRecien(ids);
    try { navigator.vibrate && navigator.vibrate(30); } catch (e) {}
    const t = tomaPorId(ids[0]);
    ui.sheet = null;
    if (ya.length) { toast(avisoYa(ya), false, "info"); return; }
    const completa = t.fecha === today() && tomasDe(today()).filter((x) => x.hora === t.hora && estado(x) !== "ausente").every((x) => !abiertaT(x));
    toast(completa ? `Ronda de las ${t.hora} completa` : `Anotado: se le ${ids.length > 1 ? "dieron " + plural(ids.length, "medicamento") : "dio " + t.m.nombre} a ${primerNombre(t.p.nombre)} a las ${nowHM()}`);
  },
  guardarCuando(d) {
    const h = normHora(ui.form.horaReal); if (!h) return;
    if (tomaPorId(d.id).fecha === today() && mins(h) > nowMin() + 5) { toast("Esa hora todavía no llegó. Revisá la hora.", false, "info"); return; }
    const todas = ui.sheet.ids || [d.id];
    const ya = yaRegistradas(todas);
    const ids = todas.filter((id) => !ya.some((t) => t.id === id));
    if (ya.length) { ui.sheet = null; ui.form = null; if (!ids.length) { toast(avisoYa(ya), false, "info"); return; } }
    ids.forEach((id, i) => darToma(id, h, i > 0)); marcarRecien(ids);
    const t = tomaPorId(ids[0]);
    ui.sheet = null; ui.form = null;
    if (ya.length) { toast(avisoYa(ya), false, "info"); return; }
    toast(`${ids.length > 1 ? plural(ids.length, "toma") : t.m.nombre} de ${primerNombre(t.p.nombre)}: dada a las ${h}`);
  },
  guardarNodio(d) {
    const f = ui.form; const todas = ui.sheet.ids || [d.id];
    const ya = yaRegistradas(todas);
    const ids = todas.filter((id) => !ya.some((t) => t.id === id));
    ui.sheet = null; ui.form = null;
    if (!ids.length) { toast(avisoYa(ya), false, "info"); return; }
    ids.forEach((id, i) => { const t = tomaPorId(id); setReg(id, { ...regBase(t), estado: "nodada", motivo: f.motivo, nota: f.nota || "", horaReal: nowHM(), posp: null }, { join: i > 0 }); });
    const t = tomaPorId(ids[0]); marcarRecien(ids);
    if (ya.length) { toast(avisoYa(ya), false, "info"); return; }
    toast(`Anotado: no se le ${ids.length > 1 ? "dieron " + plural(ids.length, "medicamento") : "dio " + t.m.nombre} a ${primerNombre(t.p.nombre)}`);
  },
  posponer(d) {
    const h = hm(nowMin() + +d.n);
    const ids = (d.ids ? d.ids.split(",") : [d.id]).filter((id) => !esFinal(S.reg.get(id)));
    if (!ids.length) { ui.sheet = null; toast(avisoYa(yaRegistradas(d.ids ? d.ids.split(",") : [d.id])), false, "info"); return; }
    ids.forEach((id, i) => { const t = tomaPorId(id); setReg(id, { ...regBase(t), estado: "pospuesta", posp: h }, { join: i > 0 }); });
    const t = tomaPorId(ids[0]);
    ui.sheet = null;
    toast(`Te lo recuerdo a las ${h}. ${ids.length > 1 ? "Siguen" : "Sigue"} sin registrar.`, true);
  },
  quitarRecordatorio(d) {
    const n = quitarRecordatorio(d.ids ? d.ids.split(",") : [d.id]);
    ui.sheet = null;
    toast(n ? "Listo: se quitó el recordatorio. Sigue sin registrar." : "No había un recordatorio puesto.", false, n ? undefined : "info");
  },
  guardarEdit(d) {
    const t = tomaPorId(d.id); const f = ui.form;
    if (!f.estado || (f.estado === "dada" && !normHora(f.horaReal))) return;
    if (f.estado === "dada" && t.fecha === today() && mins(normHora(f.horaReal)) > nowMin() + 5) { toast("Esa hora todavía no llegó. Revisá la hora.", false, "info"); return; }
    if (f.estado === "nodada" && !f.motivo) { f.motivo = "Otro motivo"; }
    const h = normHora(f.horaReal) || nowHM();
    const data = { ...regBase(t), estado: f.estado, horaReal: f.estado === "dada" ? h : (t.r?.horaReal || nowHM()), motivo: f.estado === "nodada" ? f.motivo : "", nota: f.nota || "", posp: null };
    if (esFinal(t.r)) {
      const r = t.r;
      const igual = r.estado === data.estado && (r.horaReal || "") === (data.horaReal || "") && (r.motivo || "") === (data.motivo || "") && (r.nota || "") === (data.nota || "");
      if (igual) { ui.sheet = null; ui.form = null; return; } // nada cambió: no se anota una corrección vacía
      setReg(d.id, data, { edit: true });
    } else setReg(d.id, { ...data, por: S.user?.id, tardio: t.fecha < today() || estado(t) === "sinreg" });
    ui.sheet = null; ui.form = null; marcarRecien([d.id]);
    toast("Registro guardado");
  },
  /* Quitar un registro no es deshacer: la toma vuelve a figurar sin registrar. Pide motivo y queda a la vista en la tarjeta. */
  borrarReg(d) {
    const t = tomaPorId(d.id); if (!t || !puedeQuitar(t)) return;
    ui.form = { motivo: "" }; openSheet("quitar", { id: d.id });
  },
  quitarOk(d) {
    const t = tomaPorId(d.id); const f = ui.form || {};
    if (!t || !puedeQuitar(t) || !f.motivo) return;
    anularReg(d.id, f.motivo); // no se borra: queda anotado quién lo quitó, por qué y qué decía
    ui.sheet = null; ui.form = null;
    toast(`Se quitó el registro de ${t.m.nombre} de ${primerNombre(t.p.nombre)}. La toma figura sin registrar, con el aviso de lo que se quitó.`, false, "info");
  },
  conflictoVale(d) {
    const t = tomaPorId(d.id);
    resolverConflicto(d.id, +d.i);
    ui.sheet = null; marcarRecien([d.id]);
    toast(`Se conservó un registro de ${t.m.nombre} de ${primerNombre(t.p.nombre)}. El otro quedó en la historia.`);
  },
  /* Posible doble toma: solo coordinación cierra la revisión, diciendo qué pasó */
  revisionGuardar(d) {
    const f = ui.form || {}; const t = tomaPorId(d.id);
    if (!esAdmin() || !f.res || (f.res === "una" && f.i === "")) return;
    if (!revisarDoble(d.id, f.res, f.res === "una" ? +f.i : -1, f.nota)) return;
    ui.sheet = null; ui.form = null; marcarRecien([d.id]);
    toast(f.res === "dos" ? `Revisión guardada: quedaron registradas dos tomas de ${t.m.nombre} de ${primerNombre(t.p.nombre)}` : `Revisión guardada: fue una sola toma de ${t.m.nombre} de ${primerNombre(t.p.nombre)}`);
  },
  async sincronizarYa() { ui.sincronizando = true; render(); await Nube.sincronizar(); ui.sincronizando = false; if (Nube.estado === "ok") toast("Datos actualizados"); },
  verConflictos() { ui.hf = { rango: "30", pid: "", estado: "conflicto" }; goTab("historial"); },
  /* Solo «Recordarme en…» ofrece deshacer. Un registro cerrado se corrige o se quita con motivo (queda el rastro). */
  undo() {
    const habia = !!undoStack;
    if (undo()) toast("Listo: se quitó el recordatorio");
    else if (habia) toast("No se deshizo: esa toma ya quedó registrada.", false, "info");
  },
  ausencia(d) {
    const p = persona(d.pid); const iso = today(); const on = !ausente(iso, p.id);
    if (on && !d.ok) { openSheet("confirmar", { pid: p.id, tipo: "novino" }); return; }
    setAusencia(iso, p.id, on);
    try { on && navigator.vibrate && navigator.vibrate(30); } catch (e) {}
    ui.sheet = null;
    toast(on ? `Anotado: ${primerNombre(p.nombre)} no vino hoy` : `${primerNombre(p.nombre)} sí vino hoy`);
  },

  /* Personas */
  nuevaPersona() { if (!puedeEditar()) return; ui.form = { id: null, nombre: "", dias: [], notas: "", activo: true, meds: [] }; ui.formErr = null; ui.sub = "persona"; ui.ficha = null; ui.sheet = null; toTop(); },
  editarPersona(d) {
    if (!puedeEditar()) return;
    const p = persona(d.pid);
    ui.form = { ...clone(p), notas: p.notas || "", meds: medsDe(p.id).map(clone) };
    ui.formErr = null; ui.sub = "persona"; ui.ficha = null; ui.sheet = null; toTop();
  },
  fDia(d) { const n = +d.n, f = ui.form; f.dias = f.dias.includes(n) ? f.dias.filter((x) => x !== n) : [...f.dias, n].sort(); },
  darBaja() { const n = primerNombre(ui.form.nombre); ui.form.activo = false; ui.sheet = null; A.guardarPersona(); if (!ui.form) { ui.ficha = null; toast(`${n} quedó dada de baja. La encontrás en Personas, en "Dadas de baja".`); } },
  darAlta() { const n = primerNombre(ui.form.nombre); ui.form.activo = true; A.guardarPersona(); if (!ui.form) toast(`${n} volvió a estar activa`); },
  /* La hora solo queda cargada cuando se confirma con el botón de abajo de la rueda (aunque sea 12:00).
     Tocar una hora ya cargada la elige para cambiarla, sin borrar y volver a agregar. */
  medNuevo() { ui.form.med = { _nuevo: true, nombre: "", dosis: "", indicacion: "", horas: [], nuevaHora: "12:00", sel: null, movio: false }; ui.medErr = null; openSheet("med"); },
  medEdit(d) { const o = clone(ui.form.meds[+d.i]); ui.form.med = { ...o, _i: +d.i, nuevaHora: o.horas.length === 1 ? horaRueda(o.horas[0]) : "12:00", sel: o.horas.length === 1 ? 0 : null, movio: false }; ui.medErr = null; openSheet("med"); },
  medHoraSel(d) { const m = ui.form.med, i = +d.i; m.sel = m.sel === i ? null : i; if (m.sel != null) m.nuevaHora = horaRueda(m.horas[i]); m.movio = false; ui.medErr = null; },
  medHoraAdd() {
    const m = ui.form.med; const h = normHora(m.nuevaHora); if (!h) { ui.medErr = "Elegí una hora."; return; }
    if (m.sel != null) m.horas[m.sel] = h; else m.horas.push(h);
    m.horas = [...new Set(m.horas)].sort(); m.sel = null; m.movio = false; ui.medErr = null;
  },
  medHoraDel(d) { const m = ui.form.med; m.horas.splice(+d.i, 1); m.sel = null; m.movio = false; },
  medGuardar() {
    const m = ui.form.med;
    const h = horaRueda(m.nuevaHora);
    if (!m.nombre.trim()) { ui.medErr = "Escribí el nombre del medicamento."; return; }
    if (!m.horas.length) { ui.medErr = `Falta confirmar la hora. Si es a las ${h}, tocá «Agregar las ${h}».`; return; }
    if (m.movio && !m.horas.includes(h)) { ui.medErr = `Moviste la hora a las ${h} y no la confirmaste. Tocá «${m.sel != null ? "Cambiar a" : "Agregar"} las ${h}» o volvé a tocar Listo para dejarla como estaba.`; m.movio = false; return; }
    const clean = { id: m.id || uid("m-"), nombre: m.nombre.trim(), dosis: m.dosis.trim(), indicacion: (m.indicacion || "").trim(), horas: m.horas, activo: true, _dirty: true, _nuevoMed: !m.id };
    if (m._nuevo) ui.form.meds.push(clean); else ui.form.meds[m._i] = { ...ui.form.meds[m._i], ...clean, _nuevoMed: ui.form.meds[m._i]._nuevoMed };
    delete ui.form.med; ui.sheet = null; ui.medErr = null;
  },
  medQuitar() { const m = ui.form.med; ui.form.meds[m._i]._del = true; delete ui.form.med; ui.sheet = null; },
  guardarPersona() {
    if (!puedeEditar()) return;
    const f = ui.form;
    if (!f.nombre.trim()) { ui.formErr = "Escribí el nombre de la persona."; toTop(); return; }
    if (!f.dias.length) { ui.formErr = "Elegí al menos un día en que viene al centro."; return; }
    const nueva = !f.id;
    const p = { id: f.id || uid("p-"), nombre: f.nombre.trim(), dias: f.dias, notas: (f.notas || "").trim(), activo: f.activo !== false, creado: f.creado || Date.now(), desde: f.desde || (nueva ? today() : undefined) };
    savePersona(p);
    const manana = []; let cambioHoras = false;
    for (const m of f.meds) {
      if (m._del) { if (!m._nuevoMed) { removeMed(m.id); cambioHoras = true; } continue; }
      if (m._dirty || nueva) {
        const { _dirty, _nuevoMed, _del, _i, nuevaHora, _nuevo, sel, movio, _desdeManana, ...rest } = m;
        let out = { ...rest, pid: p.id, desde: rest.desde || (_nuevoMed ? today() : undefined), creado: rest.creado || Date.now() };
        const orig = S.meds.find((x) => x.id === out.id);
        if (!orig || JSON.stringify(orig.horas) !== JSON.stringify(out.horas)) cambioHoras = true;
        if (orig) { const v = cambiarHoras(orig, out.horas); out.horas = v.horas; if (v.horarios) out.horarios = v.horarios; if (v._desdeManana) manana.push(out.nombre); }
        saveMed(out);
      }
    }
    ui.sub = null; ui.form = null; ui.formErr = null; ui.ficha = p.id;
    /* Un cambio de horario mueve las alarmas de todos los celulares: se dice cuándo les llega */
    const otros = cambioHoras && Nube.activa ? " Los otros celulares reciben el horario nuevo al abrir Ronda o, con la app cerrada, en unos minutos si tienen internet." : "";
    toast((manana.length ? `Guardado. ${manana.join(" y ")}: como hoy ya se registró, el horario nuevo empieza mañana.` : nueva ? `Se agregó a ${primerNombre(p.nombre)}.` : `Se guardaron los cambios de ${primerNombre(p.nombre)}.`) + otros, false, otros ? "info" : undefined);
  },

  /* Equipo */
  uToggle(d) { const u = ui.form.u; if (d.k === "activo") u.activo = u.activo === false; else u[d.k] = !u[d.k]; },
  async guardarMiembro() {
    const u = ui.form.u;
    const usuario = (u.usuario || "").trim().toLowerCase();
    if (!u.nombre.trim()) { ui.uErr = "Escribí el nombre."; return; }
    if (!/^[a-z0-9._-]{3,}$/.test(usuario)) { ui.uErr = "El usuario va sin espacios ni tildes (mínimo 3 letras)."; return; }
    if (S.staff.some((x) => x.id !== u.id && (x.usuario || "") === usuario)) { ui.uErr = "Ese usuario ya existe. Elegí otro."; return; }
    if ((u._nuevo || u.pass) && (u.pass || "").length < PASS_MIN) { ui.uErr = `La contraseña tiene que tener al menos ${PASS_MIN} caracteres.`; return; }
    if (u.pass && passDebil(u.pass, usuario)) { ui.uErr = PASS_COMUN; return; }
    const prev = u._nuevo ? null : staffById(u.id);
    const out = { ...(prev || {}), id: u.id || uid("u-"), nombre: u.nombre.trim(), usuario, rol: prev?.rol || "", admin: !!u.admin, activo: u.activo !== false, creado: prev?.creado || Date.now() };
    delete out.pin; delete out.salt; delete out.cambiarPin; delete out.ejemplo; delete out.pass; delete out._nuevo;
    ui.ocupado = true; ui.uErr = null; render();
    try { await Nube.cuentaGuardar(out.id, usuario, u.pass || null, out.activo); }
    catch (e) { ui.ocupado = false; if (e.message === "sesion") { cerrarPorSesion(); return; } ui.uErr = e.message === "ocupado" ? "Ese usuario ya existe. Elegí otro." : e.message === "permiso" ? "Solo coordinación puede crear o cambiar usuarios." : e.message === "coordinacion" ? COORD_MIN : e.message === "corta" ? `La contraseña tiene que tener al menos ${PASS_MIN} caracteres.` : e.message === "comun" ? PASS_COMUN : e.message === "red" ? "No hay internet. Conectate y probá de nuevo." : "No se pudo guardar. Probá de nuevo."; return; }
    ui.ocupado = false;
    saveStaff(out);
    if (out.id === S.user.id) S.user = out;
    ui.uErr = null;
    if (u.pass) { ui.form = { creado: { nombre: out.nombre, usuario, pass: u.pass } }; openSheet("creado"); }
    else { ui.sheet = null; ui.form = null; toast("Cambios guardados"); }
  },
  async credCompartir() {
    const c = ui.form?.creado; if (!c) return;
    const txt = `Ronda · Gervital\n${location.origin}${location.pathname}\nUsuario: ${c.usuario}\nContraseña: ${c.pass}\nLa primera vez que entres, cambiala en Perfil por una que solo sepas vos.`;
    try { if (navigator.share) { await navigator.share({ text: txt }); return; } } catch (e) { return; }
    try { await navigator.clipboard.writeText(txt); toast("Copiado. Pegalo en WhatsApp."); } catch (e) {}
  },
  async guardarPin() {
    const f = ui.form;
    if ((f.nuevo || "").length < PASS_MIN) { ui.pinErr = `La nueva tiene que tener al menos ${PASS_MIN} caracteres.`; return; }
    if (passDebil(f.nuevo, S.user.usuario)) { ui.pinErr = PASS_COMUN; return; }
    if (DEMO) { ui.sheet = null; ui.form = null; toast("En la demostración no se cambian contraseñas"); return; }
    ui.ocupado = true; ui.pinErr = null; render();
    try { await Nube.cambiarPass(S.user.usuario, f.actual || "", f.nuevo); }
    catch (e) { ui.ocupado = false; ui.pinErr = e.message === "actual" ? "La contraseña actual no es correcta." : e.message === "comun" ? PASS_COMUN : e.message === "corta" ? `La nueva tiene que tener al menos ${PASS_MIN} caracteres.` : e.message === "muchos" ? "Demasiados intentos. Esperá unos minutos." : e.message === "red" ? "No hay internet." : "No se pudo cambiar."; return; }
    ui.ocupado = false; ui.sheet = null; ui.form = null;
    toast("Contraseña cambiada");
  },

  /* Ajustes */
  cfgToggle(d) { saveCfg({ [d.k]: !S.cfg[d.k] }); },
  letra(d) { lsSet("ronda-letra", d.v); aplicarLetra(); },
  cfgStep(d) { const v = Math.min(+d.max, Math.max(+d.min, S.cfg[d.k] + +d.d)); saveCfg({ [d.k]: v }); },
  async pedirNotif() { try { await Notification.requestPermission(); } catch (e) {} render(); },
  probarAlarma(d) { ui.sheet = null; Alarm.probar(d.k); },
  alarmVer() { Alarm.cerrar(); if (S.user) goTab("hoy"); },
  /* Apagar solo calla la alarma: no registra nada */
  alarmSilenciar() { const a = Alarm.activa; Sound.stop(); Alarm.activa = null; if (a && !a.prueba && S.user) toast(a.total === 1 ? "Alarma apagada. La toma sigue pendiente." : "Alarma apagada. Las tomas siguen pendientes."); },
  alarmPosponer() { const a = Alarm.activa; Alarm.posponer(10); if (a && !a.prueba) toast(`La alarma vuelve a sonar a las ${hm(nowMin() + 10)}`); },
  demoHora(d) {
    if (!DEMO) return;
    if (!d.h) { Clock.offsetMin = diaDemo(); }
    else { const real = new Date(); Clock.offsetMin = diaDemo() + mins(d.h) - (real.getHours() * 60 + real.getMinutes()); }
    saveCfg({ demoOffset: Clock.offsetMin - diaDemo() });
    toast(d.h ? `Reloj de demostración: ${d.h}` : "Volviste a la hora real");
  },
  /* La planilla descargada sale del celular: la baja coordinación. Lleva los cambios de cada registro (correcciones, registros quitados, revisiones). */
  exportCSV() {
    if (!esAdmin()) return;
    const H = ui.hf; const hasta = today();
    const desde = H.rango === "hoy" ? hasta : addDays(hasta, -(+H.rango - 1));
    let items = historial(desde, hasta);
    if (H.pid) items = items.filter((x) => x.p.id === H.pid);
    if (H.estado === "conflicto") items = items.filter((x) => x.r?.conflicto?.length);
    else if (H.estado) items = items.filter((x) => x.e === H.estado);
    const rows = [["Fecha", "Hora indicada", "Hora real", "Persona", "Medicamento", "Dosis", "Estado", "Motivo", "Nota", "Registró", "Cambios"]];
    items.sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora)).forEach((x) => {
      const vale = esFinal(x.r); // un registro quitado no aporta hora, motivo ni autor: va todo en «Cambios»
      rows.push([
        x.fecha, x.hora || "", vale ? x.r.horaReal || "" : "", x.p.nombre, x.m?.nombre || "", x.m?.dosis || "", ESTADO_TXT[x.e],
        vale ? x.r.motivo || "" : x.a?.motivo || "", vale ? x.r.nota || "" : "", vale ? staffNombre(x.r.por) : x.a ? staffNombre(x.a.por) : "", cambiosTxt(x.r),
      ]);
    });
    descargar(`historial-medicacion-${desde}-a-${hasta}.csv`, "\uFEFF" + rows.map((r) => r.map(csvCell).join(";")).join("\r\n"), "text/csv;charset=utf-8");
    if (!window.RONDA_ARTIFACT) toast(`Se descargó el historial (${plural(items.length, "fila")})`);
  },
  copiarExport(d, el) {
    const t = ui.form?.exp?.contenido || "";
    const ok = () => toast("Copiado. Pegalo en un archivo o en una planilla.");
    try { navigator.clipboard.writeText(t).then(ok, () => { const ta = $("#expText"); ta && ta.select(); }); } catch (e) { const ta = $("#expText"); ta && ta.select(); }
  },
  /* Alarma con la app cerrada */
  async avisosActivar() {
    ui.nubeErr = null; ui.nubeOcupada = true; render();
    try { await Nube.activarAvisos(); ui.nubeOcupada = false; toast("Listo: la alarma va a sonar aunque la app esté cerrada"); }
    catch (e) { ui.nubeOcupada = false; ui.nubeErr = e.message === "bloqueado" ? "Los avisos quedaron bloqueados. Activalos en los ajustes del celular." : e.message === "cancelado" ? "No se aceptó el permiso. Tocá Activar y elegí Permitir." : "No se pudo activar. Revisá la conexión y probá de nuevo."; }
  },
  avisosNo() { lsSet("ronda-avisos-no", "1"); ui.sheet = null; },
  async avisosDesactivar() { await Nube.desactivarAvisos(); ui.sheet = null; toast("Alarma con la app cerrada desactivada en este celular"); },
  avisosProbar() { Nube.probarAvisos(12).catch(() => {}); ui.pruebaEnviada = true; setTimeout(() => { ui.pruebaEnviada = false; renderSoft(); }, 30000); },

    instalar() { if (deferredInstall) { deferredInstall.prompt(); deferredInstall.userChoice.finally(() => { deferredInstall = null; ui.sheet = null; render(); }); } },

  /* Importar planilla */
  impModelo() {
    const txt = "Nombre;Medicamento;Dosis;Horario;Días;Indicación\r\nElena Rodríguez;Losartán;50 mg;9:00;lun mié vie;Con el desayuno\r\nElena Rodríguez;Metformina;850 mg;9:00 y 13:00;lun mié vie;Con comida\r\nJulio Martínez;Donepecilo;10 mg;13:00;lun a vie;\r\n";
    descargar("planilla-modelo-ronda.csv", "﻿" + txt, "text/csv;charset=utf-8");
  },
  impRevisar() {
    const I = ui.imp; I.err = null;
    const rows = parseCSV(I.texto || "");
    if (!rows.length) { I.err = "No encontramos filas. Elegí un archivo o pegá la planilla."; return; }
    const pv = leerPlanilla(rows);
    if (!pv.filas.length) { I.err = "No pudimos leer ninguna fila. Revisá que tenga las columnas Nombre, Medicamento y Horario."; return; }
    I.preview = pv;
  },
  impVolver() { ui.imp.preview = null; },
  impConfirmar() {
    if (!puedeEditar()) { ui.imp = null; ui.sub = null; return; } // el servidor exige lo mismo
    const pv = ui.imp.preview;
    let nP = 0, nM = 0;
    const byName = new Map(S.personas.map((p) => [sinTildes(p.nombre), p]));
    for (const r of pv.filas) {
      let p = byName.get(sinTildes(r.nombre));
      if (!p) { p = { id: uid("p-"), nombre: r.nombre, dias: r.dias || [1, 2, 3, 4, 5], notas: "", activo: true, creado: Date.now(), desde: today() }; savePersona(p); byName.set(sinTildes(r.nombre), p); nP++; }
      else if (r.dias && !p._tocado) { p = { ...p, dias: [...new Set([...(p.dias || []), ...r.dias])].sort() }; savePersona(p); byName.set(sinTildes(r.nombre), p); }
      const ya = S.meds.find((m) => m.pid === p.id && sinTildes(m.nombre) === sinTildes(r.med) && (m.dosis || "") === r.dosis);
      if (ya) { const { _desdeManana, ...v } = cambiarHoras(ya, [...ya.horas, ...r.horas]); saveMed(v); }
      else { saveMed({ id: uid("m-"), pid: p.id, nombre: r.med, dosis: r.dosis, indicacion: r.indicacion, horas: r.horas, activo: true, creado: Date.now(), desde: today() }); nM++; }
    }
    ui.imp = null; ui.sub = null; goTab("personas");
    toast(`Se importaron ${plural(nP, "persona")} y ${plural(nM, "medicamento")}`);
  },
};

function leerPlanilla(rows) {
  const head = rows[0].map(sinTildes);
  const col = (...keys) => head.findIndex((h) => keys.some((k) => h.includes(k)));
  let iN = col("nombre", "persona", "usuario", "residente"), iM = col("medicamento", "medicacion", "farmaco", "remedio"), iD = col("dosis", "concentracion", "cantidad"), iH = col("horario", "hora"), iDi = col("dia", "asiste"), iI = col("indicacion", "observ", "nota", "como");
  let data = rows.slice(1);
  if (iN < 0 || iM < 0 || iH < 0) { iN = 0; iM = 1; iD = 2; iH = 3; iDi = 4; iI = 5; data = rows; }
  const filas = [], errores = [];
  data.forEach((r, n) => {
    const nombre = (r[iN] || "").trim(), med = (r[iM] || "").trim();
    const horas = [...String(r[iH] || "").matchAll(/(\d{1,2})(?:[:.hH](\d{2}))?/g)].map((m) => normHora(m[0])).filter(Boolean);
    if (!nombre || !med || !horas.length) { if (r.some((c) => c.trim())) errores.push(`fila ${n + (data === rows ? 1 : 2)}`); return; }
    filas.push({ nombre: nombre.replace(/\s+/g, " "), med, dosis: iD >= 0 ? (r[iD] || "").trim() : "", horas: [...new Set(horas)].sort(), dias: iDi >= 0 ? leerDias(r[iDi]) : null, indicacion: iI >= 0 ? (r[iI] || "").trim() : "" });
  });
  const nombres = new Set(filas.map((f) => sinTildes(f.nombre)));
  const existentes = [...nombres].filter((n) => S.personas.some((p) => sinTildes(p.nombre) === n)).length;
  return { filas, errores, personas: [...nombres], meds: filas.length, existentes };
}
function leerDias(txt) {
  const s = sinTildes(txt || "");
  if (!s.trim()) return null;
  if (/todos|lunes a viernes|lun a vie|l a v|l-v/.test(s)) return [1, 2, 3, 4, 5];
  const map = [["lun", 1], ["mar", 2], ["mie", 3], ["jue", 4], ["vie", 5], ["sab", 6]];
  let out = map.filter(([k]) => s.includes(k)).map(([, n]) => n);
  if (!out.length) { const letras = { l: 1, m: 2, x: 3, j: 4, v: 5, s: 6 }; out = [...new Set(s.split(/[^a-z]+/).filter((w) => w.length === 1 && letras[w]).map((w) => letras[w]))]; }
  return out.length ? out.sort() : null;
}

/* ---------- Eventos ---------- */
document.addEventListener("click", async (ev) => {
  lastActivity = Date.now();
  Sound.unlock();
  const el = ev.target.closest("[data-act]");
  if (!el || el.disabled) return;
  const act = el.dataset.act;
  if (!A[act]) return;
  if (act !== "scrim") ev.preventDefault();
  if (act === "scrim" && ev.target !== el) return;
  await conRespuesta(act, el, ev);
});

/* ---------- Respuesta visual a cada acción ----------
   Confirmar muestra el tilde antes de cerrar; las hojas y la ficha salen deslizando;
   «No vino» pliega la tarjeta; las pestañas se deslizan con View Transitions. */
const sinMovimiento = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const EASE = "cubic-bezier(.32,.72,0,1)";
async function conRespuesta(act, el, ev) {
  const quieto = sinMovimiento();
  if (act === "tab" && document.startViewTransition && !quieto && el.dataset.tab !== ui.tab) {
    document.startViewTransition(() => { A.tab(el.dataset, el, ev); render(); });
    return;
  }
  const confirma = act === "darTodasOk" || (act === "ausencia" && el.dataset.ok);
  if (confirma && !quieto) {
    el.classList.add("fb-ok");
    try { navigator.vibrate && navigator.vibrate(30); } catch (e) {}
    await espera(380);
  }
  const habiaHoja = !!ui.sheet, habiaFicha = !!ui.ficha;
  const pidSale = act === "ausencia" && el.dataset.ok ? el.dataset.pid : null;
  await A[act](el.dataset, el, ev);
  if (!quieto) {
    const anims = [];
    const sh = $(".sheet"), sc = $(".scrim");
    if (habiaHoja && !ui.sheet && sh) {
      anims.push(sh.animate([{ transform: "translateY(0)" }, { transform: "translateY(105%)" }], { duration: 240, easing: EASE, fill: "forwards" }).finished);
      if (sc) anims.push(sc.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: "ease", fill: "forwards" }).finished);
    }
    const dr = $(".drawer"), ds = $(".drawer-scrim");
    if (habiaFicha && !ui.ficha && dr) {
      anims.push(dr.animate([{ transform: "none" }, { transform: innerWidth >= 980 ? "translateX(105%)" : "translateY(105%)" }], { duration: 260, easing: EASE, fill: "forwards" }).finished);
      if (ds) anims.push(ds.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: "forwards" }).finished);
    }
    const card = pidSale && document.querySelector(`.pc[data-pid="${pidSale}"]`);
    if (card) {
      const h = card.offsetHeight;
      anims.push(card.animate([{ height: h + "px", opacity: 1, transform: "none", marginTop: getComputedStyle(card).marginTop }, { height: "0px", opacity: 0, transform: "translateX(24px) scale(.98)", marginTop: "0px", paddingTop: "0px", paddingBottom: "0px" }], { duration: 320, easing: EASE, fill: "forwards" }).finished);
    }
    if (anims.length) await Promise.all(anims).catch(() => {});
  }
  render();
}
document.addEventListener("input", (ev) => {
  lastActivity = Date.now();
  const el = ev.target, d = el.dataset;
  if (d.f != null && ui.form) { ui.form[d.f] = el.value; if (["horaReal", "conf", "unir"].includes(d.f) || (el.tagName === "SELECT")) render(); }
  else if (d.fm != null && ui.form?.med) ui.form.med[d.fm] = el.value;
  else if (d.fu != null && ui.form?.u) ui.form.u[d.fu] = el.value;
  else if (d.pf != null) { ui.pf[d.pf] = el.value; render(); }
  else if (d.hf != null) { ui.hf[d.hf] = el.value; render(); }
  else if (d.imp != null) { ui.imp = ui.imp || {}; ui.imp[d.imp] = el.value; }
});
document.addEventListener("submit", async (ev) => {
  const f = ev.target.closest("[data-submit]"); if (!f) return;
  ev.preventDefault(); Sound.unlock();
  const a = f.dataset.submit; if (A[a]) { await A[a](f.dataset, f, ev); render(); }
});
document.addEventListener("change", async (ev) => {
  const el = ev.target;
  if (el.dataset.actChange === "impFile" && el.files[0]) {
    let txt = await el.files[0].text();
    if (/\uFFFD/.test(txt)) { try { txt = new TextDecoder("windows-1252").decode(await el.files[0].arrayBuffer()); } catch (e) {} }
    ui.imp = { texto: txt }; A.impRevisar(); render();
  }
});
/* Rueda de hora: al terminar de deslizar, queda elegida la fila del medio */
const RD_H = 48;
function initRuedas() { document.querySelectorAll(".rd-col").forEach((c) => { const on = c.querySelector(".rd-it.on"); if (on) c.scrollTop = [...c.children].indexOf(on) * RD_H; }); }
function ruedaLeer(c) {
  const its = [...c.children], i = Math.max(0, Math.min(its.length - 1, Math.round(c.scrollTop / RD_H)));
  its.forEach((it, k) => { it.classList.toggle("on", k === i); it.setAttribute("aria-selected", k === i); });
  const r = c.closest(".rueda"), v = (k) => String(r.querySelector(`[data-rd="${k}"] .rd-it.on`)?.dataset.v || 0).padStart(2, "0");
  const m = ui.form?.med; if (!m) return;
  const h = `${v("h")}:${v("m")}`;
  if (h !== m.nuevaHora) { m.nuevaHora = h; m.movio = true; }
  const b = $(".js-hora-btn"); if (b) b.textContent = `${m.sel != null ? "Cambiar a" : "Agregar"} las ${h}`;
}
/* La rueda va de 5 en 5 minutos */
function horaRueda(v) { const [h, mi] = (normHora(v) || "12:00").split(":").map(Number); const r = Math.min(55, Math.round(mi / 5) * 5); return `${pad(h)}:${pad(r)}`; }
const PASS_MIN = 8;
/* Mismo criterio que el servidor: 8 o más, sin reglas de símbolos, y fuera las más fáciles de adivinar. El servidor decide. */
const PASS_AYUDA = "Mínimo 8 caracteres. Sirve una frase corta, con espacios, como «casa verde 42».";
const PASS_COMUN = "Esa contraseña es muy fácil de adivinar. Probá con una frase corta, como «casa verde 42».";
function passDebil(p, usuario) {
  const x = String(p || "").toLowerCase(), u = String(usuario || "").toLowerCase();
  return /^(.)\1+$/.test(x) || "0123456789012345678909876543210987654321".includes(x) || "abcdefghijklmnopqrstuvwxyz".includes(x) || "qwertyuiopasdfghjklñzxcvbnm".includes(x)
    || ["password", "password1", "contraseña", "contrasena", "gervital", "gervital1", "gervital123", "ronda123", "ronda1234", "12341234", "12121212", "admin123", "admin1234", "hola1234"].includes(x)
    || (u.length >= 3 && (x === u || x === u + u || (x.startsWith(u) && x.length <= u.length + 4 && /^[0-9]*$/.test(x.slice(u.length)))));
}
/* En la demostración, si hoy es fin de semana se muestra el lunes (el centro no abre sábado ni domingo) */
function diaDemo() { const wd = new Date().getDay(); return wd === 6 ? 2880 : wd === 0 ? 1440 : 0; }
let rdTimer;
document.addEventListener("scroll", (ev) => {
  const c = ev.target.closest?.(".rd-col"); if (!c) return;
  clearTimeout(rdTimer); rdTimer = setTimeout(() => ruedaLeer(c), 90);
}, { capture: true, passive: true });
document.addEventListener("click", (ev) => { const it = ev.target.closest(".rd-it"); if (!it) return; const c = it.parentNode; c.scrollTo({ top: [...c.children].indexOf(it) * RD_H, behavior: "smooth" }); });
document.addEventListener("keydown", (ev) => {
  const c = ev.target.closest?.(".rd-col"); if (!c || !["ArrowUp", "ArrowDown"].includes(ev.key)) return;
  ev.preventDefault(); c.scrollTop += ev.key === "ArrowDown" ? RD_H : -RD_H; ruedaLeer(c);
});
document.addEventListener("keydown", (ev) => {
  lastActivity = Date.now();
  if (ev.key === "Escape") { if (Alarm.activa) A.alarmSilenciar(); else if (ui.sheet) A.closeSheet(); else if (ui.ficha) ui.ficha = null; else return; render(); }
});
document.addEventListener("scroll", (ev) => { if (ev.target.id === "app") marcoScroll(); }, { capture: true, passive: true });
window.addEventListener("scroll", () => { const t = $(".topbar"); if (t) t.classList.toggle("scrolled", window.scrollY > 4); }, { passive: true });
document.addEventListener("click", (ev) => { if (ev.target.closest("#vista")) Vista.toggle(); });
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferredInstall = e; });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") tick(true); });
window.addEventListener("online", () => { if (!S.user) { render(); return; } Nube.sincronizar().then(() => { if (listo && !ui.sheet && !isTyping()) render(); }); });
window.addEventListener("offline", () => { if (Nube.activa) Nube.estado = "sinred"; if (listo && !ui.sheet && !isTyping()) render(); });

/* ---------- Reloj ---------- */
function tick(force) {
  if (!listo) return;
  // coordinación le quitó el acceso a este usuario: sale y el celular queda sin datos
  if (S.user && staffById(S.user.id)?.activo === false) { cerrarPorSesion("Tu usuario ya no tiene acceso."); return; }
  const m = nowMin();
  $$(".js-hora").forEach((e) => (e.textContent = hm(m)));
  if (S.staff.length) Alarm.check();
  if (Nube.activa && S.user && (force || Date.now() - (Nube.ultima || 0) > 20000)) Nube.sincronizar(); // sin sesión no se baja nada
  if (m !== lastMin || force) { lastMin = m; if (S.user && !ui.sheet) renderSoft(); }
}

/* ---------- Arranque ---------- */
async function start() {
  aplicarLetra();
  Vista.init();
  render();
  await DB.open();
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
  await loadAll();
  if (DEMO) await prepararDemo();
  listo = true;
  lastMin = nowMin();
  history.replaceState(null, "", location.pathname + location.search);
  const sid = lsGet("ronda-sesion");
  if (DEMO) { /* ya entró con la persona de ejemplo */ }
  else if (sid && Nube.activa && staffById(sid) && staffById(sid).activo !== false) iniciarSesion(staffById(sid), true);
  else if (!S.user) Nube.hayCuentas().then((hay) => { if (!hay && !S.user) { ui.modo = "crear"; render(); } }).catch(() => {});
  render();
  if (Nube.activa && S.user) { Nube.sincronizar(); Nube.pideSesion().then((si) => { if (si) cerrarPorSesion(); }).catch(() => {}); }
  setInterval(tick, 10000);
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost") && !window.RONDA_SINGLE) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}
/* Demostración: datos de ejemplo en una base aparte, con una persona del equipo ya dentro */
async function prepararDemo() {
  Clock.offsetMin = diaDemo() + (S.cfg.demoOffset || 0);
  if (!S.staff.length) {
    await cargarEjemplo("u-lucia");
    for (const [id, usuario, admin] of [["u-lucia", "lucia", true], ["u-martin", "martin", false], ["u-sofia", "sofia", false]]) { const u = staffById(id); if (u) { saveStaff({ ...u, usuario, admin }); } }
    await loadAll();
    /* La copia para evaluación abre a las 09:00, con una ronda actual a la vista, sea la hora que sea */
    if (EVAL) { const real = new Date(); Clock.offsetMin = diaDemo() + 540 - (real.getHours() * 60 + real.getMinutes()); saveCfg({ demoOffset: Clock.offsetMin - diaDemo() }); }
  }
  iniciarSesion(staffById(DEMO_ROL === "cuidadora" ? "u-martin" : "u-lucia") || S.staff[0], true);
}
start();
