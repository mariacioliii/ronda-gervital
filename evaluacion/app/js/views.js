/* Ronda · Gervital — pantallas */
"use strict";

const TABS = [
  { id: "hoy", t: "Hoy", i: "clock" },
  { id: "personas", t: "Personas", i: "personas" },
  { id: "historial", t: "Historial", i: "historial" },
];

const durTxt = (m) => { m = Math.abs(Math.round(m)); if (m < 60) return `${m} min`; const h = Math.floor(m / 60), r = m % 60; return r ? `${h} h ${r} min` : `${h} h`; };
const medTxt = (m) => `${esc(m.nombre)}${m.dosis ? ` <span>${esc(m.dosis)}</span>` : ""}`;

/* ---------- Carga ---------- */
function vSplash() { return `<div class="splash">${MARK}</div>`; }

/* ---------- Entrada ---------- */
/* Siempre es Gervital. Cada persona entra con el usuario y la contraseña que le dio coordinación.
   Solo la primerísima vez (cuando todavía no hay ninguna cuenta) se crea la de coordinación. */
function vGate(body) {
  return `<div class="gate2"><div class="g-top"><img src="${LOGO_BLANCO}" alt="Gervital"><b class="g-nombre">Ronda</b></div><div class="g-card">${body}</div></div>`;
}
function vSetup() {
  const f = ui.form || {};
  return vGate(`
    <h1>Crear la cuenta de coordinación</h1>
    <p class="g-sub">Se hace una sola vez.</p>
    <label class="fld"><input type="text" data-f="nombre" value="${esc(f.nombre || "")}" autocomplete="name" placeholder=" "><span>Tu nombre</span></label>
    <label class="fld"><input type="text" data-f="usuario" value="${esc(f.usuario || "")}" autocapitalize="off" autocomplete="username" spellcheck="false" placeholder=" "><span>Usuario</span></label>
    <label class="fld"><input type="${ui.ver ? "text" : "password"}" data-f="pass" value="${esc(f.pass || "")}" autocomplete="new-password" placeholder=" "><span>Contraseña</span><button type="button" class="ojo" data-act="verPass" aria-label="${ui.ver ? "Ocultar" : "Mostrar"} contraseña" aria-pressed="${!!ui.ver}">${ic("eye", "s")}</button></label>
    ${ui.loginErr ? `<p class="err" role="alert">${esc(ui.loginErr)}</p>` : ""}
    <button class="btn block big" data-act="crearAdmin" ${ui.ocupado ? "disabled" : ""}>${ui.ocupado ? "Creando…" : "Crear y entrar"}</button>`);
}
function vLogin() {
  const f = ui.form || {};
  return vGate(`
    <h1>Hola</h1>
    <p class="g-sub">Entrá con tu usuario.</p>
    ${ui.loginMsg ? `<p class="g-msg">${esc(ui.loginMsg)}</p>` : ""}
    <form data-submit="entrar" autocomplete="on">
    <label class="fld"><input type="text" name="username" data-f="usuario" value="${esc(f.usuario || "")}" autocapitalize="off" autocomplete="username" spellcheck="false" placeholder=" "><span>Usuario</span></label>
    <label class="fld"><input type="${ui.ver ? "text" : "password"}" name="password" data-f="pass" value="${esc(f.pass || "")}" autocomplete="current-password" placeholder=" "><span>Contraseña</span><button type="button" class="ojo" data-act="verPass" aria-label="${ui.ver ? "Ocultar" : "Mostrar"} contraseña" aria-pressed="${!!ui.ver}">${ic("eye", "s")}</button></label>
    ${ui.loginErr ? `<p class="err" role="alert">${esc(ui.loginErr)}</p>` : ""}
    <button type="submit" class="btn block big" ${ui.ocupado ? "disabled" : ""}>${ui.ocupado ? "Entrando…" : "Entrar"}</button>
    </form>
    <p class="g-foot">${window.RONDA_PRUEBA ? "<b>Ronda · Prueba.</b> Entorno de prueba con datos ficticios." : "¿No tenés usuario? Pedíselo a coordinación."}</p>
    <p class="g-foot g-sin">Mientras nadie entre, este celular no avisa las rondas.</p>`);
}

/* ---------- Estructura con navegación ---------- */
function vShell(content) {
  const pend = contarPendientes();
  const bump = typeof vShell.prev === "number" && pend !== vShell.prev; vShell.prev = pend;
  const tabs = [...TABS, { id: "mas", t: "Yo", i: "user" }];
  const tabBtn = (t, cls) => `<button class="${cls}" data-act="tab" data-tab="${t.id}" aria-label="${t.id === "mas" ? "Perfil" : t.t}${t.id === "hoy" && pend ? `, ${pend} pendientes` : ""}" ${ui.tab === t.id && !ui.sub ? 'aria-current="page"' : ""}>`;
  const demo = Clock.offsetMin !== 0;
  return `
  <div class="shell ${ui.sub === "persona" ? "editando" : ""}">
    <aside class="side">
      ${marca("Gervital")}
      <nav aria-label="Secciones">${tabs.map((t) => `${tabBtn(t, "nav")}${t.id === "mas" ? avatar(S.user, "xs") : ic(t.i)}${t.id === "mas" ? "Perfil" : t.t}${t.id === "hoy" && pend ? `<span class="badge ${bump ? "bump" : ""}">${pend}</span>` : ""}</button>`).join("")}</nav>
      <div class="grow"></div>
      <div class="reloj js-reloj ${demo ? "demo" : ""}"><span class="js-hora">${nowHM()}</span></div>
    </aside>
    <div class="wrap">
      <main class="page ${ui.tab === "hoy" && !ui.sub ? "" : "narrow"}" id="main">${vDemoBar()}${content}</main>
    </div>
    <nav class="tabs" aria-label="Secciones">${[...TABS, { id: "mas", t: "Perfil", i: "user" }].map((t) => `${tabBtn(t, "tab")}<span class="ico">${ic(t.i)}${t.id === "hoy" && pend ? `<span class="badge ${bump ? "bump" : ""}">${pend}</span>` : ""}</span>${t.t}</button>`).join("")}</nav>
  </div>`;
}
/* Selector de hora en rueda (24 h, minutos de 5 en 5), como en las apps de alarma */
function vRueda(val) {
  const [h, m] = (normHora(val) || "12:00").split(":").map(Number);
  const mm = (Math.round(m / 5) * 5) % 60;
  const col = (n, step, sel, k, lab) => `<div class="rd-col" data-rd="${k}" tabindex="0" role="listbox" aria-label="${lab}">${Array.from({ length: n / step }, (_, i) => i * step).map((v) => `<div class="rd-it ${v === sel ? "on" : ""}" role="option" aria-selected="${v === sel}" data-v="${v}">${String(v).padStart(2, "0")}</div>`).join("")}</div>`;
  return `<div class="rueda num"><div class="rd-sel" aria-hidden="true"></div>${col(24, 1, h, "h", "Hora")}<span class="rd-dos" aria-hidden="true">:</span>${col(60, 5, mm, "m", "Minutos")}</div>`;
}
/* Perfil arriba a la derecha, como en las apps del celular */
function vPerfilBtn() { return `<button class="perfil-btn" data-act="tab" data-tab="mas" aria-label="Perfil">${avatar(S.user, "sm")}</button>`; }
function contarPendientes() {
  const rs = rondasDe(today()); const m = nowMin();
  return rs.filter((r) => mins(r.hora) <= m).reduce((n, r) => n + r.items.filter((t) => { const e = estado(t); return e === "pendiente" || e === "atrasada" || e === "pospuesta"; }).length, 0);
}

/* ---------- HOY ---------- */
/* Patrón de las apps de medicación y de las planillas de enfermería:
   una lista de tomas ordenada por urgencia (atrasadas, ahora, más tarde, dadas)
   y un botón grande "Dar" en cada una. */
const PEND = ["pendiente", "pospuesta", "atrasada"];
function abiertaT(t) { const e = estado(t); return abierta(e) || e === "sinreg"; }

function vHoy() {
  const iso = today();
  if (!S.personas.some((p) => p.activo !== false)) return vSinPersonas();
  const rondas = rondasDe(iso);
  const min = nowMin();
  const top = `<header class="hoy-top"><div class="grow"><p class="fecha">${esc(fechaLarga(iso))}</p><h1>Hola, ${esc(primerNombre(S.user.nombre))}</h1></div></header>`;
  if (!rondas.length) return `<div class="hoy">${top}${vReloj()}<div class="vacio">${ILU.libre()}<h3>Hoy no hay medicación</h3><p>Ninguna de las personas que vienen hoy tiene tomas. Las rondas aparecen solas según los horarios de cada una.</p></div>${vNoVinieron(iso)}</div>`;
  return vHoyAgenda(rondas, min, top + vReloj() + vSync() + vHero(rondas, min), iso);
}

/* El reloj del celular no coincide con la hora de Uruguay (zona horaria mal puesta, o fecha y hora cambiadas a mano).
   Ronda arma las rondas y las alarmas con ese reloj, así que lo dice arriba de Hoy hasta que se corrija. */
function vReloj() {
  const d = desfaseReloj(); if (Math.abs(d) < 3) return "";
  return `<div class="sync-bar" role="status">${ic("alert", "s")}<span class="grow"><b>La hora de este celular está ${d > 0 ? "adelantada" : "atrasada"} ${durTxt(d)}</b>
    <small>Este celular marca las ${nowHM()} y en Uruguay son las ${hm(((nowMin() - d) % 1440 + 1440) % 1440)}. Las rondas, las alarmas y la hora de los registros quedan corridas. En los ajustes del celular, activá la fecha y hora automáticas y la zona horaria de Uruguay.</small></span></div>`;
}

/* Datos sin actualizar: si este celular no pudo hablar con el servidor, lo dice arriba de Hoy, con la hora de los datos que muestra
   y cuántos registros propios faltan enviar. Cuando todo está al día no se muestra nada. */
function vSync() {
  if (!Nube.activa || Nube.estado === "ok" || Nube.estado === "subiendo" || Nube.estado === "off" && navigator.onLine !== false) return "";
  const n = [...Nube.pendientes()].filter((k) => k.startsWith("registros|") || k.startsWith("ausencias|")).length;
  const cuando = Nube.ultima ? (isoDate(new Date(Nube.ultima)) === today() ? `las ${hmDe(Nube.ultima)}` : `el ${tsTexto(Nube.ultima)}`) : "";
  const sinred = Nube.estado === "sinred" || navigator.onLine === false;
  return `<div class="sync-bar" role="status">${ic("alert", "s")}<span class="grow"><b>${sinred ? "Sin conexión" : "No se pudo actualizar"}</b>
    <small>${cuando ? `Estás viendo los datos de ${cuando}. ` : ""}Otro celular puede haber registrado tomas o cambiado horarios.${n ? ` ${n === 1 ? "Tenés 1 registro sin enviar" : `Tenés ${n} registros sin enviar`}: ${n === 1 ? "queda guardado" : "quedan guardados"} en este celular y ${n === 1 ? "se envía" : "se envían"} al volver la conexión.` : ""}</small></span>
    <button data-act="sincronizarYa" ${ui.sincronizando ? "disabled" : ""}>${ui.sincronizando ? "Probando…" : "Reintentar"}</button></div>`;
}
/* La demostración se ve siempre como demostración: franja arriba en todas las pantallas */
function vDemoBar() {
  if (window.RONDA_PRUEBA && !DEMO) return `<div class="demo-bar" role="status"><span class="grow"><b>Entorno de prueba</b> · datos ficticios</span></div>`;
  if (!DEMO) return "";
  return `<div class="demo-bar" role="status"><span class="grow"><b>Demostración</b> · ${DEMO_ROL === "cuidadora" ? "cuidadora" : "coordinación"} · datos de ejemplo${S.cfg.demoOffset ? ` · reloj en ${nowHM()}` : ""}</span><button data-act="demoSalir">Salir</button></div>`;
}
/* Tomas con dos registros distintos (dos celulares sin verse): se avisa arriba de Hoy hasta que alguien las revise */
function vConflictos() {
  const todos = enConflicto(); if (!todos.length) return "";
  const dobles = todos.filter(dobleDada).length, n = todos.length - dobles;
  const fila = (titulo, bajada) => `<button class="revisar" data-act="verConflictos">${ic("alert", "s")}<span class="grow"><b>${titulo}</b><small>${bajada}</small></span>${ic("chevR", "s")}</button>`;
  return (dobles ? fila(dobles === 1 ? "Posible doble toma" : `${dobles} posibles dobles tomas`, esAdmin() ? "Falta tu revisión como coordinación" : "Avisá a coordinación. Queda abierto hasta que lo revise.") : "")
    + (n ? fila(n === 1 ? "Una toma tiene dos registros distintos" : `${n} tomas tienen dos registros distintos`, "Tocá para revisar cuál se conserva") : "");
}
/* Quién está registrando: en un celular compartido puede haber quedado abierta la sesión de otra persona */
function vQuien() { return DEMO || !S.user ? "" : `<p class="quien-reg">Registra <b>${esc(S.user.nombre)}</b><button class="link small" data-act="logout">No soy yo</button></p>`; }
/* Una ronda está atrasada cuando alguna de sus tomas pasó el margen (30 min por defecto) */
const rondaTarde = (r) => r.items.some((t) => { const e = estado(t); return e === "atrasada" || e === "sinreg"; });
/* Si hoy cambiaron el horario de un remedio que ya se dio, se avisa para no darlo dos veces */
function yaDadaHoy(t) {
  if (t.fecha !== today()) return null;
  const horas = horasEl(t.m, t.fecha), nombre = sinTildes(t.m.nombre);
  for (const r of S.reg.values()) {
    if (r.fecha !== t.fecha || r.id === t.id || r.estado !== "dada" || r.pid !== t.p.id) continue;
    /* el mismo remedio a una hora que hoy ya no está en su horario, o el mismo remedio cargado de nuevo (lo quitaron y lo volvieron a agregar) */
    if (r.medId === t.m.id ? !horas.includes(r.hora) : sinTildes(r.medNombre || "") === nombre && !S.meds.some((m) => m.id === r.medId && m.activo !== false)) return r;
  }
  return null;
}

/* Tarjeta de arriba: solo la próxima ronda, la hora y quién toma */
/* Tres cápsulas que flotan. La fase sigue el reloj para que no salten cuando la pantalla se redibuja. */
function vCapsulas() {
  const t = -((Date.now() / 1000) % 60).toFixed(2);
  const cap = (n) => `<span class="cw w${n}"><i class="cap"><b></b><b></b></i></span>`;
  return `<span class="prox-anim" aria-hidden="true" style="--t:${t}s">${cap(1)}${cap(2)}${cap(3)}</span>`;
}

/* Estado de una ronda, igual en la tarjeta de arriba, en la fila, en la alarma y en los avisos:
   próxima (todavía no es la hora) · actual (llegó la hora) · atrasada (pasó el tiempo configurado en «Alarmas y tiempos» con tomas sin registrar).
   No hay ventana previa: antes de la hora la app no dice «ahora». El tiempo de atraso es un ajuste del centro, a validar con coordinación. */
function estadoRonda(r, min = nowMin()) {
  const vis = r.items.filter((t) => estado(t) !== "ausente");
  if (!vis.some(abiertaT)) return "ok";
  if (rondaTarde(r)) return "atrasada";
  return mins(r.hora) <= min ? "actual" : "proxima";
}
const RONDA_TXT = { proxima: "Próxima ronda", actual: "Ronda actual", atrasada: "Ronda atrasada" };
function vHero(rondas, min) {
  const con = rondas.map((r) => ({ r, e: estadoRonda(r, min) })).filter((x) => x.e !== "ok");
  const x = con.find((y) => y.e === "atrasada") || con.find((y) => y.e === "actual") || con.find((y) => y.e === "proxima");
  if (!x) return `<div class="prox-card listo"><span class="prox-ilu">${ILU.listo("oscuro")}</span><span class="prox-k">Hoy</span><b class="prox-t">Todo registrado</b><span class="prox-n">No quedan tomas sin registrar.</span></div>`;
  const r = x.r, tarde = x.e === "atrasada";
  const nombres = [...new Set(r.items.filter((t) => estado(t) !== "ausente" && abiertaT(t)).map((t) => primerNombre(t.p.nombre)))];
  const quien = nombres.length > 1 ? nombres.slice(0, -1).join(", ") + " y " + nombres[nombres.length - 1] : nombres[0] || "";
  const hace = tarde && mins(r.hora) < min ? `hace ${durTxt(min - mins(r.hora))}` : x.e === "proxima" ? `en ${durTxt(mins(r.hora) - min)}` : "";
  return `<button class="prox-card ${tarde ? "tarde" : x.e === "proxima" ? "proxima" : ""}" data-act="irRonda" data-h="${r.hora}" aria-label="${RONDA_TXT[x.e]}, ${r.hora}${hace ? ", " + hace : ""}. ${esc(quien)}">
    ${tarde ? "" : vCapsulas()}
    <span class="prox-k">${tarde ? ic("alert", "s") : ""}${RONDA_TXT[x.e]}</span>
    <span class="prox-fila"><b class="prox-t num">${r.hora}</b>${tarde && hace ? `<span class="prox-hace">${hace}</span>` : ""}</span>
    <span class="prox-n">${esc(quien)}</span>
  </button>`;
}

/* Agenda por horario: cada ronda es un bloque; la de ahora y las atrasadas abiertas.
   Dentro de la ronda, una tarjeta por persona con toda su medicación y las tres acciones a la vista. */
function vHoyAgenda(rondas, min, top, iso) {
  let h = top;
  h += `<div class="agenda">${rondas.map((r, ri) => {
    const vis = r.items.filter((t) => estado(t) !== "ausente");
    const abiertas = vis.filter(abiertaT);
    const hechas = vis.length - abiertas.length;
    const er = estadoRonda(r, min);
    const st = er === "ok" ? "ok" : er === "atrasada" ? "bad" : er === "actual" ? "now" : "prox";
    const def = st === "now" || st === "bad"; const abierta = ui.ag && r.hora in ui.ag ? ui.ag[r.hora] : def;
    const noT = vis.filter((t) => estado(t) === "nodada").length;
    const est = st === "ok" ? (noT ? `${noT === 1 ? "1 no dada" : noT + " no dadas"}` : `${ic("check", "s")} Todo registrado`) : st === "bad" ? "Ronda atrasada" : st === "now" ? "Ronda actual" : `Próxima · en ${durTxt(mins(r.hora) - min)}`;
    const resto = st === "ok" ? plural(hechas, "toma") : abiertas.length === vis.length ? `${plural(vis.length, "toma pendiente", "tomas pendientes")}` : `${hechas} de ${vis.length} · ${abiertas.length === 1 ? "falta 1" : `faltan ${abiertas.length}`}`;
    return `<section class="ag ${st} ${st === "ok" && noT ? "conno" : ""} ${abierta ? "open" : ""}" style="--i:${ri}" data-ronda="${r.hora}">
      <button class="ag-h" data-act="verRonda" data-h="${r.hora}" data-def="${def ? 1 : ""}" aria-expanded="${abierta}">
        <b class="ag-hora num">${r.hora}</b>
        <span class="ag-est"><span class="ag-tx">${est}</span><span class="ag-n num">${resto}</span></span>
        <span class="ag-chev">${ic("chevD", "s")}</span>
      </button>
      ${abierta ? `<div class="pcs">${agrupar(vis).map((g, i) => vPaciente(g, st, i)).join("")}</div>` : ""}
    </section>`;
  }).join("")}</div>`;
  return `<div class="hoy">${h}${vInvitaAvisos()}${vNoVinieron(iso)}</div>`.replace('<div class="agenda">', vConflictos() + '<div class="agenda">');
}

/* Tarjeta de una persona en una ronda: quién es, qué toma y las acciones Otra · No vino · Se la di (a la derecha) */
function vPaciente(g, st, i) {
  const p = g.p;
  const pend = g.tomas.filter(abiertaT);
  const antes = S.cfg.antes ?? 15;
  const temprano = st === "prox" && mins(g.tomas[0].hora) - nowMin() > antes;
  const prev = st === "bad" || pend.some((t) => estado(t) === "sinreg");
  const ids = pend.map((t) => t.id).join(",");
  const recien = ui.recien && g.tomas.some((t) => ui.recien.includes(t.id));
  const meds = g.tomas.map((t) => {
    const e = estado(t);
    let tag = "";
    if (e === "sinreg") tag = `<span class="tg bad">Sin registrar</span>`;
    else if (e === "atrasada") tag = `<span class="tg bad">Hace ${durTxt(minutosTarde(t))}</span>`;
    else if (e === "pospuesta") tag = `<span class="tg warn">Recordatorio ${esc(t.r.posp)}</span>`;
    if (fueQuitado(t.r)) tag += vQuitado(t.r);
    const ya = abiertaT(t) ? yaDadaHoy(t) : null;
    if (ya) tag += `<span class="tg warn">Hoy ya figura dada a las ${esc(ya.horaReal || ya.hora)}</span>`;
    const hecho = e === "dada" || e === "nodada";
    const conf = !!t.r?.conflicto?.length;
    const fin = hecho ? `<span class="md-st ${e}">${ic(e === "dada" ? "check" : "nodio", "s")}${e === "dada" ? "Dada " + esc(t.r?.horaReal || "") : "No dada"} · ${esc(primerNombre(staffNombre(t.r?.por)))}${t.r?.ediciones?.length ? " · corregida" : ""}</span>${Nube.estado !== "ok" && Nube.sinEnviar("registros", t.id) ? `<span class="tg warn">Sin enviar</span>` : ""}${conf ? `<span class="tg bad">${dobleDada(t.r) ? "Posible doble toma" : "Dos registros"}</span>` : t.r?.revision?.resultado === "dos" ? `<span class="tg bad">Dos tomas registradas</span>` : ""}<span class="md-edit">${conf ? (dobleDada(t.r) && !esAdmin() ? "Ver" : "Revisar") : "Corregir"}</span>` : tag;
    const cuerpo = `<span class="md-b"><span class="md-n"><b>${esc(t.m.nombre)}</b>${t.m.dosis ? ` <span>${esc(t.m.dosis)}</span>` : ""}</span>${t.m.indicacion ? `<span class="md-i">${esc(t.m.indicacion)}</span>` : ""}${fin ? `<span class="md-f">${fin}</span>` : ""}</span>`;
    /* Un remedio registrado se toca para corregirlo. Uno pendiente solo se toca cuando hay varios (para registrar ese solo);
       si es el único, las acciones son los tres botones de abajo. Nunca queda registrado sin confirmar. */
    if (hecho) return `<li class="hecho ${e}"><button class="md" data-act="sheet" data-s="editreg" data-id="${t.id}">${cuerpo}</button></li>`;
    if (pend.length > 1 && !temprano) return `<li><button class="md" data-act="sheet" data-s="otra" data-id="${t.id}" data-ids="${t.id}" aria-label="${esc(t.m.nombre)}: registrar solo este">${cuerpo}<span class="md-go" aria-hidden="true">${ic("chevR", "s")}</span></button></li>`;
    return `<li><div class="md">${cuerpo}</div></li>`;
  }).join("");
  const nota = p.notas ? `<span class="pc-nota">${esc(p.notas)}</span>` : "";
  const acts = !pend.length ? "" : temprano
    ? `<div class="pc-acts"><button class="a2" data-act="ausencia" data-pid="${p.id}">No vino</button><span class="pc-hint">Se registra desde las ${hm(mins(g.tomas[0].hora) - antes)}</span></div>`
    : `<div class="pc-acts">
        <button class="a2" data-act="sheet" data-s="otra" data-id="${pend[0].id}" data-ids="${ids}">Otra opción</button>
        <button class="a2" data-act="ausencia" data-pid="${p.id}">No vino</button>
        <button class="a-dar" data-act="darTodas" data-ids="${ids}" ${prev ? 'data-prev="1"' : ""}>${ic("check", "s")}${pend.length > 1 ? `Se las di · ${pend.length}` : "Se la di"}</button>
      </div>`;
  const algunaNo = g.tomas.some((t) => estado(t) === "nodada");
  const tono = !pend.length ? (algunaNo ? "nolatomo" : "lista") : temprano ? "pend falta" : prev || pend.some((t) => estado(t) === "atrasada") ? "tarde" : "pend";
  return `<article class="pc ${tono} ${recien ? "recien" : ""}" data-pid="${p.id}" style="--i:${i}">
    <button class="pc-who" data-act="ficha" data-pid="${p.id}">${avatar(p)}<span class="pc-nm"><b>${esc(p.nombre)}</b>${nota}</span>${pend.length ? `<span class="pc-tag">${tono === "tarde" ? "Atrasada" : temprano ? `A las ${esc(g.tomas[0].hora)}` : "Pendiente"}</span>` : ""}${!pend.length ? (algunaNo ? `<span class="pc-tag no">No la tomó</span>` : `<span class="pc-ok" aria-label="Lista">${ic("check", "s")}</span>`) : ""}</button>
    <ul class="pc-meds">${meds}</ul>
    ${acts}
  </article>`;
}

/* Registro quitado: quién lo quitó, cuándo, por qué y qué decía. Quitar un registro no dice qué pasó con la medicación,
   así que el texto lo aclara y manda a preguntar antes de registrar de nuevo. Mismo bloque en la tarjeta, al confirmar y en el historial. */
function vQuitado(r) {
  const q = r.quitado, quien = primerNombre(staffNombre(q.por));
  const cuando = q.ts ? (isoDate(new Date(q.ts)) === today() ? ` a las ${hmDe(q.ts)}` : ` el ${tsTexto(q.ts)}`) : "";
  const autor = q.antes?.por && q.antes.por !== q.por ? `, de ${primerNombre(staffNombre(q.antes.por))}` : "";
  return `<span class="quitado"><b>Registro quitado.</b> Ronda no sabe si la medicación se dio: confirmalo con ${esc(quien)} antes de registrar. Lo quitó ${esc(quien)}${esc(cuando)}${q.motivo ? ` (${esc(q.motivo.toLowerCase())})` : ""}. Decía «${esc(vHuella(q.antes))}»${esc(autor)}.</span>`;
}
/* Avisos de una toma al momento de confirmarla: ya figura dada hoy con otro horario, o tuvo un registro que se quitó */
function vAvisosToma(x) {
  const ya = yaDadaHoy(x);
  return `${ya ? ` <span class="tg warn">Hoy ya figura dada a las ${esc(ya.horaReal || ya.hora)}</span>` : ""}${fueQuitado(x.r) ? vQuitado(x.r) : ""}`;
}
const vListaTomas = (Ts) => `<ul class="conf-l">${Ts.map((x) => `<li><b>${esc(x.m.nombre)}</b>${x.m.dosis ? ` ${esc(x.m.dosis)}` : ""}${vAvisosToma(x)}</li>`).join("")}</ul>`;

function vInvitaAvisos() {
  if (window.RONDA_NATIVA) return "";
  if (![...S.reg.values()].some((r) => r.por === S.user.id)) return "";
  if (!Nube.pushPosible || lsGet("ronda-avisos-no") || (lsGet("ronda-avisos") && Notification.permission === "granted")) return "";
  if (esIOS() && !instalada()) return "";
  return `<button class="invita" data-act="sheet" data-s="avisos">${ic("bell")}<b class="grow">Activar la alarma con la app cerrada</b>${ic("chevR", "s")}</button>`;
}

function agrupar(tomas) {
  const m = new Map();
  for (const t of tomas) { if (!m.has(t.p.id)) m.set(t.p.id, { p: t.p, tomas: [] }); m.get(t.p.id).tomas.push(t); }
  return [...m.values()];
}

/* Quienes avisaron que no vienen hoy: se puede deshacer */
function vNoVinieron(iso) {
  const no = S.personas.filter((p) => asisteEl(p, iso) && ausente(iso, p.id));
  if (!no.length) return "";
  return `<div class="sec-t"><h3>No vinieron</h3><span>${no.length}</span></div>
    <div class="tomas">${no.map((p) => `<div class="tm">${avatar(p, "sm")}<span class="grow tx"><b>${esc(p.nombre)}</b></span><button class="mini" data-act="ausencia" data-pid="${p.id}">Corregir: sí vino</button></div>`).join("")}</div>`;
}

function vSinPersonas() {
  const cuid = S.staff.filter((u) => u.id !== S.user.id && u.activo !== false).length;
  return `<div class="hoy"><header class="hoy-top"><div class="grow"><p class="fecha">${esc(fechaLarga(today()))}</p><h1>Hola, ${esc(primerNombre(S.user.nombre))}</h1></div></header>
    ${esAdmin() ? `<h2 class="h2" style="margin:8px 0 14px">Empecemos</h2>
    <div class="pasos">
      <button class="paso" data-act="nuevaPersona"><span class="n">1</span><span class="grow"><b>Agregar personas</b><small>Y su medicación con horario</small></span>${ic("chevR", "s")}</button>
      <button class="paso" data-act="sub" data-sub="equipo"><span class="n ${cuid ? "ok" : ""}">${cuid ? ic("check", "s") : "2"}</span><span class="grow"><b>Crear usuarios del equipo</b><small>${cuid ? plural(cuid, "usuario creado", "usuarios creados") : "Usuario y contraseña para cada una"}</small></span>${ic("chevR", "s")}</button>
    </div>` : `<div class="vacio">${ILU.personas()}<h3>Todavía no hay personas cargadas</h3><p>Pedile a coordinación que las agregue.</p></div>`}</div>`;
}

/* ---------- PERSONAS ---------- */
/* También responde "¿quién viene cada día?": las pastillas de días filtran la lista. */
function vPersonas() {
  const F = ui.pf;
  const q = sinTildes(F.q || "");
  const act = S.personas.filter((p) => p.activo !== false), ina = S.personas.filter((p) => p.activo === false);
  const usaSab = act.some((p) => (p.dias || []).includes(6));
  const dias = DIAS.filter((d) => d.n <= (usaSab ? 6 : 5));
  const hoyN = weekday(today());
  const dia = F.act ? F.dia : null;
  let lista = (F.act ? act : ina).filter((p) => !q || sinTildes(p.nombre).includes(q));
  if (dia) lista = lista.filter((p) => (p.dias || []).includes(dia));
  const horasDe = (p) => [...new Set(medsDe(p.id).flatMap((m) => m.horas))].sort();
  const resumenDia = dia ? (() => {
    const conMed = lista.filter((p) => medsDe(p.id).length);
    const hs = [...new Set(conMed.flatMap(horasDe))].sort();
    return `<p class="muted small" style="margin:0 0 12px">${DIA_NOMBRE[dia]}: ${plural(lista.length, "persona")}${hs.length ? ` · rondas a las ${hs.join(", ")}` : ""}</p>`;
  })() : "";
  return `
    <div class="pagehead"><div><h1 class="h1">Personas</h1>${F.act ? "" : "<p>Dadas de baja</p>"}</div><div class="sp"></div>${F.act ? (puedeEditar() ? `<button class="btn" data-act="nuevaPersona">${ic("plus")} Nueva</button>` : "") : `<button class="btn line" data-act="pfAct" data-v="1">${ic("chevL", "s")} Volver</button>`}</div>
    <div class="search">${ic("search")}<input type="search" placeholder="Buscar por nombre" data-pf="q" value="${esc(F.q || "")}" aria-label="Buscar persona"></div>
    ${F.act ? `<div class="dpills" role="group" aria-label="Qué día vienen"><button data-act="pfDia" data-n="" aria-pressed="${!dia}">Todas</button>${dias.map((d) => `<button data-act="pfDia" data-n="${d.n}" aria-pressed="${dia === d.n}">${d.k}${d.n === hoyN ? "<i>hoy</i>" : ""}</button>`).join("")}</div>${resumenDia}` : ""}
    ${lista.length ? `<div class="list">${lista.map((p) => {
      const ms = medsDe(p.id);
      const hs = horasDe(p);
      return `<button class="li" data-act="ficha" data-pid="${p.id}">${avatar(p)}<span class="grow"><span class="t">${esc(p.nombre)}</span><span class="d" style="display:block">${esc(diasTexto(p.dias))}</span><span class="d" style="display:block">${ms.length ? `${plural(ms.length, "medicamento")} · ${hs.join(", ")}` : "Sin medicación cargada"}</span></span>${ic("chevR", "s chev")}</button>`;
    }).join("")}</div>` : `<div class="empty">${q ? ILU.buscar() : ILU.personas()}<h3>${q ? "No encontramos a nadie con ese nombre" : !F.act ? "No hay personas dadas de baja" : dia ? `El ${DIA_NOMBRE[dia].toLowerCase()} no viene nadie` : "Todavía no hay personas"}</h3>${q ? `<button class="btn line" data-act="limpiarBusqueda">Borrar la búsqueda</button>` : ""}${F.act && !q && !dia ? `<p>Agregá a la primera o importá la planilla.</p><button class="btn sec" data-act="sub" data-sub="importar">${ic("sheet")} Importar planilla</button>` : ""}</div>`}
    ${F.act && ina.length ? `<button class="link small" style="margin-top:18px" data-act="pfAct" data-v="0">Ver dadas de baja (${ina.length})</button>` : ""}`;
}

/* Ficha breve (panel lateral) */
function vFicha() {
  const p = persona(ui.ficha);
  if (!p) return "";
  const iso = today();
  const ms = medsDe(p.id);
  const viene = asisteEl(p, iso);
  const aus = ausente(iso, p.id);
  const ult = [...S.reg.values()].filter((r) => r.pid === p.id && (r.estado === "dada" || r.estado === "nodada")).sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora)).slice(0, 5);
  return `<div class="drawer-scrim" data-act="closeFicha"></div>
  <aside class="drawer" role="dialog" aria-modal="true" tabindex="-1" aria-label="Ficha de ${esc(p.nombre)}">
    <div class="grab"></div>
    <div class="dh">${avatar(p, "lg")}<div class="grow"><h2 class="h2">${esc(p.nombre)}</h2><div class="muted small">${esc(diasTexto(p.dias))}</div>
      <div style="margin-top:6px">${p.activo === false ? '<span class="st ausente">Dada de baja</span>' : !viene ? '<span class="st ausente">Hoy no viene</span>' : aus ? '<span class="st ausente">Hoy no vino</span>' : '<span class="st dada">Hoy viene</span>'}</div></div>
      <button class="iconbtn close" data-act="closeFicha" aria-label="Cerrar">${ic("x")}</button></div>
    <div class="db">
      ${p.notas ? `<div class="kv"><span>A tener en cuenta</span><div>${esc(p.notas)}</div></div>` : ""}
      <div class="kv"><span>Medicación</span>${ms.length ? ms.map((m) => `<div class="dmed"><div class="grow"><b>${esc(m.nombre)}</b> <span class="muted">${esc(m.dosis || "")}</span>${m.indicacion ? `<div class="faint small">${esc(m.indicacion)}</div>` : ""}</div><div class="num" style="font-weight:700;text-align:right">${(() => { const hoy = horasEl(m, iso); return hoy.join() === m.horas.join() ? m.horas.join("<br>") : `${hoy.join("<br>")}<div class="faint xs" style="font-weight:500">Desde mañana: ${m.horas.join(", ")}</div>`; })()}</div></div>`).join("") : `<div class="muted">Sin medicación cargada.</div>`}</div>
      ${ult.length ? `<div class="kv"><span>Últimas tomas</span>${ult.map((r) => `<div class="row ult" style="padding:7px 0"><span class="grow">${esc(r.medNombre || "")}${r.estado === "nodada" ? ` <span class="ult-no">· No dada</span>` : ""}</span><span class="faint xs num">${esc(fechaCorta(r.fecha))} ${esc(r.horaReal || r.hora)}</span></div>`).join("")}</div>` : ""}
      <div class="dacts">
        ${puedeEditar() ? `<button class="btn sec" data-act="editarPersona" data-pid="${p.id}">${ic("edit", "s")} Editar</button>` : ""}
        ${p.activo !== false && viene ? `<button class="btn line" data-act="ausencia" data-pid="${p.id}">${ic(aus ? "vino" : "ausente", "s")} ${aus ? "Sí vino hoy" : "No vino hoy"}</button>` : `<button class="btn line" data-act="verHist" data-pid="${p.id}">${ic("historial", "s")} Historial</button>`}
      </div>
      ${p.activo !== false && viene ? `<button class="link small" style="margin-top:12px" data-act="verHist" data-pid="${p.id}">Ver todo su historial</button>` : ""}
    </div>
  </aside>`;
}

/* Edición de persona */
function vPersonaEdit() {
  const f = ui.form;
  const nueva = !f.id;
  return `
    <div class="subhead"><button class="iconbtn" data-act="back" aria-label="Volver">${ic("chevL")}</button><h1 class="h2">${nueva ? "Nueva persona" : "Editar a " + esc(primerNombre(f.nombre) || "la persona")}</h1></div>
    <div class="pform">
      <label class="field"><span>Nombre y apellido</span><input type="text" data-f="nombre" value="${esc(f.nombre)}" placeholder="Ej.: Elena Rodríguez" ${ui.formErr && !f.nombre.trim() ? 'aria-invalid="true" aria-describedby="err-nombre"' : ""}></label>
      ${ui.formErr && !f.nombre.trim() ? `<p class="err" role="alert" id="err-nombre">${esc(ui.formErr)}</p>` : ""}
      <div class="field"><span class="flabel">Días que viene al centro</span><div class="dsel" role="group" aria-label="Días">${DIAS.map((d) => `<button data-act="fDia" data-n="${d.n}" aria-pressed="${f.dias.includes(d.n)}" aria-label="${d.l}">${d.c}</button>`).join("")}</div><span class="hint">${f.dias.length ? esc(diasTexto(f.dias)) : "Tocá los días en que viene"}</span></div>
      <label class="field"><span>A tener en cuenta <i>(opcional)</i></span><textarea data-f="notas" placeholder="Ej.: le cuesta tragar, prefiere tomarla con jugo">${esc(f.notas)}</textarea></label>
    </div>
    <div class="section"><h2 class="h3">Medicación en el centro</h2><div class="sp"></div><button class="btn sec sm" data-act="medNuevo">${ic("plus", "s")} Agregar</button></div>
    ${f.meds.filter((m) => !m._del).length ? `<div class="list">${f.meds.map((m, i) => m._del ? "" : `
      <div class="li"><span class="grow"><span class="t">${esc(m.nombre)} <span class="muted" style="font-weight:400">${esc(m.dosis || "")}</span></span><span class="d" style="display:block">${m.horas.join(" · ") || "Sin horario"}${m.indicacion ? " · " + esc(m.indicacion) : ""}</span></span><button class="btn line xs" data-act="medEdit" data-i="${i}">Editar</button></div>`).join("")}</div>`
      : `<p class="vacio-med">Todavía no tiene medicación. Tocá «Agregar» para sumar cada remedio con su dosis y su hora.</p>`}
    ${!nueva ? `<div class="baja card pad">${f.activo !== false
      ? `<div class="grow"><b>Dar de baja</b><p>Si ya no viene al centro, deja de aparecer en las rondas y sus alarmas no suenan. Su historial queda guardado.</p></div><button class="btn danger" data-act="sheet" data-s="baja">${ic("ausente", "s")} Dar de baja</button>`
      : `<div class="grow"><b>Está dada de baja</b><p>No aparece en las rondas. Si vuelve al centro, dala de alta otra vez.</p></div><button class="btn sec" data-act="darAlta">${ic("vino", "s")} Dar de alta</button>`}</div>` : ""}
    ${ui.formErr && f.nombre.trim() ? `<p class="err" role="alert" style="margin-top:14px">${esc(ui.formErr)}</p>` : ""}
    <div class="formbar"><button class="btn line" data-act="back">Cancelar</button><button class="btn" data-act="guardarPersona">${ic("check")} Guardar</button></div>`;
}

/* ---------- HISTORIAL ---------- */
function vHistorial() {
  const H = ui.hf;
  const hasta = today();
  const desde = H.rango === "hoy" ? hasta : addDays(hasta, -(+H.rango - 1));
  let items = historial(desde, hasta);
  if (H.pid) items = items.filter((x) => x.p.id === H.pid);
  const cuenta = (e) => items.filter((x) => x.e === e).length;
  const dadas = cuenta("dada"), no = cuenta("nodada"), sr = cuenta("sinreg");
  const tot = dadas + no + sr;
  const nConf = items.filter((x) => x.r?.conflicto?.length).length;
  if (H.estado === "conflicto") items = items.filter((x) => x.r?.conflicto?.length);
  else if (H.estado) items = items.filter((x) => x.e === H.estado);
  const fechas = [...new Set(items.map((x) => x.fecha))].sort().reverse();
  const personasOpt = S.personas.map((p) => `<option value="${p.id}" ${H.pid === p.id ? "selected" : ""}>${esc(p.nombre)}</option>`).join("");
  return `
    <div class="pagehead"><div><h1 class="h1">Historial</h1></div><div class="sp"></div>${esAdmin() ? `<button class="btn line sm" data-act="exportCSV">${ic("download", "s")} Descargar</button>` : ""}</div>
    <div class="filtros">
      <div class="seg" role="group" aria-label="Período">${[["hoy", "Hoy"], ["7", "7 días"], ["30", "30 días"]].map(([v, t]) => `<button data-act="hf" data-k="rango" data-v="${v}" aria-pressed="${H.rango === v}">${t}</button>`).join("")}</div>
      <select data-hf="pid" aria-label="Persona"><option value="">Todas las personas</option>${personasOpt}</select>
    </div>
    <div class="dpills" role="group" aria-label="Estado">${[["", "Todas"], ...(nConf || H.estado === "conflicto" ? [["conflicto", `Para revisar · ${nConf}`]] : []), ["dada", "Dadas"], ["nodada", "No dadas"], ["sinreg", "Sin registrar"], ["ausencia", "No vino"]].map(([v, t]) => `<button data-act="hf" data-k="estado" data-v="${v}" aria-pressed="${H.estado === v}">${t}</button>`).join("")}</div>
    <div class="resumen" ${tot ? "" : "hidden"}>
      <div class="ok"><b>${dadas}</b><span>Dadas</span></div>
      <div class="no ${no ? "" : "cero"}"><b>${no}</b><span>No dadas</span></div>
      <div class="srg ${sr ? "" : "cero"}"><b>${sr}</b><span>Sin registrar</span></div>
    </div>
    <p class="resumen-nota" ${tot ? "" : "hidden"}>Según lo que anotó el equipo.</p>
    ${fechas.length ? fechas.map((f) => {
      const del = items.filter((x) => x.fecha === f).sort((a, b) => (a.hora || "99").localeCompare(b.hora || "99") || a.p.nombre.localeCompare(b.p.nombre));
      return `<div class="hdia"><h2 class="h3">${esc(fechaRel(f))}</h2><span class="faint small">${f === today() ? esc(fechaLarga(f)) : ""}</span></div>
      <div class="list">${del.map((x) => x.e === "ausencia"
        ? `<div class="hrow"><span class="hh">—</span><span><b>${esc(x.p.nombre)}</b><div class="x">${x.a.motivo ? esc(x.a.motivo) + " · " : ""}marcó ${esc(primerNombre(staffNombre(x.a.por)))}</div></span><span class="st ausencia">No vino</span></div>`
        : `<button class="hrow" data-act="sheet" data-s="editreg" data-id="${x.id}"><span class="hh">${esc(x.hora)}${!fueQuitado(x.r) && x.r?.horaReal && x.r.horaReal !== x.hora ? `<small>a las ${esc(x.r.horaReal)}</small>` : ""}</span><span><b>${esc(x.p.nombre)}</b><div class="x">${esc(x.m.nombre)} ${esc(x.m.dosis || "")}${fueQuitado(x.r) ? "" : `${x.r?.por ? ` · ${esc(primerNombre(staffNombre(x.r.por)))}` : ""}${x.r?.motivo ? ` · ${esc(x.r.motivo)}` : ""}${x.r?.ediciones?.length ? " · corregida" : ""}`}</div></span>${x.r?.conflicto?.length ? `<span class="st conflicto">${dobleDada(x.r) ? "Posible doble toma" : "Dos registros"}</span>` : x.r?.revision?.resultado === "dos" ? `<span class="st conflicto">Dos tomas</span>` : x.e === "quitado" ? "" : `<span class="st ${x.e}">${ESTADO_TXT[x.e]}</span>`}${fueQuitado(x.r) ? vQuitado(x.r) : ""}</button>`).join("")}</div>`;
    }).join("") : `<div class="empty">${ILU.historial()}<h3>No hay registros en este período</h3><p>Cuando registren tomas en Hoy, van a aparecer acá.</p></div>`}`;
}

/* ---------- YO (cuenta y ajustes) ---------- */
function vMas() {
  const u = S.user;
  const li = (act, icon, t, d, extra = "", cls = "") => `<button class="li" data-act="${act}" ${extra}><span class="ic ${cls}">${ic(icon)}</span><span class="grow"><span class="t">${t}</span>${d ? `<span class="d" style="display:block">${d}</span>` : ""}</span>${ic("chevR", "s chev")}</button>`;
  const nativa = !!window.RONDA_NATIVA;
  return `
    <div class="pagehead"><div><h1 class="h1">Perfil</h1></div></div>
    <div class="perfil">${avatar(u, "xl")}<h2>${esc(u.nombre)}</h2><p>@${esc(u.usuario || "")} · ${u.admin ? "Coordinación" : "Equipo"}</p></div>
    ${u.admin ? `<div class="grupo"><div class="list">
      ${li("sub", "equipo", "Usuarios del equipo", plural(S.staff.filter((x) => x.activo !== false).length, "usuario"), 'data-sub="equipo"')}
      ${li("sub", "ajustes", "Alarmas y tiempos", "", 'data-sub="ajustes"')}
      ${li("sub", "sheet", "Importar planilla", "", 'data-sub="importar"')}
    </div></div>` : `<div class="grupo"><div class="list">${li("sub", "sound", "Sonido de la alarma", S.cfg.sonido ? "Activado" : "Apagado", 'data-sub="ajustes"')}</div></div>`}
    <div class="grupo"><div class="list">
      ${li("sheet", "sound", "Probar la alarma", "", 'data-s="probar"')}
      ${!nativa && Nube.disponible ? li("sheet", "bell", "Alarma con la app cerrada", lsGet("ronda-avisos") && typeof Notification !== "undefined" && Notification.permission === "granted" ? "Activada" : "Desactivada", 'data-s="avisos"') : ""}
      ${!nativa ? li("sheet", "install", "Instalar en este celular", "", 'data-s="install"') : ""}
      ${li("sheet", "edit", "Tamaño de letra", LETRAS.find((l) => l.v === letraActual()).t, 'data-s="letra"')}
      ${li("sheet", "key", "Cambiar mi contraseña", "", 'data-s="pin"')}
    </div></div>
    ${DEMO ? vDemoCaja() : ""}
    <button class="btn line block" data-act="logout">${ic("logout", "s")} ${DEMO ? "Salir de la demostración" : "Cerrar sesión"}</button>
    <p class="xs" style="text-align:center;margin:20px 16px 0;color:var(--ink-2)">Ronda guarda lo que anota el equipo. No comprueba que la medicación se haya tomado.</p>
    <p class="faint xs" style="text-align:center;margin-top:8px">${esc(versionTxt())} · Gervital${window.RONDA_PRUEBA ? " · entorno de prueba" : ""}${!Nube.activa ? "" : Nube.estado === "sinred" ? " · sin conexión, se guarda y se envía después" : Nube.ultima ? ` · datos actualizados a las ${hmDe(Nube.ultima)}` : ""}</p>`;
}

/* Caja de la demostración: reloj, rol y volver a empezar. Se ve con los dos roles. */
function vDemoCaja() {
  return `<div class="grupo"><span class="eyebrow">Demostración</span><div class="card pad">
      <div class="row top"><div class="grow"><b>Reloj de la demostración</b><div class="muted small">Para mostrar la app en otro horario. Solo cambia acá adentro: los datos y las alarmas reales no se tocan.</div></div></div>
      <div class="row" style="margin-top:12px;gap:8px;flex-wrap:wrap">${["08:58", "09:00", "09:40", "12:55", "16:00"].map((h) => `<button class="btn line xs" data-act="demoHora" data-h="${h}">${h}</button>`).join("")}${S.cfg.demoOffset ? `<button class="btn sol xs" data-act="demoHora" data-h="">Hora real</button>` : ""}</div>
      <hr class="divider">
      <div class="row top"><div class="grow"><b>Ver con el otro rol</b><div class="muted small">Ahora estás como ${DEMO_ROL === "cuidadora" ? "cuidadora" : "coordinación"}. Lo que registraste se conserva.</div></div><button class="btn line sm" data-act="demoRol">${DEMO_ROL === "cuidadora" ? "Coordinación" : "Cuidadora"}</button></div>
      <hr class="divider">
      <div class="row top"><div class="grow"><b>Empezar de nuevo</b><div class="muted small">Borra lo que registraste en la demostración y vuelve a cargar los datos de ejemplo.</div></div><button class="btn line sm" data-act="demoReiniciar">Reiniciar</button></div>
    </div></div>`;
}

/* Usuarios del equipo */
function vEquipo() {
  const act = S.staff.filter((u) => u.activo !== false), ina = S.staff.filter((u) => u.activo === false);
  const fila = (u) => `<button class="li" data-act="sheet" data-s="miembro" data-uid="${u.id}">${avatar(u)}<span class="grow"><span class="t">${esc(u.nombre)}${u.id === S.user.id ? " (vos)" : ""}</span><span class="d" style="display:block">@${esc(u.usuario || "sin usuario")}${u.admin ? " · Coordinación" : ""}</span></span>${ic("chevR", "s chev")}</button>`;
  return `
    <div class="subhead"><button class="iconbtn" data-act="back" aria-label="Volver">${ic("chevL")}</button><h1 class="h2">Usuarios</h1><button class="btn sm" data-act="sheet" data-s="miembro">${ic("plus", "s")} Nuevo</button></div>
    <div class="list">${act.map(fila).join("")}</div>
    ${ina.length ? `<div class="sec-t" style="margin-top:22px"><h3>Sin acceso</h3><span>${ina.length}</span></div><div class="list">${ina.map(fila).join("")}</div>` : ""}`;
}

/* Ajustes */
function vAjustes() {
  const c = S.cfg;
  const sw = (k, t, d) => `<button class="switch" data-act="cfgToggle" data-k="${k}" role="switch" aria-checked="${!!c[k]}"><span class="grow"><b>${t}</b><span>${d}</span></span><span class="sw"></span></button>`;
  const step = (k, t, d, paso, minv, maxv, fmt) => `<div class="switch"><span class="grow"><b>${t}</b><span>${d}</span></span><span class="step"><button data-act="cfgStep" data-k="${k}" data-d="${-paso}" data-min="${minv}" data-max="${maxv}" aria-label="Menos">−</button><b>${fmt(c[k])}</b><button data-act="cfgStep" data-k="${k}" data-d="${paso}" data-min="${minv}" data-max="${maxv}" aria-label="Más">+</button></span></div>`;
  const notif = "Notification" in window ? Notification.permission : "na";
  const nativa = !!window.RONDA_NATIVA;
  return `
    <div class="subhead"><button class="iconbtn" data-act="back" aria-label="Volver">${ic("chevL")}</button><h1 class="h2">Alarmas y tiempos</h1></div>
    <div class="grupo"><span class="eyebrow">Alarmas</span><div class="card pad" style="padding-top:4px;padding-bottom:4px">
      ${sw("sonido", "Sonido", "Una campana al llegar cada ronda y un aviso más insistente si quedan tomas atrasadas.")}
      <hr class="divider" style="margin:0">
      ${sw("vibrar", "Vibración", "En celulares que lo permiten.")}
      <hr class="divider" style="margin:0">
      ${nativa ? "" : `<div class="switch"><span class="grow"><b>Avisos del sistema</b><span>${notif === "granted" ? "Activados: la alarma aparece aunque estés en otra ventana." : notif === "denied" ? "Bloqueados en este navegador. Se activan desde la configuración del navegador." : notif === "na" ? "Este navegador no los permite." : "Para que la alarma aparezca aunque estés en otra ventana."}</span></span>${notif === "default" ? `<button class="btn sec sm" data-act="pedirNotif">Activar</button>` : ""}</div>`}
    </div>
    <div class="aviso info" style="margin-top:10px">${ic("info")}<div>${nativa ? "En este celular la alarma suena aunque la app esté cerrada o el celular bloqueado. Si no suena, revisá que Ronda tenga permiso de notificaciones y de alarmas en los ajustes del celular." : "Con la app abierta suena la campana. Para que avise con la app cerrada, activá <b>Alarma con la app cerrada</b> en Perfil."}</div></div>
    <div class="row" style="margin-top:12px;gap:8px;flex-wrap:wrap"><button class="btn line sm" data-act="probarAlarma" data-k="ronda">${ic("bell", "s")} Probar ronda</button><button class="btn line sm" data-act="probarAlarma" data-k="atraso">${ic("alert", "s")} Probar atraso</button></div>
    </div>
    ${esAdmin() ? `
    <div class="grupo"><span class="eyebrow">Tiempos</span><div class="card pad" style="padding-top:4px;padding-bottom:4px">
      ${step("antes", "Registro anticipado", "Cuánto antes de la hora de la ronda se puede registrar una toma.", 5, 0, 60, (v) => `${v} min`)}
      <hr class="divider" style="margin:0">
      ${step("margen", "Atrasada", "Desde cuándo una toma se marca como atrasada y suena el aviso.", 5, 10, 90, (v) => `${v} min`)}
      <hr class="divider" style="margin:0">
      ${step("limite", "Sin registrar", "Desde cuándo una toma que no se registró queda así en el historial.", 15, 60, 300, durTxt)}
    </div><p class="faint xs" style="margin:8px 4px 0">Son tiempos de registro y de aviso de la app, no indicaciones médicas. Los define coordinación.</p></div>
    ${DEMO ? "" : `<div class="grupo"><span class="eyebrow">Presentación</span><div class="card pad">
      <div class="row top"><div class="grow"><b>Demostración</b><div class="muted small">Abre Ronda con personas y medicación de ejemplo, en un espacio aparte. No cambia los datos de Gervital ni manda avisos al equipo.</div></div></div>
      <button class="btn line sm" style="margin-top:12px" data-act="demoAbrir">Abrir la demostración</button>
    </div></div>`}
` : ""}`;
}

/* Importar planilla */
function vImportar() {
  const I = ui.imp || {};
  const pv = I.preview;
  return `
    <div class="subhead"><button class="iconbtn" data-act="back" aria-label="Volver">${ic("chevL")}</button><h1 class="h2">Importar planilla</h1></div>
    ${!pv ? `
    <div class="card pad">
      <p style="margin-top:0">Usá la planilla que ya tienen. Necesita estas columnas, en cualquier orden:</p>
      <div class="chips" style="margin-bottom:14px"><span class="tag">Nombre</span><span class="tag">Medicamento</span><span class="tag">Dosis</span><span class="tag">Horario</span><span class="tag mute">Días (opcional)</span><span class="tag mute">Indicación (opcional)</span></div>
      <p class="muted small">Una fila por medicamento. Si toma a dos horas, escribilas juntas: <b>9:00 y 13:00</b>. Desde Excel o Google Sheets: <b>Archivo → Descargar / Guardar como → CSV</b>.</p>
      <div class="row" style="gap:8px;flex-wrap:wrap;margin:16px 0 6px">
        <label class="btn">${ic("upload", "s")} Elegir archivo CSV<input type="file" accept=".csv,.txt,text/csv" data-act-change="impFile" hidden></label>
        <button class="btn line" data-act="impModelo">${ic("download", "s")} Planilla modelo</button>
      </div>
      <hr class="divider">
      <label class="field" style="margin-bottom:10px"><span>O pegá las filas acá</span><textarea data-imp="texto" rows="6" placeholder="Nombre;Medicamento;Dosis;Horario;Días&#10;Elena Rodríguez;Losartán;50 mg;9:00;lun mié vie">${esc(I.texto || "")}</textarea></label>
      ${I.err ? `<p class="err" role="alert" style="margin-top:0">${esc(I.err)}</p>` : ""}
      <button class="btn sec" data-act="impRevisar">Revisar antes de importar</button>
    </div>` : `
    <div class="aviso info" style="margin-bottom:14px">${ic("info")}<div><b>Se van a cargar ${plural(pv.personas.length, "persona")} y ${plural(pv.meds, "medicamento")}</b><p>${pv.existentes ? `${plural(pv.existentes, "persona ya existía", "personas ya existían")}: se le agrega la medicación nueva. ` : ""}${pv.errores.length ? `${plural(pv.errores.length, "fila no se pudo leer", "filas no se pudieron leer")} y se van a saltear.` : "Todas las filas se leyeron bien."}</p></div></div>
    <div class="preview"><table><thead><tr><th>Persona</th><th>Medicamento</th><th>Horario</th><th>Días</th></tr></thead><tbody>
      ${pv.filas.map((r) => `<tr><td>${esc(r.nombre)}</td><td>${esc(r.med)} ${esc(r.dosis)}</td><td class="num">${r.horas.join(", ")}</td><td>${esc(r.dias ? diasTexto(r.dias) : "L a V")}</td></tr>`).join("")}
    </tbody></table></div>
    ${pv.errores.length ? `<p class="faint small">Filas salteadas: ${pv.errores.map((e) => esc(e)).join(" · ")}</p>` : ""}
    <div class="formbar"><button class="btn line" data-act="impVolver">Volver</button><button class="btn" data-act="impConfirmar">${ic("check")} Importar</button></div>`}`;
}

/* ---------- Hojas ---------- */
/* Un registro dicho en palabras: «La tomó 09:05», «No la tomó, se negó a tomarla», «Quitó el registro» */
function vHuella(v, largo) {
  if (!v) return "";
  if (v.borrado || v.estado === "anulada") return "Quitó el registro";
  if (v.estado === "dada") return `Dada${v.horaReal ? (largo ? " a las " : " ") + v.horaReal : ""}`;
  if (v.estado === "nodada") return `No dada${v.motivo ? ", " + v.motivo.toLowerCase() : ""}`;
  return ESTADO_TXT[v.estado] || v.estado || "";
}
/* Los cambios de un registro, en palabras y sin formato, para la planilla descargada: correcciones, registros quitados y revisiones */
function cambiosTxt(r) {
  return (r?.ediciones || []).map((x) => {
    const que = x.accion === "anulada" ? "Registro quitado" + (x.motivo ? ` (${x.motivo.toLowerCase()})` : "")
      : x.accion === "conflicto" ? "Revisada (había dos registros)"
      : x.accion === "revision" ? (x.resultado === "dos" ? "Coordinación revisó: se le dio dos veces" : "Coordinación revisó: fue una sola toma, anotada dos veces") + (x.nota ? `. Nota: ${x.nota}` : "")
      : "Corregida";
    return `${que} por ${staffNombre(x.por)} el ${tsTexto(x.ts)} (antes: ${vHuella(x.antes || {})}${x.antes?.por ? ", " + staffNombre(x.antes.por) : ""})`;
  }).join(" | ");
}
/* Versión y compilación: el mismo número en la web, en el caché y en la app de Android (js/version.js) */
const versionTxt = () => `Ronda ${self.RONDA_VERSION || "4.2"}${self.RONDA_COMP ? ` · compilación ${self.RONDA_COMP}` : ""}`;
function tomaPorId(id) {
  const [fecha, medId, hora] = id.split("|");
  const m = S.meds.find((x) => x.id === medId);
  const r = S.reg.get(id) || null;
  const p = m ? persona(m.pid) : r ? persona(r.pid) : null;
  return { id, fecha, hora, m: m || { id: medId, nombre: r?.medNombre || "Medicación", dosis: r?.medDosis || "" }, p: p || { id: r?.pid, nombre: r?.pNombre || "Persona" }, r, aus: p ? ausente(fecha, p.id) : false };
}

function vSheet() {
  const sh = ui.sheet; if (!sh) return "";
  const f = ui.form || {};
  let title = "", sub = "", body = "", acts = "";
  const T = sh.id ? tomaPorId(sh.id) : null;
  const tname = T ? `${T.m.nombre} ${T.m.dosis || ""} · ${primerNombre(T.p.nombre)}` : "";
  switch (sh.s) {
    case "otra": {
      const ids = sh.ids || [T.id]; const Ts = ids.map(tomaPorId);
      const pas = Ts.map((x) => `${x.m.nombre}${x.m.dosis ? " " + x.m.dosis : ""}`).join(" · ");
      const dI = `data-ids="${ids.join(",")}" data-id="${T.id}"`;
      title = T.p.nombre; sub = `Ronda de las ${T.hora} · ${pas}`;
      body = `<div class="opts">
        ${ids.length === 1 && agrupar(tomasDe(T.fecha).filter((x) => x.hora === T.hora && x.p.id === T.p.id && abiertaT(x)))[0]?.tomas.length > 1 ? `<button class="opt" data-act="dar" data-id="${T.id}">${ic("check")}<span class="grow">Se la di<small>Solo este remedio</small></span>${ic("chevR", "s")}</button>` : ""}
        <button class="opt" data-act="sheet" data-s="nodio" ${dI}>${ic("nodio")}<span class="grow">No se ${ids.length > 1 ? "las" : "la"} di<small>Se negó, estaba descansando, no había…</small></span>${ic("chevR", "s")}</button>
        <button class="opt" data-act="sheet" data-s="cuando" ${dI}>${ic("clock")}<span class="grow">Se ${ids.length > 1 ? "las" : "la"} di a otra hora</span>${ic("chevR", "s")}</button>
        ${T.fecha === today() && estado(T) !== "sinreg" ? `<div class="eyebrow">Recordarme en</div>
        <div class="timepick tres">${[10, 30, 60].map((n) => `<button class="opt" data-act="posponer" ${dI} data-n="${n}">${n === 60 ? "1 hora" : n + " min"}</button>`).join("")}</div>` : ""}
        ${ids.length > 1 ? `<div class="eyebrow">Le di solo una</div>${Ts.map((x) => `<div class="opt solo"><span class="grow"><b>${esc(x.m.nombre)}</b> ${esc(x.m.dosis || "")}</span><button class="a-dar sm" data-act="dar" data-id="${x.id}">${ic("check", "s")}Se la di</button></div>`).join("")}` : ""}
      </div>`;
      break;
    }
    case "confirmar": {
      if (sh.tipo === "novino") {
        const P = persona(sh.pid);
        const yaHoy = [...S.reg.values()].filter((r) => r.fecha === today() && r.pid === P.id && esFinal(r)).length;
        const hsAus = [...new Set(tomasDe(today(), { incluirAusentes: true }).filter((t) => t.p.id === P.id && !esFinal(t.r)).map((t) => t.hora))].sort();
        title = `¿${primerNombre(P.nombre)} no vino hoy?`; sub = `Sus tomas de hoy sin registrar${hsAus.length ? ` (${hsAus.join(", ").replace(/, ([^,]*)$/, " y $1")})` : ""} quedan anotadas como «No vino» y no suena la alarma por ellas. Si llega más tarde, se cambia abajo en Hoy, en «No vinieron».`;
        body = `<div class="conf no">${avatar(P)}<b>${esc(P.nombre)}</b></div>${yaHoy ? `<div class="aviso warn" style="margin-top:12px">${ic("alert")}<div><b>Hoy ya tiene ${plural(yaHoy, "toma registrada", "tomas registradas")}</b><p>Esos registros no cambian. Si fueron un error, corregilos desde la tarjeta.</p></div></div>` : ""}${vQuien()}`;
        acts = `<button class="btn line" data-act="closeSheet">Cancelar</button><button class="btn" data-act="ausencia" data-pid="${P.id}" data-ok="1">${ic("check", "s")} Confirmar</button>`;
      } else {
        const Ts = sh.ids.map(tomaPorId);
        title = `¿${Ts.length > 1 ? "Le diste todo" : "Se la diste"} a ${primerNombre(T.p.nombre)}?`; sub = `Ronda de las ${T.hora}. Queda anotado a las ${nowHM()}.`;
        body = `<div class="conf">${avatar(T.p)}<b>${esc(T.p.nombre)}</b></div>${vListaTomas(Ts)}${vQuien()}`;
        acts = `<button class="btn line" data-act="closeSheet">Cancelar</button><button class="btn" data-act="darTodasOk">${ic("check", "s")} ${Ts.length > 1 ? `Confirmar las ${Ts.length}` : "Confirmar"}</button>`;
      }
      break;
    }
    case "nodio":
      title = sh.ids && sh.ids.length > 1 ? "¿Por qué no se las diste?" : "¿Por qué no se la diste?"; sub = `${sh.ids && sh.ids.length > 1 ? `${primerNombre(T.p.nombre)} · ${plural(sh.ids.length, "medicamento")}` : tname} · ronda de las ${T.hora}`;
      body = `${sh.ids && sh.ids.length > 1 ? vListaTomas(sh.ids.map(tomaPorId)) : ""}<div class="opts"${sh.ids && sh.ids.length > 1 ? ' style="margin-top:14px"' : ""}>${MOTIVOS.map((m) => `<button class="opt" data-act="fSet" data-k="motivo" data-v="${esc(m)}" aria-pressed="${f.motivo === m}"><span class="grow">${esc(m)}</span>${f.motivo === m ? ic("check") : ""}</button>`).join("")}</div>
        <label class="field" style="margin:14px 0 0"><span>Nota (opcional)</span><input type="text" data-f="nota" value="${esc(f.nota || "")}" placeholder="Ej.: se la ofrecimos dos veces"></label>${vQuien()}`;
      acts = `<button class="btn line" data-act="closeSheet">Cancelar</button><button class="btn" data-act="guardarNodio" data-id="${T.id}" ${f.motivo ? "" : "disabled"}>Guardar</button>`;
      break;
    case "cuando": {
      const Tc = (sh.ids || [T.id]).map(tomaPorId);
      title = Tc.length > 1 ? "¿A qué hora se las diste?" : "¿A qué hora se la diste?"; sub = `${T.fecha === today() ? "Ronda" : fechaRel(T.fecha) + ", ronda"} de las ${T.hora}. Queda anotado que se registró después.`;
      const ahora = nowHM();
      const esHoy = T.fecha === today();
      body = `<div class="conf">${avatar(T.p)}<b>${esc(T.p.nombre)}</b></div>${vListaTomas(Tc)}
        <div class="timepick" style="margin-top:14px">
          ${esHoy ? `<button class="opt" data-act="fSet" data-k="horaReal" data-v="${ahora}" aria-pressed="${f.horaReal === ahora}"><span class="grow">Recién<small class="num">${ahora}</small></span></button>` : ""}
          <button class="opt" data-act="fSet" data-k="horaReal" data-v="${T.hora}" aria-pressed="${f.horaReal === T.hora}"><span class="grow">A la hora indicada<small class="num">${T.hora}</small></span></button>
        </div>
        <label class="field" style="margin:14px 0 0"><span>Otra hora</span><input type="time" data-f="horaReal" value="${esc(f.horaReal || "")}"></label>${vQuien()}`;
      acts = `<button class="btn line" data-act="closeSheet">Cancelar</button><button class="btn" data-act="guardarCuando" data-id="${T.id}" ${f.horaReal ? "" : "disabled"}>${ic("check", "s")} ${Tc.length > 1 ? `Confirmar las ${Tc.length}` : "Confirmar"}</button>`;
      break;
    }
    case "editreg": {
      const e = estado(T);
      title = tname; sub = `${fechaRel(T.fecha)} · ronda de las ${T.hora}`;
      const ed = T.r?.ediciones || [];
      body = `${fueQuitado(T.r) ? vQuitado(T.r) + '<div style="height:14px"></div>' : ""}
        <div class="seg" role="group" aria-label="Estado" style="margin-bottom:14px"><button data-act="fSet" data-k="estado" data-v="dada" aria-pressed="${f.estado === "dada"}">Dada</button><button data-act="fSet" data-k="estado" data-v="nodada" aria-pressed="${f.estado === "nodada"}">No dada</button></div>
        ${f.estado === "dada" ? `<label class="field"><span>Hora en que se dio</span><input type="time" data-f="horaReal" value="${esc(f.horaReal || "")}"></label>` : ""}
        ${f.estado === "nodada" ? `<label class="field"><span>Motivo</span><select data-f="motivo"><option value="">Elegí un motivo</option>${MOTIVOS.map((m) => `<option ${f.motivo === m ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></label>` : ""}
        <label class="field"><span>Nota (opcional)</span><input type="text" data-f="nota" value="${esc(f.nota || "")}"></label>
        ${esFinal(T.r) || ed.length ? `<div class="audit">${T.r.estado === "anulada" ? "El registro de esta toma se quitó." : `Registrada por <b>${esc(staffNombre(T.r.por))}</b>${T.r.ts ? ` el ${esc(tsTexto(T.r.ts))}` : ""}.${T.r.porSrv && T.r.porSrv !== T.r.por ? ` Llegó al servidor desde la sesión de <b>${esc(staffNombre(T.r.porSrv))}</b>${T.r.tsSrv ? ` el ${esc(tsTexto(T.r.tsSrv))}` : ""}.` : ""}`}${ed.map((x) => `<br>${x.accion === "anulada" ? "Registro quitado" + (x.motivo ? ` (${esc(x.motivo.toLowerCase())})` : "") : x.accion === "conflicto" ? "Revisada (había dos registros)" : x.accion === "revision" ? (x.resultado === "dos" ? "Coordinación revisó: se le dio dos veces." : "Coordinación revisó: fue una sola toma, anotada dos veces.") + (x.nota ? ` Nota: ${esc(x.nota)}.` : "") + " Revisada" : "Corregida"} por <b>${esc(staffNombre(x.por))}</b> el ${esc(tsTexto(x.ts))} (antes: ${esc(vHuella(x.antes))}${(x.descartado || []).filter((v) => v.por !== x.antes.por || v.horaReal !== x.antes.horaReal).map((v) => `; se descartó: ${esc(vHuella(v))}`).join("")}).`).join("")}</div>` : `<div class="audit">${e === "sinreg" ? "Esta toma quedó sin registrar. Si sabés qué pasó, completalo ahora: va a quedar anotado que lo registraste más tarde." : "Todavía no se registró."}</div>`}${vQuien()}`;
      acts = `${puedeQuitar(T) ? `<button class="btn line" data-act="borrarReg" data-id="${T.id}">Quitar registro</button>` : `<button class="btn line" data-act="closeSheet">Cancelar</button>`}<button class="btn" data-act="guardarEdit" data-id="${T.id}" ${!f.estado || (f.estado === "dada" && !f.horaReal) ? "disabled" : ""}>Guardar</button>`;
      break;
    }
    case "quitar": {
      title = "¿Quitar este registro?"; sub = `${tname} · ${fechaRel(T.fecha)}, ronda de las ${T.hora}`;
      body = `<div class="versiones"><div class="ver"><span class="grow"><b>${esc(vHuella(T.r, true))}</b><small>${esc(staffNombre(T.r.por))}${T.r.ts ? ` · anotado el ${esc(tsTexto(T.r.ts))}` : ""}</small></span></div></div>
        <div class="aviso warn" style="margin-top:14px">${ic("alert")}<div><b>La toma va a figurar otra vez sin registrar.</b><p>Quitalo solo si el registro fue un error. Si la hora o el estado están mal, cerrá y usá «Guardar» para corregirlo. Queda anotado quién lo quitó y por qué.</p></div></div>
        <div class="eyebrow" style="margin-top:18px">¿Por qué lo quitás?</div>
        <div class="opts">${MOTIVOS_QUITAR.map((m) => `<button class="opt" data-act="fSet" data-k="motivo" data-v="${esc(m)}" aria-pressed="${f.motivo === m}"><span class="grow">${esc(m)}</span>${f.motivo === m ? ic("check") : ""}</button>`).join("")}</div>${vQuien()}`;
      acts = `<button class="btn line" data-act="closeSheet">No quitar</button><button class="btn" data-act="quitarOk" data-id="${T.id}" ${f.motivo ? "" : "disabled"}>Quitar registro</button>`;
      break;
    }
    case "conflicto": {
      const r = T.r; const vs = [{ i: -1, v: r }, ...(r.conflicto || []).map((v, i) => ({ i, v }))];
      const quien = (v) => `<span class="grow"><b>${esc(vHuella(v, true))}</b><small>${esc(staffNombre(v.por))}${v.tsCel || v.ts ? ` · anotado el ${esc(tsTexto(v.tsCel || v.ts))}` : ""}</small></span>`;
      sub = `${tname} · ${fechaRel(T.fecha)}, ronda de las ${T.hora}`;
      if (dobleDada(r)) {
        /* Los dos dicen «la tomó»: no se cierra eligiendo un registro. Coordinación dice qué pasó y queda escrito. */
        title = "Posible doble toma";
        const lista = (elegir) => `<div class="versiones">${vs.map(({ i, v }) => `<div class="ver ${elegir && String(f.i) === String(i) ? "sel" : ""}">${quien(v)}${elegir ? `<button class="btn sec sm" data-act="fSet" data-k="i" data-v="${i}" aria-pressed="${String(f.i) === String(i)}">${String(f.i) === String(i) ? ic("check", "s") + " Se conserva" : "Conservar este registro"}</button>` : ""}</div>`).join("")}</div>`;
        if (!esAdmin()) {
          body = `<p class="muted" style="margin:0 0 14px">Dos personas la registraron como dada, sin ver lo que había anotado la otra.</p>${lista(false)}
            <div class="aviso warn" style="margin-top:14px">${ic("alert")}<div><b>Avisá ahora a coordinación.</b><p>Puede ser la misma toma anotada dos veces, o puede haberse dado dos veces. Este aviso queda abierto hasta que coordinación lo revise.</p></div></div>`;
          acts = `<button class="btn" data-act="closeSheet">Entendido</button>`;
        } else {
          body = `<p class="muted" style="margin:0 0 14px">Dos personas la registraron como dada, sin ver lo que había anotado la otra. Ronda no sabe qué pasó. Hablá con las dos y dejá anotado el resultado.</p>
            ${lista(false)}
            <div class="eyebrow" style="margin-top:18px">¿Qué pasó?</div>
            <div class="opts"><button class="opt" data-act="fSet" data-k="res" data-v="una" aria-pressed="${f.res === "una"}"><span class="ot"><b>Fue una sola toma</b><small>Quedó anotada dos veces.</small></span></button>
              <button class="opt" data-act="fSet" data-k="res" data-v="dos" aria-pressed="${f.res === "dos"}"><span class="ot"><b>Se le dio dos veces</b><small>Quedan registradas las dos tomas.</small></span></button></div>
            ${f.res === "una" ? `<div class="eyebrow" style="margin-top:18px">¿Cuál registro se conserva?</div>${lista(true)}` : ""}
            <label class="field" style="margin-top:16px"><span>Nota de la revisión (opcional)</span><input type="text" data-f="nota" value="${esc(f.nota || "")}" maxlength="200"></label>
            <p class="muted small" style="margin:10px 0 0">La revisión queda guardada con tu nombre, la fecha y los dos registros. No se puede borrar.</p>`;
          acts = `<button class="btn line" data-act="closeSheet">Ahora no</button><button class="btn" data-act="revisionGuardar" data-id="${T.id}" ${f.res && (f.res === "dos" || f.i !== "") ? "" : "disabled"}>Guardar revisión</button>`;
        }
        break;
      }
      title = "Esta toma tiene dos registros distintos";
      body = `<p class="muted" style="margin:0 0 14px">Dos personas la registraron sin ver lo que había anotado la otra. Ronda no sabe cuál es el correcto. Elegí el registro que se conserva: el otro queda guardado en la historia de esta toma.</p>
        <div class="versiones">${vs.map(({ i, v }) => `<div class="ver">${quien(v)}<button class="btn sec sm" data-act="conflictoVale" data-id="${T.id}" data-i="${i}">Conservar este registro</button></div>`).join("")}</div>${vQuien()}`;
      acts = `<button class="btn line" data-act="closeSheet">Ahora no</button>`;
      break;
    }
    case "salir": {
      const pend = Nube.activa ? [...Nube.pendientes()] : [], n = pend.length;
      const soloReg = pend.every((k) => k.startsWith("registros|") || k.startsWith("ausencias|"));
      const que = soloReg ? (n === 1 ? "1 registro" : `${n} registros`) : (n === 1 ? "1 cambio" : `${n} cambios`);
      title = "¿Cerrar sesión?";
      body = `<div class="aviso info">${ic("bell")}<div><b>Este celular deja de avisar las rondas</b><p>Hasta que alguien entre con su usuario, acá no suena ninguna alarma. Para volver a entrar hace falta internet.</p></div></div>
        ${n ? `<div class="aviso warn" style="margin-top:10px">${ic("alert")}<div><b>Hay ${que} sin enviar</b><p>${navigator.onLine === false || Nube.estado === "sinred" ? "Este celular está sin conexión. " : ""}${n === 1 ? "Queda guardado" : "Quedan guardados"} en este celular y ${n === 1 ? "se envía" : "se envían"} cuando alguien del equipo entre con internet. Hasta entonces los otros celulares no ${n === 1 ? "lo" : "los"} ven.</p></div></div>` : ""}`;
      acts = `<button class="btn line" data-act="closeSheet">Cancelar</button><button class="btn" data-act="logoutOk">${ic("logout", "s")} Cerrar sesión</button>`;
      break;
    }
    case "pmenu": {
      const p = persona(sh.pid); const aus = ausente(today(), p.id);
      title = p.nombre;
      body = `<div class="opts">
        <button class="opt" data-act="ausencia" data-pid="${p.id}"><span class="oi mute">${ic(aus ? "vino" : "ausente")}</span><span class="grow">${aus ? "Sí vino hoy" : "No vino hoy"}<small>${aus ? "Vuelven a aparecer sus tomas" : "Sus tomas de hoy no suenan ni quedan pendientes"}</small></span></button>
        <button class="opt" data-act="ficha" data-pid="${p.id}"><span class="oi">${ic("note")}</span><span class="grow">Ver ficha</span>${ic("chevR")}</button>
        ${puedeEditar() ? `<button class="opt" data-act="editarPersona" data-pid="${p.id}"><span class="oi">${ic("edit")}</span><span class="grow">Editar medicación y datos</span>${ic("chevR")}</button>` : ""}
      </div>`;
      break;
    }
    case "resp": {
      const R = responsableHoy();
      title = "¿Quién da la medicación hoy?"; sub = "Si la responsable habitual no vino, la responsabilidad pasa a ser de todos.";
      body = `<div class="opts">${S.staff.filter((u) => u.activo !== false).map((u) => `<button class="opt" data-act="setResp" data-v="${u.id}" aria-pressed="${R.u?.id === u.id}">${avatar(u, "sm")}<span class="grow">${esc(u.nombre)}<small>${esc(u.rol || "")}${u.id === S.cfg.responsableHabitual ? " · responsable habitual" : ""}</small></span>${R.u?.id === u.id ? ic("check") : ""}</button>`).join("")}
        <button class="opt" data-act="setResp" data-v="compartida" aria-pressed="${R.tipo === "compartida"}"><span class="oi">${ic("equipo")}</span><span class="grow">Entre todos<small>Cualquiera del equipo registra las tomas</small></span>${R.tipo === "compartida" ? ic("check") : ""}</button></div>`;
      break;
    }
    case "med": {
      const m = f.med;
      title = m._nuevo ? "Agregar medicamento" : "Editar medicamento";
      body = `
        <label class="field"><span>Medicamento</span><input type="text" data-fm="nombre" value="${esc(m.nombre)}" placeholder="Ej.: Losartán"></label>
        <div class="row" style="gap:10px;flex-wrap:wrap"><label class="field grow" style="min-width:140px"><span>Dosis</span><input type="text" data-fm="dosis" value="${esc(m.dosis)}" placeholder="Ej.: 50 mg"></label>
        <label class="field grow" style="min-width:200px"><span>Indicación (opcional)</span><input type="text" data-fm="indicacion" value="${esc(m.indicacion)}" placeholder="Ej.: con el desayuno"></label></div>
        <div class="field"><span class="flabel">${m.horas.length > 1 ? "Horas en el centro" : "Hora en el centro"}</span>
          ${m.horas.length ? `<div class="horas">${m.horas.map((h, i) => `<span class="hora-chip num ${m.sel === i ? "sel" : ""}"><button class="hc-t" data-act="medHoraSel" data-i="${i}" aria-pressed="${m.sel === i}" aria-label="${h}, tocar para cambiarla">${h}</button><button class="hc-x" data-act="medHoraDel" data-i="${i}" aria-label="Quitar ${h}">${ic("x", "s")}</button></span>`).join("")}</div>` : `<p class="hora-falta">Todavía no tiene hora.</p>`}
          <div class="hora-add">${vRueda(m.nuevaHora)}<button class="btn ${m.horas.length && m.sel == null ? "sec" : ""} hora-ok" data-act="medHoraAdd">${ic(m.sel != null ? "check" : "plus", "s")}<span class="js-hora-btn">${m.sel != null ? "Cambiar a" : "Agregar"} las ${horaRueda(m.nuevaHora)}</span></button></div>
          <span class="hint">${m.sel != null ? `Estás cambiando la hora de las ${m.horas[m.sel]}. Deslizá y confirmá.` : m.horas.length ? "Para cambiar una hora, tocala. Para sumar otra, deslizá y tocá Agregar." : "Deslizá las horas y los minutos, y confirmá con el botón."}</span></div>
        ${ui.medErr ? `<p class="err" role="alert">${esc(ui.medErr)}</p>` : ""}`;
      acts = `${m._nuevo ? `<button class="btn line" data-act="closeSheet">Cancelar</button>` : `<button class="btn danger" data-act="medQuitar">${ic("trash", "s")} Quitar</button>`}<button class="btn" data-act="medGuardar">Listo</button>`;
      break;
    }
    case "miembro": {
      const u = f.u;
      title = u._nuevo ? "Nuevo usuario" : u.nombre;
      body = `
        <label class="field"><span>Nombre</span><input type="text" data-fu="nombre" value="${esc(u.nombre)}" placeholder="Ej.: Lucía Gómez"></label>
        <label class="field"><span>Usuario</span><input type="text" data-fu="usuario" value="${esc(u.usuario || "")}" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="Ej.: lucia"></label>
        <label class="field"><span>${u._nuevo ? "Contraseña" : "Contraseña nueva (opcional)"}</span><input type="text" data-fu="pass" value="${esc(u.pass || "")}" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="${u._nuevo ? `Mínimo ${PASS_MIN} caracteres` : "Dejala vacía para no cambiarla"}"><span class="hint">${PASS_AYUDA}</span></label>
        ${u.id === S.user.id ? "" : `<button class="switch" data-act="uToggle" data-k="admin" role="switch" aria-checked="${!!u.admin}"><span class="grow"><b>Coordinación</b><span>Además de registrar: crea usuarios, cambia personas, medicación y tiempos, quita cualquier registro, cierra las revisiones y descarga el historial.</span></span><span class="sw"></span></button>`}
        ${u._nuevo || u.id === S.user.id ? "" : `<button class="switch" data-act="uToggle" data-k="activo" role="switch" aria-checked="${u.activo !== false}"><span class="grow"><b>Tiene acceso</b><span>Si lo apagás, no puede entrar</span></span><span class="sw"></span></button>`}
        ${ui.uErr ? `<p class="err" role="alert">${esc(ui.uErr)}</p>` : ""}`;
      acts = `<button class="btn line" data-act="closeSheet">Cancelar</button><button class="btn" data-act="guardarMiembro" ${ui.ocupado ? "disabled" : ""}>${ui.ocupado ? "Guardando…" : "Guardar"}</button>`;
      break;
    }
    case "creado": {
      const u = f.creado;
      title = "Usuario creado"; sub = `Pasale estos datos a ${primerNombre(u.nombre)}:`;
      body = `<div class="cred"><div><span>Usuario</span><b>${esc(u.usuario)}</b></div><div><span>Contraseña</span><b>${esc(u.pass)}</b></div></div>`;
      acts = `<button class="btn line" data-act="credCompartir">${ic("phone", "s")} Compartir</button><button class="btn" data-act="closeSheet">Listo</button>`;
      break;
    }
    case "pin":
      title = "Cambiar mi contraseña";
      body = `<label class="field"><span>Contraseña actual</span><input type="password" data-f="actual" value="${esc(f.actual || "")}" autocomplete="current-password"></label>
        <label class="field"><span>Contraseña nueva</span><input type="password" data-f="nuevo" value="${esc(f.nuevo || "")}" autocomplete="new-password"><span class="hint">${PASS_AYUDA}</span></label>
        ${ui.pinErr ? `<p class="err" role="alert">${esc(ui.pinErr)}</p>` : ""}`;
      acts = `<button class="btn line" data-act="closeSheet">Cancelar</button><button class="btn" data-act="guardarPin" ${ui.ocupado ? "disabled" : ""}>Guardar</button>`;
      break;
    case "letra":
      title = "Tamaño de letra"; sub = "Vale para este celular.";
      body = `<div class="letra" role="group" aria-label="Tamaño de letra">${LETRAS.map((l) => `<button data-act="letra" data-v="${l.v}" aria-pressed="${letraActual() === l.v}"><b style="font-size:${l.px}px">Aa</b><span>${l.t}</span></button>`).join("")}</div>`;
      acts = `<button class="btn" data-act="closeSheet">Listo</button>`;
      break;
    case "install": {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
      title = "Instalar Ronda"; sub = "Queda como una app más: con su ícono, a pantalla completa y funcionando sin internet.";
      body = standalone ? `<div class="done-msg"><span class="ic">${ic("check")}</span><div><b>Ya está instalada</b><span>Estás usando la app instalada.</span></div></div>`
        : deferredInstall ? `<button class="btn block" data-act="instalar">${ic("install")} Instalar ahora</button>`
        : `<div class="stack">
          <div class="aviso">${ic("install")}<div><b>${ios ? "En iPhone o iPad (Safari)" : "En Android (Chrome)"}</b><p>${ios ? "Tocá el botón Compartir y elegí “Agregar a inicio”." : "Tocá el menú ⋮ y elegí “Instalar app” o “Agregar a la pantalla principal”."}</p></div></div>
          <div class="aviso">${ic("install")}<div><b>En la PC (Chrome o Edge)</b><p>Hacé clic en el ícono de instalar, a la derecha de la barra de direcciones.</p></div></div>
          <p class="faint small">Si no aparece la opción, abrí la app desde su dirección propia (no desde una vista previa).</p></div>`;
      break;
    }
    case "probar":
      title = "Probar la alarma"; sub = "Así suena cuando llega una ronda y cuando quedan tomas atrasadas.";
      body = `<div class="opts"><button class="opt" data-act="probarAlarma" data-k="ronda"><span class="oi sol">${ic("bell")}</span><span class="grow">Llegó la ronda<small>Campana suave, hasta que alguien toque la pantalla</small></span></button><button class="opt" data-act="probarAlarma" data-k="atraso"><span class="oi bad">${ic("alert")}</span><span class="grow">Quedan tomas atrasadas<small>Más insistente, hasta que alguien toque la pantalla</small></span></button></div>`;
      break;
    case "baja": {
      const n = primerNombre(f.nombre || "esta persona");
      title = `¿Dar de baja a ${n}?`; sub = "Deja de aparecer en las rondas y no suenan alarmas por su medicación. Su historial queda guardado y la podés volver a dar de alta cuando quieras.";
      acts = `<button class="btn line" data-act="closeSheet">Cancelar</button><button class="btn danger" data-act="darBaja">${ic("ausente", "s")} Dar de baja</button>`;
      break;
    }
    case "nube": {
      title = "Usar en varios celulares";
      if (!Nube.activa) {
        sub = "Así todo el equipo ve las mismas personas, medicación y registros, y la alarma puede sonar con la app cerrada.";
        body = `<div class="stack">
          <div class="row top"><span class="ic-c">${ic("phone")}</span><div><b>Se sube lo que hay en este celular</b><div class="muted small">Después compartís un link y cada celular del equipo se une con él.</div></div></div>
          <div class="row top"><span class="ic-c">${ic("shield")}</span><div><b>Solo entra quien tiene el link</b><div class="muted small">Pasalo solo al equipo del centro. Cada persona igual entra con su usuario y su contraseña.</div></div></div>
        </div>${ui.nubeErr ? `<p class="err" role="alert">${esc(ui.nubeErr)}</p>` : ""}`;
        acts = esAdmin() ? `<button class="btn line" data-act="closeSheet">Ahora no</button><button class="btn" data-act="nubeActivar" ${ui.nubeOcupada ? "disabled" : ""}>${ui.nubeOcupada ? "Activando…" : "Activar"}</button>` : `<p class="muted small">Lo activa coordinación.</p>`;
      } else {
        sub = "Para sumar otro celular, mandale este link y que lo abra. Después entra con su usuario.";
        body = `<div class="linkbox"><input type="text" readonly value="${esc(Nube.link())}" id="nubeLink" aria-label="Link para sumar celulares"></div>
          <div class="row" style="gap:8px;margin-top:10px"><button class="btn sec grow" data-act="nubeCompartir">${ic("phone", "s")} Compartir link</button><button class="btn line grow" data-act="nubeCopiar">Copiar</button></div>
          <p class="faint small" style="margin-top:12px">En iPhone: si ya tiene la app instalada, que la abra, toque <b>Ya usamos Ronda en otro celular</b> y pegue el link.</p>`;
        acts = `<button class="btn line" data-act="nubeSalir">Desconectar este celular</button><button class="btn" data-act="closeSheet">Listo</button>`;
      }
      break;
    }
    case "unir": {
      title = "Unirme al equipo"; sub = "Pegá el link que te pasaron desde otro celular que ya usa Ronda.";
      body = `<label class="field"><span>Link o código</span><input type="text" data-f="unir" value="${esc(f.unir || "")}" placeholder="https://…#centro=…" autocapitalize="off" autocomplete="off"></label>
        ${S.staff.length ? `<div class="aviso warn">${ic("alert")}<div>Este celular ya tiene datos. Se reemplazan por los del equipo.</div></div>` : ""}
        ${ui.nubeErr ? `<p class="err" role="alert">${esc(ui.nubeErr)}</p>` : ""}`;
      acts = `<button class="btn line" data-act="closeSheet">Cancelar</button><button class="btn" data-act="unirOk" ${ui.nubeOcupada || !leerClave(f.unir) ? "disabled" : ""}>${ui.nubeOcupada ? "Uniendo…" : "Unirme"}</button>`;
      break;
    }
    case "avisos": {
      title = "Alarma con la app cerrada";
      const perm = typeof Notification !== "undefined" ? Notification.permission : "na";
      const on = lsGet("ronda-avisos") && perm === "granted";
      if (!Nube.pushPosible || (esIOS() && !instalada())) {
        sub = "Primero instalá la app en este celular.";
        body = `<div class="aviso">${ic("install")}<div><b>${esIOS() ? "En iPhone" : "En este celular"}</b><p>${esIOS() ? "Abrí el link en Safari, tocá Compartir y elegí “Agregar a inicio”. Después abrí Ronda desde ese ícono y volvé acá." : "Este navegador no permite avisos con la app cerrada. Probá con Chrome."}</p></div></div>`;
      } else if (!Nube.activa) {
        sub = "La alarma con la app cerrada la manda el servidor del equipo.";
        body = `<div class="aviso info">${ic("info")}<div>Primero hay que activar <b>Usar en varios celulares</b>.</div></div>`;
        acts = `<button class="btn line" data-act="closeSheet">Cerrar</button><button class="btn" data-act="sheet" data-s="nube">Activar varios celulares</button>`;
      } else if (perm === "denied") {
        sub = "Los avisos están bloqueados para Ronda.";
        body = `<div class="aviso warn">${ic("alert")}<div>${esIOS() ? "Andá a Ajustes del iPhone → Notificaciones → Ronda y activá “Permitir notificaciones”." : "Activalos desde la configuración del navegador, en Notificaciones."}</div></div>`;
      } else if (!on) {
        sub = "A la hora de cada ronda te llega un aviso, aunque no tengas la app abierta.";
        body = `<div class="stack">
          <div class="row top"><span class="ic-c">${ic("bell")}</span><div><b>Suena como una notificación</b><div class="muted small">Con el sonido de notificaciones del celular. No suena si está en silencio o en No molestar.</div></div></div>
          <div class="row top"><span class="ic-c">${ic("alert")}</span><div><b>Y otro aviso si quedan tomas sin registrar</b><div class="muted small">A los ${S.cfg.margen} minutos de cada ronda.</div></div></div>
        </div>${ui.nubeErr ? `<p class="err" role="alert">${esc(ui.nubeErr)}</p>` : ""}`;
        acts = `<button class="btn line" data-act="avisosNo">Ahora no</button><button class="btn" data-act="avisosActivar" ${ui.nubeOcupada ? "disabled" : ""}>${ic("bell", "s")} ${ui.nubeOcupada ? "Activando…" : "Activar"}</button>`;
      } else {
        sub = "Está activada en este celular.";
        body = `${ui.pruebaEnviada ? `<div class="done-msg"><span class="ic">${ic("check")}</span><div><b>Cerrá la app ahora</b><span>En unos 15 segundos te llega el aviso de prueba.</span></div></div>` : `<p class="muted">Probala: tocá el botón, cerrá la app y esperá unos segundos.</p>`}`;
        acts = `<button class="btn line" data-act="avisosDesactivar">Desactivar</button><button class="btn" data-act="avisosProbar">${ic("bell", "s")} Probar</button>`;
      }
      break;
    }
    case "borrar":
      title = "¿Borrar todos los datos?"; sub = "Se borran personas, medicación, equipo e historial de este dispositivo. No se puede deshacer.";
      body = `<p class="muted small">Si querés conservarlos, primero hacé una copia de seguridad.</p><label class="field"><span>Escribí BORRAR para confirmar</span><input type="text" data-f="conf" value="${esc(f.conf || "")}" autocapitalize="characters"></label>`;
      acts = `<button class="btn line" data-act="closeSheet">Cancelar</button><button class="btn danger" data-act="borrarTodo" ${String(f.conf || "").trim().toUpperCase() === "BORRAR" ? "" : "disabled"}>${ic("trash", "s")} Borrar todo</button>`;
      break;
    case "export":
      title = "Copiar los datos"; sub = "En esta vista previa no se pueden descargar archivos. Copiá el contenido y pegalo en un archivo. En la app instalada se descarga directo.";
      body = `<textarea id="expText" readonly rows="8" style="font-size:13px;font-family:ui-monospace,monospace">${esc(f.exp.contenido)}</textarea><p class="faint xs">${esc(f.exp.nombre)}</p>`;
      acts = `<button class="btn line" data-act="closeSheet">Cerrar</button><button class="btn" data-act="copiarExport">Copiar</button>`;
      break;
    case "restore":
      title = "¿Restaurar esta copia?"; sub = `Copia del ${esc(f.restore?.fecha ? tsTexto(f.restore.fecha) : "—")}: ${plural(f.restore?.data?.personas?.length || 0, "persona")}, ${plural(f.restore?.data?.registros?.length || 0, "registro")}.`;
      body = `<div class="aviso warn">${ic("alert")}<div>Reemplaza todos los datos que hay ahora en este dispositivo.</div></div>`;
      acts = `<button class="btn line" data-act="closeSheet">Cancelar</button><button class="btn" data-act="restoreOk">Restaurar</button>`;
      break;
  }
  return `<div class="scrim" data-act="scrim"><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1"><div class="grab"></div>
    <div class="sh"><div class="grow"><h2 class="h2">${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ""}</div>${S.user?.cambiarPin && sh.s === "pin" ? "" : `<button class="iconbtn" data-act="closeSheet" aria-label="Cerrar">${ic("x")}</button>`}</div>
    ${body}${acts ? `<div class="acts">${acts}</div>` : ""}</div></div>`;
}

/* ---------- Alarma a pantalla completa ---------- */
function vAlarm() {
  const a = Alarm.activa; if (!a) return "";
  const ronda = a.kind === "ronda";
  return `<div class="alarm ${ronda ? "" : "atraso"}" role="alertdialog" aria-modal="true" tabindex="-1" aria-label="${ronda ? `Ronda de las ${esc(a.hora)}` : `Tomas atrasadas de las ${esc(a.hora)}`}">
    <div class="al-top"><span class="al-k">${a.prueba ? "Prueba de alarma" : ronda ? "Ronda actual" : "Ronda atrasada"}</span></div>
    <div class="al-mid">
      <h2 class="num">${esc(a.hora)}</h2>
      <p class="al-q">${plural(a.personas, "persona")} · ${plural(a.total, "toma sin registrar", "tomas sin registrar")}</p>
      <p class="al-who">${a.nombres.map((n) => `<span>${esc(n)}</span>`).join("")}</p>
      ${!a.prueba && Nube.activa && Nube.estado !== "ok" && Nube.estado !== "subiendo" ? `<p class="al-sin">Sin conexión. Este celular no pudo comprobar si otra persona ya registró esta ronda.</p>` : ""}
    </div>
    <div class="al-acts">
      <button class="al-posp" data-act="alarmVer">Registrar Ronda</button>
      <button class="al-ver" data-act="alarmPosponer">Posponer 10 minutos</button>
      <button class="al-off" data-act="alarmSilenciar">Apagar</button>
    </div>
  </div>`;
}

function vToast() {
  if (!ui.toast) return "";
  return `<div class="toast ${ui.toast.kind || ""}" role="status" aria-live="polite"><span class="t-ic" aria-hidden="true">${ic(ui.toast.kind === "bad" ? "alert" : ui.toast.kind === "info" ? "info" : "check", "s")}</span><div class="grow">${esc(ui.toast.msg)}</div>${ui.toast.undo ? `<button class="btn sm" data-act="undo">${ic("undo", "s")} Deshacer</button>` : ""}</div>`;
}
