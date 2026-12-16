// Pruebas de la revisión final (16/12/2026, compilación 26): lo que cambió en el servidor y en la app.
// Dos celulares contra la base Postgres local (mismas funciones SQL que el servidor). Solo datos ficticios.
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const nube = require('./srv/nube-local.js');
const O = require('path').join(__dirname, 'salida', 'rev5'); require('fs').mkdirSync(O, { recursive: true });
const SOLO = process.argv[2] || '';
const res = []; const ok = (n, c, d = '') => { res.push([c ? 'OK ' : 'FALLA', n, d]); console.log(c ? 'OK   ' : 'FALLA', '|', n, d ? '| ' + String(d).slice(0, 460) : ''); };
const URL = 'http://localhost:8765/ronda3/';
let nq = 0;
const sql = (q) => { const fs = require('fs'); const f = `/tmp/q5-${process.pid}-${++nq}.sql`; fs.writeFileSync(f, q); fs.chmodSync(f, 0o644); try { return execSync(`su postgres -c "psql -d ronda -At -v ON_ERROR_STOP=1 -f ${f}"`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } finally { try { fs.unlinkSync(f); } catch (e) {} } };
const rpc = (fn, args) => { const r = nube.rpc(fn, args); let body = null; try { body = JSON.parse(r.body); } catch (e) {} return { st: r.status, body, msg: body && body.message }; };
let b;
async function ctxNuevo(hora, fecha, conNube = true) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'America/Montevideo', locale: 'es-UY' });
  if (conNube) await nube.conectar(ctx); else await ctx.route(/supabase\.co/, (r) => r.abort());
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await p.clock.install({ time: new Date(`${fecha}T${hora}:00-03:00`) }); await p.clock.resume();
  return { ctx, p };
}
const sync = async (p) => { for (let i = 0; i < 6; i++) { await p.evaluate(async () => { for (let k = 0; Nube._corriendo && k < 50; k++) await new Promise((r) => setTimeout(r, 50)); await Nube.sincronizar(); }); if (await p.evaluate(() => !Object.keys(Nube.cola()).length)) break; } await p.evaluate(() => render()); };
const reg = (p, id) => p.evaluate((id) => { const r = S.reg.get(id); return r ? { estado: r.estado, horaReal: r.horaReal, por: r.por, conf: (r.conflicto || []).length, ed: (r.ediciones || []).length, seq: r._seq } : null; }, id);
const enServidor = (id) => { const x = sql(`select coalesce((select jsonb_build_object('estado', data->>'estado', 'borrado', borrado, 'ed', jsonb_array_length(coalesce(data->'ediciones', '[]'::jsonb)), 'por', data->>'por', 'seq', seq) from public.docs where tienda = 'registros' and id = '${id}'), 'null'::jsonb);`); return JSON.parse(x); };
const toastTxt = async (p) => (await p.locator('.toast').innerText().catch(() => '')).replace(/\n+/g, ' · ');
const abiertaDe = (p, n = 0) => p.evaluate((n) => { const ts = tomasDe(today()).filter((t) => abierta(estado(t)) && !t.r); return ts[n] && ts[n].id; }, n);
const hoyUy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Montevideo' }).format(new Date());
const masDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

async function preparar() {
  execSync(`sh "${__dirname}/srv/reset.sh" cierre ${process.env.SIN_REVISION ? 'sin-revision' : ''}; true`, { stdio: 'ignore' }); // SIN_REVISION=1: el servidor como estaba antes, para comprobar que estas pruebas detectan el problema
  const F = '2026-11-26';
  const a = await ctxNuevo('09:02', F); const A1 = a.p;
  await A1.goto(URL); await A1.waitForTimeout(1500);
  await A1.evaluate(async () => { ui.form = { nombre: 'Ana Admin', usuario: 'ana', pass: 'secreta1' }; await A.crearAdmin(); render(); });
  await A1.evaluate(async () => { Sound.play = () => {}; await cargarEjemplo(S.user.id); for (const r of rondasDe(today())) { Alarm.marcar('r' + r.hora); Alarm.marcar('a' + r.hora); } render(); });
  await A1.evaluate(async () => { await Nube.subirTodo(); }); await sync(A1);
  await A1.evaluate(async () => { A.sheet({ s: 'miembro' }); Object.assign(ui.form.u, { nombre: 'Bea Cuidadora', usuario: 'bea', pass: 'secreta2' }); await A.guardarMiembro(); ui.sheet = null; render(); }); await sync(A1);
  const bb = await ctxNuevo('09:02', F); const B1 = bb.p;
  await B1.goto(URL); await B1.waitForTimeout(1200);
  await B1.evaluate(async () => { Sound.play = () => {}; ui.form = { usuario: 'bea', pass: 'secreta2' }; await A.entrar(); for (const r of rondasDe(today())) { Alarm.marcar('r' + r.hora); Alarm.marcar('a' + r.hora); } render(); });
  ok('Preparación: dos celulares con sesión (Ana coordina, Bea cuida) y los mismos datos ficticios', await B1.evaluate(() => S.user && S.user.nombre === 'Bea Cuidadora' && S.personas.length === 9 && !!Nube.token) && await A1.evaluate(() => S.user.admin === true));
  return { a, bb, A1, B1, F };
}

/* ====================== LA APP ====================== */
async function laApp() {
  const { a, bb, A1, B1, F } = await preparar();

  // ---------- 1 · «Deshacer» solo para recordatorios ----------
  const id1 = await abiertaDe(B1, 0);
  await B1.evaluate((id) => { A.sheet({ s: 'cuando', id }); ui.form.horaReal = '09:01'; A.guardarCuando({ id }); render(); }, id1); await B1.waitForTimeout(250);
  let t = await toastTxt(B1);
  ok('1 · Registrar con otra hora: el aviso confirma y NO ofrece «Deshacer»', /dada a las 09:01/.test(t) && await B1.locator('.toast [data-act="undo"]').count() === 0, t);
  const id2 = await abiertaDe(B1, 0);
  await B1.evaluate((id) => { A.sheet({ s: 'nodio', id }); ui.form.motivo = 'Se negó a tomarla'; A.guardarNodio({ id }); render(); }, id2); await B1.waitForTimeout(250);
  t = await toastTxt(B1);
  ok('1 · «No se la di» con motivo: el aviso NO ofrece «Deshacer»', /Anotado: no se le dio/.test(t) && await B1.locator('.toast [data-act="undo"]').count() === 0, t);
  await B1.evaluate((id) => { A.sheet({ s: 'editreg', id }); ui.form.horaReal = '08:58'; A.guardarEdit({ id }); render(); }, id1); await B1.waitForTimeout(250);
  t = await toastTxt(B1);
  ok('1 · Corregir un registro: el aviso NO ofrece «Deshacer» y la corrección queda en el rastro', /Registro guardado/.test(t) && await B1.locator('.toast [data-act="undo"]').count() === 0 && (await reg(B1, id1)).ed === 1, t);
  await sync(B1);
  ok('1 · En el servidor quedan los dos registros cerrados y el rastro de la corrección', enServidor(id1).estado === 'dada' && enServidor(id1).ed === 1 && enServidor(id2).estado === 'nodada', JSON.stringify([enServidor(id1), enServidor(id2)]));

  // ---------- 2 · «Recordarme en…» sí se deshace ----------
  const id3 = await abiertaDe(B1, 0);
  await B1.evaluate((id) => { A.posponer({ id, n: 10 }); render(); }, id3); await B1.waitForTimeout(250);
  t = await toastTxt(B1);
  ok('2 · «Recordarme en 10 minutos»: el aviso dice que sigue sin registrar y ofrece «Deshacer»', /Te lo recuerdo a las 09:1\d\. Sigue sin registrar/.test(t) && await B1.locator('.toast [data-act="undo"]').count() === 1, t);
  await B1.screenshot({ path: `${O}/recordatorio-con-deshacer.png` });
  await sync(B1);
  ok('2 · El recordatorio llegó al servidor como «pospuesta» (no es un registro cerrado)', enServidor(id3).estado === 'pospuesta');
  await B1.locator('.toast [data-act="undo"]').click(); await B1.waitForTimeout(250);
  t = await toastTxt(B1);
  await sync(B1);
  ok('2 · «Deshacer» quita el recordatorio en el celular y en el servidor; la toma sigue pendiente', /se quitó el recordatorio/.test(t) && (await reg(B1, id3)) === null && enServidor(id3).borrado === true, JSON.stringify([t, await reg(B1, id3), enServidor(id3)]));

  // ---------- 3 · Carrera: deshacer un recordatorio cuando otra persona ya registró la toma ----------
  // 3a · Ana ya recibió el registro de Bea antes de tocar «Deshacer»
  await sync(A1); const id4 = await abiertaDe(A1, 0);
  await A1.evaluate((id) => { A.posponer({ id, n: 10 }); render(); }, id4); await sync(A1);
  await sync(B1);
  await B1.evaluate((id) => { darToma(id, '09:03'); render(); }, id4); await sync(B1); await sync(A1);
  const antes3 = await reg(A1, id4);
  await A1.evaluate(() => { A.undo(); render(); }); await A1.waitForTimeout(250);
  t = await toastTxt(A1); await sync(A1); await sync(B1);
  ok('3 · Ana (coordinación) pospone; Bea registra «Dada»; Ana toca «Deshacer» después: el registro de Bea NO se borra y la app lo dice',
    antes3 && antes3.estado === 'dada' && /No se deshizo: esa toma ya quedó registrada/.test(t) && (await reg(A1, id4)).estado === 'dada' && enServidor(id4).estado === 'dada' && enServidor(id4).borrado === false, JSON.stringify([antes3, t, enServidor(id4)]));
  await A1.screenshot({ path: `${O}/deshacer-no-borra-registro.png` });
  // 3b · Ana toca «Deshacer» sin haber visto todavía el registro de Bea: lo resuelve el servidor
  await sync(A1); const id5 = await abiertaDe(A1, 0);
  await A1.evaluate((id) => { A.posponer({ id, n: 10 }); render(); }, id5); await sync(A1);
  await sync(B1); await B1.evaluate((id) => { darToma(id, '09:04'); render(); }, id5); await sync(B1);
  await a.ctx.setOffline(true);
  await A1.evaluate(() => { A.undo(); render(); }); await A1.waitForTimeout(200);
  const local3b = await reg(A1, id5);
  await a.ctx.setOffline(false); await sync(A1); await sync(A1);
  ok('3 · Si Ana deshace sin haber visto el registro de Bea, el servidor descarta ese borrado y el celular de Ana recibe el registro que vale',
    local3b === null && enServidor(id5).estado === 'dada' && enServidor(id5).borrado === false && (await reg(A1, id5)).estado === 'dada' && sql(`select count(*) from public.eventos where id = '${id5}' and resultado = 'descartado';`) === '1', JSON.stringify([local3b, enServidor(id5), await reg(A1, id5)]));

  // ---------- 4 · Personas vacío para una cuidadora ----------
  const vacio = await B1.evaluate(() => { const g = S.personas; S.personas = []; ui.tab = 'personas'; render(); const tx = document.querySelector('#main').innerText.replace(/\n+/g, ' · '); const imp = document.querySelectorAll('#main [data-sub="importar"]').length; S.personas = g; ui.tab = 'hoy'; render(); return { tx, imp }; });
  ok('4 · Cuidadora con la lista de personas vacía: no se le ofrece importar la planilla; dice quién las carga', vacio.imp === 0 && /las carga coordinación/.test(vacio.tx), JSON.stringify(vacio));
  const vacioA = await A1.evaluate(() => { const g = S.personas; S.personas = []; ui.tab = 'personas'; render(); const imp = document.querySelectorAll('#main [data-sub="importar"]').length; S.personas = g; ui.tab = 'hoy'; render(); return imp; });
  ok('4 · Coordinación con la lista vacía sí ve «Importar planilla»', vacioA === 1);

  // ---------- 5 · Celular con la fecha adelantada ----------
  let FF = null, c5 = null;
  for (let n = 3; n <= 9 && !FF; n++) {
    const f = masDias(hoyUy(), n); const x = await ctxNuevo('09:02', f); await x.p.goto(URL); await x.p.waitForTimeout(900);
    await x.p.evaluate(async () => { Sound.play = () => {}; ui.form = { usuario: 'bea', pass: 'secreta2' }; await A.entrar(); for (const r of rondasDe(today())) { Alarm.marcar('r' + r.hora); Alarm.marcar('a' + r.hora); } render(); });
    if (await x.p.evaluate(() => tomasDe(today()).some((t) => abierta(estado(t))))) { FF = f; c5 = x; } else await x.ctx.close();
  }
  const C1 = c5.p; const id6 = await abiertaDe(C1, 0);
  await C1.evaluate((id) => { darToma(id, '09:02'); render(); }, id6);
  const antes5 = await C1.evaluate((id) => ({ r: S.reg.get(id)?.estado, sinEnviar: Nube.sinEnviar('registros', id) }), id6);
  await sync(C1); await C1.waitForTimeout(300);
  t = await toastTxt(C1);
  ok(`5 · Celular con la fecha ${FF} (adelantada): el registro no se guarda en el servidor, no queda en el celular como si estuviera anotado, y la app explica por qué`,
    antes5.r === 'dada' && antes5.sinEnviar && enServidor(id6) === null && (await reg(C1, id6)) === null && /la fecha de este celular está adelantada/.test(t) && await C1.evaluate(() => Nube.pendientes().size) === 0, JSON.stringify([antes5, enServidor(id6), await reg(C1, id6), t]));
  await C1.screenshot({ path: `${O}/fecha-adelantada.png` });
  ok('5 · Queda anotado en la bitácora del servidor como dato rechazado, sin copiar su contenido', sql(`select resultado || ' ' || (data->>'falla') from public.eventos where id = '${id6}';`) === 'datos fecha futura');
  await c5.ctx.close();

  // ---------- 6 · Sesión sin contacto durante 31 días ----------
  await sync(B1);
  sql(`update public.sesiones set visto = now() - interval '31 days' where staff = (select staff from public.cuentas where usuario = 'bea');`);
  await bb.ctx.setOffline(true);
  const id7 = await abiertaDe(B1, 0);
  await B1.evaluate((id) => { darToma(id, '09:06'); render(); }, id7);
  await bb.ctx.setOffline(false);
  await B1.evaluate(async () => { for (let k = 0; Nube._corriendo && k < 50; k++) await new Promise((r) => setTimeout(r, 50)); await Nube.sincronizar(); }); await B1.waitForTimeout(1200);
  const fuera = await B1.evaluate(async () => ({ user: !!S.user, msg: ui.loginMsg, cola: Nube.pendientes().size, tok: lsGet('ronda-token'), n: Object.values(await DB.dump()).reduce((n, l) => n + l.length, 0) }));
  ok('6 · Una sesión sin contacto con el servidor durante 31 días ya no vale: el celular vuelve a la entrada, sin datos guardados, y el registro sin enviar se conserva aparte', !fuera.user && /entrá de nuevo/.test(fuera.msg || '') && !fuera.tok && fuera.n === 0 && fuera.cola === 1, JSON.stringify(fuera));
  await B1.screenshot({ path: `${O}/sesion-vencida.png` });
  const vuelve = await B1.evaluate(async () => { ui.form = { usuario: 'bea', pass: 'secreta2' }; await A.entrar(); render(); return { u: S.user && S.user.nombre }; }); await sync(B1);
  ok('6 · Al entrar de nuevo, el registro que había quedado sin enviar sube', vuelve.u === 'Bea Cuidadora' && enServidor(id7).estado === 'dada' && await B1.evaluate(() => Nube.pendientes().size) === 0, JSON.stringify([vuelve, enServidor(id7)]));

  // ---------- 7 · «No vino» cambiado desde dos celulares ----------
  await sync(A1); await sync(B1);
  const pid = await A1.evaluate(() => { const t = tomasDe(today()).find((t) => abierta(estado(t))); return t.p.id; });
  await A1.evaluate((pid) => { A.ausencia({ pid, ok: 1 }); render(); }, pid); await sync(A1); await sync(B1);       // Ana: no vino
  await A1.evaluate((pid) => { A.ausencia({ pid }); render(); }, pid); await sync(A1);                                // Ana: sí vino
  await A1.evaluate((pid) => { A.ausencia({ pid, ok: 1 }); render(); }, pid); await sync(A1);                         // Ana: no vino (otra vez)
  await B1.evaluate((pid) => { A.ausencia({ pid }); ui.toast = null; render(); }, pid);                                // Bea, sin haber visto lo último: sí vino
  await sync(B1); await B1.waitForTimeout(300);
  t = await toastTxt(B1);
  ok('7 · Dos celulares cambian «No vino» de la misma persona sin verse: no se pisa lo último y el aviso habla de quién vino, no de «una toma»', /quién vino hoy/.test(t) && !/toma/.test(t) && await B1.evaluate((pid) => ausente(today(), pid), pid) === true, t);

  // ---------- 8 · Recordatorio sobre un registro quitado, y «Quitar el recordatorio» ----------
  // Las tomas de las 09:00 ya quedaron registradas en las pruebas anteriores: los dos celulares pasan a las 13:02 (ronda actual de las 13:00)
  for (const P of [A1, B1]) { await P.clock.setSystemTime(new Date(`${F}T13:02:00-03:00`)); await P.evaluate(() => { ui.toast = null; ui.sheet = null; goTab('hoy'); render(); }); }
  const id8 = await abiertaDe(B1, 0);
  // Coordinación anota la toma y después quita ese registro con motivo (el servidor lo permite a coordinación)
  await A1.evaluate((id) => { darToma(id, '13:02'); anularReg(id, 'Lo anoté antes de dársela'); render(); }, id8); await sync(A1); await sync(B1);
  await B1.evaluate((id) => { A.irRonda({ h: id.split('|')[2] }); render(); }, id8);
  const tarjeta8 = () => B1.evaluate((id) => { const b = document.querySelector(`[data-s="otra"][data-id="${id}"]`); const c = b && b.closest('.pc'); return c ? c.innerText.replace(/\n+/g, ' · ') : ''; }, id8);
  const antes8 = await tarjeta8();
  await B1.locator(`[data-s="otra"][data-id="${id8}"]`).first().click(); await B1.waitForTimeout(200);
  await B1.locator('.sheet .opt[data-act="posponer"][data-n="10"]').click(); await B1.waitForTimeout(250); await sync(B1);
  const con8 = await tarjeta8(); await B1.screenshot({ path: `${O}/quitado-con-recordatorio.png` });
  ok('8 · Registro quitado y después «Recordarme en 10 minutos»: el aviso «Registro quitado… confirmalo antes de registrar» sigue en la tarjeta', /Registro quitado/.test(antes8) && /Registro quitado/.test(con8) && /confirmalo con/.test(con8) && /Recordatorio 13:12/.test(con8), con8.slice(0, 300));
  ok('8 · En el servidor el recordatorio conserva el aviso de lo que se quitó y el rastro', enServidor(id8).estado === 'pospuesta' && enServidor(id8).ed === 1 && sql(`select jsonb_typeof(data->'quitado') from public.docs where id = '${id8}';`) === 'object', JSON.stringify(enServidor(id8)));
  await B1.evaluate(() => { ui.toast = null; goTab('historial'); render(); });
  const hist8 = await B1.evaluate(() => document.querySelector('#main').innerText.includes('Registro quitado'));
  ok('8 · El historial también lo sigue mostrando como registro quitado', hist8 === true);
  await B1.evaluate((id) => { goTab('hoy'); A.irRonda({ h: id.split('|')[2] }); render(); }, id8);
  await B1.locator(`[data-s="otra"][data-id="${id8}"]`).first().click(); await B1.waitForTimeout(200);
  const opc8 = await B1.locator('.sheet [data-act="quitarRecordatorio"]').innerText().catch(() => '');
  await B1.screenshot({ path: `${O}/quitar-el-recordatorio.png` });
  await B1.locator('.sheet [data-act="quitarRecordatorio"]').click(); await B1.waitForTimeout(250);
  t = await toastTxt(B1); await sync(B1);
  const loc8 = await B1.evaluate((id) => { const r = S.reg.get(id); return r ? { estado: r.estado, quitado: !!r.quitado, posp: r.posp, ed: (r.ediciones || []).length } : null; }, id8);
  ok('8 · «Otra opción» ofrece «Quitar el recordatorio» en cualquier momento, con la hora para la que estaba puesto', /Quitar el recordatorio/.test(opc8) && /Estaba puesto para las 13:12/.test(opc8), opc8.replace(/\n+/g, ' · '));
  ok('8 · Al quitarlo, la toma vuelve a «registro quitado» con su rastro, en el celular y en el servidor (no se borra)', /se quitó el recordatorio/.test(t) && loc8 && loc8.estado === 'anulada' && loc8.quitado && loc8.ed === 1 && enServidor(id8).estado === 'anulada' && enServidor(id8).borrado === false && enServidor(id8).ed === 1 && /Registro quitado/.test(await tarjeta8()), JSON.stringify([t, loc8, enServidor(id8)]));
  // recordatorio común (sin historia): quitarlo lo borra, como «Deshacer»
  const id9 = await abiertaDe(B1, 0);
  await B1.evaluate((id) => { ui.toast = null; A.posponer({ id, n: 30 }); ui.toast = null; A.irRonda({ h: id.split('|')[2] }); render(); }, id9); await sync(B1);
  ok('8 · Un recordatorio común llega al servidor como «pospuesta»', enServidor(id9).estado === 'pospuesta');
  await B1.locator(`[data-s="otra"][data-id="${id9}"]`).first().click(); await B1.waitForTimeout(200);
  await B1.locator('.sheet [data-act="quitarRecordatorio"]').click(); await B1.waitForTimeout(250); await sync(B1);
  ok('8 · Quitar un recordatorio común (sin historia) deja la toma pendiente, sin registro, en el celular y en el servidor', (await reg(B1, id9)) === null && enServidor(id9).borrado === true, JSON.stringify([await reg(B1, id9), enServidor(id9)]));
  await B1.locator(`[data-s="otra"][data-id="${id9}"]`).first().click(); await B1.waitForTimeout(200);
  ok('8 · Sin recordatorio puesto, la opción «Quitar el recordatorio» no aparece', await B1.locator('.sheet [data-act="quitarRecordatorio"]').count() === 0 && await B1.locator('.sheet .opt[data-act="posponer"]').count() === 3);
  await B1.evaluate(() => { A.closeSheet(); render(); });

  ok('Sin errores de JavaScript en ningún celular', A1.errs.length + B1.errs.length + C1.errs.length === 0, [...A1.errs, ...B1.errs, ...C1.errs].join(' | '));
  await a.ctx.close(); await bb.ctx.close();
}

/* ====================== EL SERVIDOR ====================== */
async function elServidor() {
  const { a, bb } = await preparar(); await a.ctx.close(); await bb.ctx.close();
  const hoy = hoyUy();
  const tA = rpc('ronda_entrar2', { p_usuario: 'ana', p_pass: 'secreta1' }).body.token;
  let tB = rpc('ronda_entrar2', { p_usuario: 'bea', p_pass: 'secreta2' }).body.token;
  const idBea = sql(`select staff from public.cuentas where usuario = 'bea';`), idAna = sql(`select staff from public.cuentas where usuario = 'ana';`);
  const subir = (tok, docs) => rpc('ronda_subir2', { p_token: tok, p_docs: docs });
  const R = (id, extra = {}) => { const [fecha, medId, hora] = id.split('|'); return { id, fecha, medId, hora, pid: 'p-julio', estado: 'dada', horaReal: hora, por: idBea, ts: Date.now(), ...extra }; };
  const doc = (id, extra, base = null) => ({ tienda: 'registros', id, base, data: R(id, extra) });

  // ---------- S1 · Forma de los datos ----------
  const malos = [
    ['estado que no existe', doc(`${hoy}|m-a|09:00`, { estado: 'tomada' }), 'estado'],
    ['hora real 25:00', doc(`${hoy}|m-a|09:00`, { horaReal: '25:00' }), 'hora'],
    ['identificador sin hora', { tienda: 'registros', id: `${hoy}|m-a`, base: null, data: { id: `${hoy}|m-a`, estado: 'dada' } }, 'id'],
    ['identificador con HTML', { tienda: 'registros', id: `${hoy}|<b>|09:00`, base: null, data: { id: `${hoy}|<b>|09:00`, estado: 'dada' } }, 'id'],
    ['el dato dice otro remedio que el identificador', doc(`${hoy}|m-a|09:00`, { medId: 'm-otro' }), 'id'],
    ['fecha que no existe (30 de febrero)', doc('2026-02-30|m-a|09:00'), 'fecha'],
    ['fecha tres días adelante', doc(`${masDias(hoy, 3)}|m-a|09:00`), 'fecha futura'],
    ['nota de 3.000 caracteres', doc(`${hoy}|m-a|09:00`, { nota: 'x'.repeat(3000) }), 'texto'],
    ['registro de 70 KB', doc(`${hoy}|m-a|09:00`, { relleno: 'x'.repeat(70000) }), 'tamaño'],
    ['rastro que no es una lista', doc(`${hoy}|m-a|09:00`, { ediciones: 'ninguna' }), 'forma'],
    ['dato que no es un objeto', { tienda: 'registros', id: `${hoy}|m-a|09:00`, base: null, data: 'dada' }, 'forma'],
    ['ausencia de otra persona que la del identificador', { tienda: 'ausencias', id: `${hoy}|p-julio`, base: null, data: { id: `${hoy}|p-julio`, fecha: hoy, pid: 'p-elena' } }, 'id'],
  ];
  const r1 = subir(tB, [...malos.map((m) => m[1]), doc(`${hoy}|m-bueno|09:00`)]);
  const rech = (r1.body && r1.body.rechazados) || [];
  ok(`S1 · ${malos.length} registros mal formados en un mismo envío: ninguno se guarda, cada uno vuelve con su motivo, y el registro bueno del mismo envío sí se guarda`,
    r1.st === 200 && rech.length === malos.length && malos.every((m, k) => rech[k] && rech[k].motivo === 'datos' && rech[k].detalle === m[2]) && r1.body.aceptados.length === 1 && sql(`select count(*) from public.docs where tienda in ('registros','ausencias') and (id like '${hoy}|m-a%' or id like '%<b>%' or id like '2026-02-30%' or id like '${masDias(hoy, 3)}%' or id = '${hoy}|p-julio');`) === '0',
    JSON.stringify(rech.map((x) => x.detalle)) + ' · aceptados ' + (r1.body && r1.body.aceptados.length));
  const malosAdmin = [
    ['horario 29:00 en un remedio', { tienda: 'meds', id: 'm-malo', data: { id: 'm-malo', pid: 'p-julio', nombre: 'Prueba', horas: ['09:00', '29:00'] } }, 'hora'],
    ['tramo de horario con fecha inválida', { tienda: 'meds', id: 'm-malo', data: { id: 'm-malo', pid: 'p-julio', nombre: 'Prueba', horas: ['09:00'], horarios: [{ desde: 'ayer', horas: ['09:00'] }] } }, 'hora'],
    ['usuario con «admin» escrito como texto', { tienda: 'staff', id: 'u-malo', data: { id: 'u-malo', nombre: 'Intrusa', admin: 'si' } }, 'forma'],
    ['tiempo «atrasada» escrito como texto', { tienda: 'kv', id: 'cfg', data: { id: 'cfg', margen: 'treinta' } }, 'tiempos'],
    ['tiempo «sin registrar» de 5.000 minutos', { tienda: 'kv', id: 'cfg', data: { id: 'cfg', limite: 5000 } }, 'tiempos'],
    ['persona sin nombre', { tienda: 'personas', id: 'p-malo', data: { id: 'p-malo', dias: [1] } }, 'nombre'],
  ];
  const cfgAntes = sql(`select data::text from public.docs where tienda = 'kv' and id = 'cfg';`);
  const r1b = subir(tA, malosAdmin.map((m) => m[1]));
  const rechb = (r1b.body && r1b.body.rechazados) || [];
  ok(`S1 · Coordinación tampoco puede guardar datos mal formados (${malosAdmin.length} casos: horarios, permisos, tiempos, personas); los ajustes del centro no cambian`,
    rechb.length === malosAdmin.length && malosAdmin.every((m, k) => rechb[k] && rechb[k].motivo === 'datos' && rechb[k].detalle === m[2]) && sql(`select count(*) from public.docs where id in ('m-malo','u-malo','p-malo');`) === '0' && sql(`select data::text from public.docs where tienda = 'kv' and id = 'cfg';`) === cfgAntes, JSON.stringify(rechb.map((x) => x.detalle)));
  const noLista = rpc('ronda_subir2', { p_token: tB, p_docs: { tienda: 'registros' } });
  ok('S1 · Un envío que no es una lista se rechaza entero', noLista.st === 400 && /datos/.test(noLista.msg || ''), noLista.msg);
  ok('S1 · La bitácora anota cada rechazo con su motivo y sin copiar el contenido', sql(`select count(*) || ' ' || coalesce(max(length(data::text)), 0) from public.eventos where resultado = 'datos';`).split(' ')[0] === String(malos.length + malosAdmin.length) && +sql(`select coalesce(max(length(data::text)), 0) from public.eventos where resultado = 'datos';`) < 60);

  // ---------- S2 · Un registro cerrado no se borra ----------
  const idc = `${hoy}|m-cerrado|09:00`;
  let r = subir(tB, [doc(idc)]); const seq1 = r.body.aceptados[0].seq;
  r = subir(tB, [{ tienda: 'registros', id: idc, base: seq1, data: null, borrado: true }]);
  ok('S2 · Borrar un registro «Dada» propio, del día: el servidor no lo aplica y devuelve el registro que vale', r.body.aceptados.length === 0 && r.body.conflictos.length === 1 && r.body.conflictos[0].silencioso === true && r.body.conflictos[0].data.estado === 'dada' && enServidor(idc).borrado === false, JSON.stringify(r.body).slice(0, 200));
  r = subir(tA, [{ tienda: 'registros', id: idc, base: seq1, data: null, borrado: true }]);
  ok('S2 · Coordinación tampoco puede borrarlo', r.body.aceptados.length === 0 && enServidor(idc).estado === 'dada' && enServidor(idc).borrado === false);
  // quitar con motivo (anulada) sigue funcionando y deja rastro
  const quit = R(idc, { estado: 'anulada', posp: null, quitado: { por: idBea, ts: Date.now(), motivo: 'Lo anoté antes de dársela', antes: { estado: 'dada', horaReal: '09:00', por: idBea } }, ediciones: [{ por: idBea, ts: 1, accion: 'anulada', motivo: 'Lo anoté antes de dársela', antes: { estado: 'dada', horaReal: '09:00', por: idBea } }] });
  r = subir(tB, [{ tienda: 'registros', id: idc, base: seq1, data: quit }]); const seq2 = r.body.aceptados[0] && r.body.aceptados[0].seq;
  ok('S2 · Quitar el registro con motivo sigue siendo posible para quien lo anotó, el mismo día', !!seq2 && enServidor(idc).estado === 'anulada' && enServidor(idc).ed === 1);
  r = subir(tA, [{ tienda: 'registros', id: idc, base: seq2, data: null, borrado: true }]);
  ok('S2 · Un registro quitado tampoco se borra: el aviso de lo que se quitó no puede desaparecer', enServidor(idc).estado === 'anulada' && enServidor(idc).borrado === false);
  const idp = `${hoy}|m-posp|09:00`;
  r = subir(tB, [doc(idp, { estado: 'pospuesta', posp: '09:20', horaReal: '' })]);
  r = subir(tB, [{ tienda: 'registros', id: idp, base: r.body.aceptados[0].seq, data: null, borrado: true }]);
  ok('S2 · Un recordatorio («pospuesta») sí se puede borrar: no es un registro', r.body.aceptados.length === 1 && enServidor(idp).borrado === true);
  // un recordatorio puesto sobre un registro quitado: el aviso y el rastro se conservan, y ese recordatorio no se borra
  r = subir(tB, [{ tienda: 'registros', id: idc, base: seq2, data: R(idc, { estado: 'pospuesta', posp: '09:30', horaReal: '' }) }]);
  const seq3 = r.body.aceptados[0] && r.body.aceptados[0].seq;
  const tras3 = sql(`select (data->>'estado') || ' ' || coalesce(jsonb_typeof(data->'quitado'), 'nada') || ' ' || jsonb_array_length(coalesce(data->'ediciones', '[]'::jsonb)) || ' ' || coalesce(data->'quitado'->>'motivo', '') from public.docs where id = '${idc}';`);
  ok('S2 · Un recordatorio sobre un registro quitado: el servidor conserva el aviso de lo que se quitó y el rastro, aunque el celular no los mande', !!seq3 && tras3 === 'pospuesta object 1 Lo anoté antes de dársela', tras3);
  r = subir(tB, [{ tienda: 'registros', id: idc, base: seq3, data: null, borrado: true }]);
  ok('S2 · Ese recordatorio no se puede borrar (se llevaría el rastro): el servidor lo descarta y devuelve lo que vale', r.body.aceptados.length === 0 && r.body.conflictos.length === 1 && enServidor(idc).borrado === false && enServidor(idc).estado === 'pospuesta', JSON.stringify(r.body).slice(0, 200));
  r = subir(tB, [{ tienda: 'registros', id: idc, base: seq3, data: R(idc, { estado: 'anulada', posp: null, horaReal: '', quitado: quit.quitado, ediciones: quit.ediciones }) }]);
  ok('S2 · Quitar ese recordatorio lo devuelve a «registro quitado», con su rastro (lo que hace la app)', r.body.aceptados.length === 1 && enServidor(idc).estado === 'anulada' && enServidor(idc).ed === 1 && enServidor(idc).borrado === false);
  const ide = `${hoy}|m-rastro2|09:00`;
  r = subir(tB, [doc(ide, { estado: 'anulada', horaReal: '', ediciones: [{ por: idBea, ts: 5, accion: 'conflicto', antes: { estado: 'dada', horaReal: '09:00', por: idBea } }] })]);
  r = subir(tB, [{ tienda: 'registros', id: ide, base: r.body.aceptados[0].seq, data: R(ide, { estado: 'pospuesta', posp: '09:40', horaReal: '' }) }]);
  r = subir(tB, [{ tienda: 'registros', id: ide, base: r.body.aceptados[0] && r.body.aceptados[0].seq, data: null, borrado: true }]);
  ok('S2 · Un recordatorio sobre una toma con correcciones anteriores tampoco se borra', r.body.aceptados.length === 0 && enServidor(ide).borrado === false && enServidor(ide).ed === 1, JSON.stringify(enServidor(ide)));
  // quitar un registro ajeno sigue prohibido a una cuidadora
  const ida = `${hoy}|m-ajeno|09:00`;
  r = subir(tA, [doc(ida, { por: idAna })]);
  r = subir(tB, [{ tienda: 'registros', id: ida, base: r.body.aceptados[0].seq, data: R(ida, { estado: 'anulada', por: idAna, quitado: { por: idBea, ts: 1, motivo: 'Otro motivo' } }) }]);
  ok('S2 · Una cuidadora no puede quitar el registro que anotó otra persona', r.body.aceptados.length === 0 && r.body.conflictos[0].motivo === 'permiso' && enServidor(ida).estado === 'dada');

  // ---------- S3 · El rastro de correcciones solo crece ----------
  const idr = `${hoy}|m-rastro|09:00`;
  r = subir(tB, [doc(idr)]); let s = r.body.aceptados[0].seq;
  const e1 = { por: idBea, ts: 11, antes: { estado: 'dada', horaReal: '09:00', por: idBea } };
  r = subir(tB, [doc(idr, { horaReal: '09:10', ediciones: [e1] }, s)]); s = r.body.aceptados[0].seq;
  const e2 = { por: idBea, ts: 22, antes: { estado: 'dada', horaReal: '09:10', por: idBea } };
  r = subir(tB, [doc(idr, { horaReal: '09:20', ediciones: [e1, e2] }, s)]); s = r.body.aceptados[0].seq;
  r = subir(tB, [doc(idr, { horaReal: '09:00' }, s)]); s = r.body.aceptados[0].seq;                       // manda el registro «limpio», sin rastro
  const tras1 = sql(`select jsonb_array_length(data->'ediciones') || ' ' || (data->'ediciones'->0->>'ts') || ' ' || (data->'ediciones'->1->>'ts') from public.docs where id = '${idr}';`);
  ok('S3 · Un celular manda el registro sin sus correcciones anteriores: el servidor las conserva', tras1 === '2 11 22', tras1);
  const e1falso = { ...e1, antes: { estado: 'nodada', por: idAna } };
  r = subir(tB, [doc(idr, { ediciones: [e1falso, e2] }, s)]);
  const tras2 = sql(`select jsonb_array_length(data->'ediciones') || ' ' || (data->'ediciones'->0->'antes'->>'estado') || ' ' || (data->'ediciones'->2->'antes'->>'estado') from public.docs where id = '${idr}';`);
  ok('S3 · Un celular manda una corrección vieja cambiada: la original queda como estaba y la versión cambiada se agrega aparte, a la vista', tras2 === '3 dada nodada', tras2);

  // ---------- S4 · Ingreso ----------
  sql(`insert into public.intentos (usuario) select 'inventado' || g from generate_series(1, 2000) g;`);
  const resp = []; for (let k = 0; k < 9; k++) { const x = rpc('ronda_entrar2', { p_usuario: 'bea', p_pass: 'mala' + k }); resp.push(x.st === 200 ? 'no' : /muchos/.test(x.msg || '') ? 'BLOQUEO' : 'error'); }
  ok('S4 · Con la tabla de intentos llena (2.000 usuarios inventados), la cuenta real igual se bloquea al noveno intento fallido', resp.slice(0, 8).every((x) => x === 'no') && resp[8] === 'BLOQUEO' && sql(`select count(*) from public.intentos where usuario = 'bea';`) === '8', resp.join(' '));
  const bien = rpc('ronda_entrar2', { p_usuario: 'bea', p_pass: 'secreta2' });
  ok('S4 · Durante el bloqueo ni la contraseña correcta entra', bien.st === 400 && /muchos/.test(bien.msg || ''));
  const inv = rpc('ronda_entrar2', { p_usuario: 'nadie', p_pass: 'x' });
  ok('S4 · Un usuario inventado, con la tabla llena: responde «incorrecto» y la tabla no crece', inv.st === 200 && inv.body === null && sql(`select count(*) from public.intentos;`) === '2008');
  sql(`update public.intentos set cuando = now() - interval '16 minutes' where usuario = 'bea';`);
  const pasa = rpc('ronda_entrar2', { p_usuario: 'bea', p_pass: 'secreta2' });
  ok('S4 · Pasados los 15 minutos, la contraseña correcta vuelve a entrar', pasa.st === 200 && !!pasa.body.token);
  sql(`delete from public.intentos;`);
  // cuenta vieja, guardada con cifrado de costo 6
  sql(`update public.cuentas set hash = extensions.crypt('secreta2', extensions.gen_salt('bf', 6)) where usuario = 'bea';`);
  const h0 = sql(`select substr(hash, 1, 7) from public.cuentas where usuario = 'bea';`);
  const viejo = rpc('ronda_entrar2', { p_usuario: 'bea', p_pass: 'secreta2' }); tB = viejo.body && viejo.body.token;
  const h1 = sql(`select substr(hash, 1, 7) from public.cuentas where usuario = 'bea';`);
  const otra = rpc('ronda_entrar2', { p_usuario: 'bea', p_pass: 'secreta2' });
  ok('S4 · Una cuenta guardada con el cifrado anterior entra, y su contraseña queda guardada con el actual (sin cambiar la contraseña)', h0 === '$2a$06$' && !!tB && h1 === '$2a$10$' && otra.st === 200 && !!otra.body.token, `${h0} → ${h1}`);

  // ---------- S5 · Sesiones ----------
  const visto = (tok) => sql(`select extract(epoch from now() - visto)::int from public.sesiones where token_hash = public.ronda_hash('${tok}');`);
  sql(`update public.sesiones set visto = now() - interval '29 days' where token_hash = public.ronda_hash('${tB}');`);
  const b29 = rpc('ronda_bajar2', { p_token: tB, p_desde: 999999 });
  ok('S5 · Sesión con 29 días sin contacto: vale, y bajar datos la deja al día', b29.st === 200 && +visto(tB) < 60, `visto hace ${visto(tB)} s`);
  sql(`update public.sesiones set visto = now() - interval '29 days' where token_hash = public.ronda_hash('${tB}');`);
  const a29 = rpc('ronda_alarmas', { p_token: tB, p_dias: 1 });
  ok('S5 · La consulta de alarmas (celular Android con la app cerrada) también cuenta como uso: la sesión no vence mientras el celular siga consultando', a29.st === 200 && Array.isArray(a29.body.rondas) && +visto(tB) < 60);
  sql(`update public.sesiones set visto = now() - interval '31 days' where token_hash = public.ronda_hash('${tB}');`);
  const v = ['ronda_bajar2', 'ronda_alarmas'].map((f) => rpc(f, f === 'ronda_bajar2' ? { p_token: tB, p_desde: 0 } : { p_token: tB, p_dias: 1 })); const v3 = subir(tB, []);
  ok('S5 · Sesión con 31 días sin contacto: no sirve para bajar, subir ni consultar alarmas', [...v, v3].every((x) => x.st === 400 && /sesion vencida/.test(x.msg || '')), [...v, v3].map((x) => x.msg).join(' | '));
  tB = rpc('ronda_entrar2', { p_usuario: 'bea', p_pass: 'secreta2' }).body.token;
  ok('S5 · Al entrar de nuevo, las sesiones vencidas se borran del servidor', sql(`select count(*) from public.sesiones where visto < now() - interval '30 days';`) === '0');

  // ---------- S6 · Las alarmas no se rompen por un dato mal guardado ----------
  const centro = sql(`select centro from public.cuentas where usuario = 'ana';`);
  const antesAl = rpc('ronda_alarmas', { p_token: tB, p_dias: 7 }).body.rondas.length;
  sql(`insert into public.docs (centro, tienda, id, data) values ('${centro}', 'meds', 'm-viejo', '{"id":"m-viejo","pid":"p-julio","nombre":"Dato viejo","horas":["29:00","07:15"],"activo":true}'::jsonb);
       update public.docs set data = data || '{"margen":"mucho"}'::jsonb where centro = '${centro}' and tienda = 'kv' and id = 'cfg';
       update public.docs set data = data || '{"admin":"true"}'::jsonb where centro = '${centro}' and tienda = 'staff' and id = '${idBea}';`);
  const al = rpc('ronda_alarmas', { p_token: tB, p_dias: 7 });
  ok('S6 · Con un horario «29:00» y un tiempo «mucho» ya guardados (datos anteriores a esta revisión), la consulta de alarmas responde: ignora ese horario, usa el tiempo por defecto y suma la ronda válida',
    al.st === 200 && al.body.margen === 30 && al.body.rondas.length > antesAl && al.body.rondas.some((x) => x.hora === '07:15') && !al.body.rondas.some((x) => x.hora === '29:00'), al.msg || `margen ${al.body.margen} · ${al.body.rondas.length} rondas`);
  const noAdmin = subir(tB, [{ tienda: 'staff', id: 'u-nueva', data: { id: 'u-nueva', nombre: 'Nueva', admin: true } }]);
  ok('S6 · «admin» guardado como texto no da permisos de coordinación (y no rompe la sesión)', noAdmin.st === 200 && noAdmin.body.rechazados.length === 1 && noAdmin.body.rechazados[0].motivo === 'permiso');

  // ---------- S7 · El centro nunca se queda sin coordinación ----------
  const staffDe = (id) => JSON.parse(sql(`select data::text from public.docs where centro = '${centro}' and tienda = 'staff' and id = '${id}';`) || 'null');
  const esAdmin = (id) => sql(`select coalesce(data->'admin' = 'true'::jsonb, false) from public.docs where centro = '${centro}' and tienda = 'staff' and id = '${id}';`) === 't';
  const cuentaActiva = (u) => sql(`select activo from public.cuentas where usuario = '${u}';`) === 't';
  const ana0 = staffDe(idAna);
  const s1 = subir(tA, [{ tienda: 'staff', id: idAna, data: { ...ana0, admin: false } }]);
  const s2 = subir(tA, [{ tienda: 'staff', id: idAna, data: { ...ana0, activo: false } }]);
  const s3 = subir(tA, [{ tienda: 'staff', id: idAna, data: null, borrado: true }]);
  ok('S7 · Coordinación no puede quitarse a sí misma la coordinación, el acceso ni el usuario (la app tampoco lo deja)',
    [s1, s2, s3].every((x) => x.st === 200 && x.body.rechazados.length === 1 && x.body.rechazados[0].motivo === 'coordinacion') && esAdmin(idAna), [s1, s2, s3].map((x) => x.msg || JSON.stringify(x.body.rechazados)).join(' | '));
  const c1 = rpc('ronda_cuenta_guardar2', { p_token: tA, p_staff: idAna, p_usuario: 'ana', p_pass: null, p_activo: false });
  ok('S7 · Tampoco puede apagar su propia cuenta', c1.st >= 400 && /ultima coordinacion/.test(c1.msg || '') && cuentaActiva('ana'), c1.msg || c1.st);
  const bea0 = staffDe(idBea);
  const s4 = subir(tA, [{ tienda: 'staff', id: idBea, data: { ...bea0, admin: true } }]);
  const s5 = subir(tB, [{ tienda: 'staff', id: idAna, data: { ...ana0, admin: false } }]);
  ok('S7 · Con dos personas de coordinación, una le puede quitar la coordinación a la otra', s4.body.aceptados.length === 1 && s5.body.aceptados.length === 1 && esAdmin(idBea) && !esAdmin(idAna), JSON.stringify([s4.body.rechazados, s5.body.rechazados]));
  const s6 = subir(tB, [{ tienda: 'staff', id: idBea, data: { ...staffDe(idBea), admin: false } }]);
  const c2 = rpc('ronda_cuenta_guardar2', { p_token: tB, p_staff: idBea, p_usuario: 'bea', p_pass: null, p_activo: false });
  ok('S7 · La última persona de coordinación no puede dejar de serlo ni apagar su cuenta: el centro no se queda sin nadie que administre', s6.body.rechazados.length === 1 && s6.body.rechazados[0].motivo === 'coordinacion' && /ultima coordinacion/.test(c2.msg || '') && esAdmin(idBea) && cuentaActiva('bea'), (c2.msg || c2.st) + ' ' + JSON.stringify(s6.body.rechazados));
  const s7 = subir(tA, [{ tienda: 'staff', id: idAna, data: { ...ana0, admin: true } }]);
  ok('S7 · Quien dejó de ser coordinación no puede volver a darse el permiso', s7.body.rechazados.length === 1 && s7.body.rechazados[0].motivo === 'permiso' && !esAdmin(idAna));
}

(async () => {
  b = await chromium.launch();
  try { if (SOLO !== 'servidor') await laApp(); if (SOLO !== 'app') await elServidor(); } catch (e) { ok('LA PRUEBA SE CORTÓ', false, (e.stack || e.message).split('\n').slice(0, 3).join(' ')); }
  await b.close();
  console.log(`\n${res.filter((r) => r[0] !== 'OK ').length} fallas de ${res.length}`);
  require('fs').writeFileSync(`${O}/pruebas-revision-final${SOLO ? '-' + SOLO : ''}${process.env.SIN_REVISION ? '-servidor-anterior' : ''}.txt`, res.map((r) => r.join(' | ')).join('\n') + '\n');
})();
