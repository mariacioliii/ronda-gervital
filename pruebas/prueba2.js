// Pruebas de la revisión final: una sola pantalla (lógica nueva) y dos celulares contra la base local.
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const nube = require('./srv/nube-local.js');
const O = require('path').join(__dirname, 'salida', 'despues2'); require('fs').mkdirSync(O, { recursive: true }); const SOLO = process.argv[2] || '';
const res = []; const ok = (n, c, d = '') => { res.push([c ? 'OK ' : 'FALLA', n, d]); console.log(c ? 'OK   ' : 'FALLA', '|', n, d ? '| ' + d : ''); };
const URL = 'http://localhost:8765/ronda3/';
let b;
async function ctxNuevo(hora, fecha, conNube) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'America/Montevideo', locale: 'es-UY' });
  if (conNube) await nube.conectar(ctx); else await ctx.route(/supabase\.co/, (r) => r.abort());
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await p.clock.install({ time: new Date(`${fecha}T${hora}:00-03:00`) }); await p.clock.resume();
  return { ctx, p };
}
async function local(hora = '09:02', fecha = '2026-11-26', q = '') {
  const { ctx, p } = await ctxNuevo(hora, fecha, false);
  await p.goto(URL + q); await p.waitForTimeout(700);
  await p.evaluate(async () => { await cargarEjemplo('u-martin'); await loadAll(); const u = staffById('u-lucia'); u.usuario = 'lucia'; iniciarSesion(u, true); Sound.play = function (k) { window._sono = (window._sono || []).concat(k); }; Alarm.cerrar(); for (const r of rondasDe(today())) { Alarm.marcar('r' + r.hora); Alarm.marcar('a' + r.hora); } render(); });
  return { ctx, p };
}
const act = (p, n, d) => p.evaluate(async ([n, d]) => { await A[n](d || {}); render(); }, [n, d]);
const toastTxt = (p) => p.evaluate(() => ui.toast && ui.toast.msg);
const sync = async (p) => { for (let i = 0; i < 6; i++) { await p.evaluate(async () => { for (let k = 0; Nube._corriendo && k < 50; k++) await new Promise((r) => setTimeout(r, 50)); await Nube.sincronizar(); }); if (await p.evaluate(() => !Object.keys(Nube.cola()).length)) break; } await p.evaluate(() => render()); };
const idDe = (p, persona, med, hora) => p.evaluate(([pe, me, ho]) => { const t = tomasDe(today()).find((t) => t.p.nombre.startsWith(pe) && t.m.nombre.startsWith(me) && t.hora === ho); return t && t.id; }, [persona, med, hora]);
const reg = (p, id) => p.evaluate((id) => { const r = S.reg.get(id); return r ? { estado: r.estado, horaReal: r.horaReal, por: r.por, conf: (r.conflicto || []).length, ed: (r.ediciones || []).length, seq: r._seq } : null; }, id);

async function unaPantalla() {
  // ---------- Estados: ronda atrasada, cuatro alternativas ----------
  for (const v of ['b']) {
    const { ctx, p } = await local('09:38', '2026-11-26', '?tarde=' + v);
    await p.evaluate(() => { const t = tomasDe(today()).find((t) => t.p.nombre.startsWith('Carlos') && t.hora === '09:00'); setReg(t.id, { ...regBase(t), estado: 'nodada', motivo: 'Se negó a tomarla', horaReal: '09:06' }); render(); });
    await p.screenshot({ path: `${O}/tarde-${v}.png` });
    { ok('Ronda atrasada: la tarjeta dice hace cuánto', /Ronda atrasada[,\s]+09:00[,\s]+hace 38 min/.test(await p.locator('.prox-card').innerText())); }
    await ctx.close();
  }
  let { ctx, p } = await local('09:02');
  // ---------- Círculo ----------
  ok('Sin círculo junto al remedio', await p.locator('.md-c:visible').count() === 0);
  const filas = await p.evaluate(() => { const o = { unoBtn: 0, unoDiv: 0, variosBtn: 0 }; document.querySelectorAll('.ag.open .pc').forEach((pc) => { const n = pc.querySelectorAll('.pc-meds li').length; pc.querySelectorAll('.pc-meds li > *').forEach((el) => { if (n === 1) o[el.tagName === 'BUTTON' ? 'unoBtn' : 'unoDiv']++; else if (el.tagName === 'BUTTON') o.variosBtn++; }); }); return o; });
  ok('Remedio único pendiente: no es un botón; con varios, cada uno se puede tocar', filas.unoBtn === 0 && filas.unoDiv > 0 && filas.variosBtn > 0, JSON.stringify(filas));
  await p.screenshot({ path: `${O}/hoy-0902.png`, fullPage: true });
  // tocar un remedio de varios → hoja con «Se la di · solo este» → confirmación (no registra directo)
  const idH = await idDe(p, 'Héctor', 'Furosemida', '09:00');
  await p.locator(`.md[data-id="${idH}"]`).click(); await p.waitForTimeout(400);
  ok('Tocar un remedio NO lo registra', !(await reg(p, idH)) && /Solo este remedio/.test(await p.locator('.sheet').innerText()));
  await p.screenshot({ path: `${O}/hoja-un-remedio.png` });
  await p.locator('.sheet .opt[data-act="dar"]').click(); await p.waitForTimeout(400);
  const conf = await p.locator('.sheet').innerText();
  ok('«Se la di» de un remedio pide confirmar, con ronda y quién registra', !(await reg(p, idH)) && /Ronda de las 09:00/.test(conf) && /Registra\s+Lucía Gómez/.test(conf) && /No soy yo/.test(conf), conf.replace(/\n+/g, ' · ').slice(0, 150));
  await p.screenshot({ path: `${O}/confirmar.png` });
  await p.locator('[data-act="darTodasOk"]').click(); await p.waitForTimeout(900);
  let r = await reg(p, idH); ok('Confirmar registra la toma', r && r.estado === 'dada' && r.por === 'u-lucia', JSON.stringify(r));
  // ---------- No pisar ----------
  const idJ = await idDe(p, 'Julio', 'Levotiroxina', '09:00');
  await p.locator(`.pc[data-pid="p-julio"] .a-dar`).click(); await p.waitForTimeout(400);
  await p.evaluate((id) => { const t = tomaPorId(id); S.reg.set(id, { ...regBase(t), id, estado: 'dada', horaReal: '09:01', por: 'u-martin', ts: Date.now() }); }, idJ); // llega el registro de otra persona con la hoja abierta
  await p.locator('[data-act="darTodasOk"]').click(); await p.waitForTimeout(900);
  r = await reg(p, idJ); const tt = await toastTxt(p);
  ok('Confirmar algo que otra persona ya registró: no lo pisa y avisa', r.por === 'u-martin' && r.horaReal === '09:01' && /ya estaba registrada por Martín a las 09:01/.test(tt || ''), tt);
  await p.screenshot({ path: `${O}/ya-registrada.png` });
  r = await p.evaluate((id) => { darToma(id, '10:00'); const t = tomaPorId(id); setTimeout(() => {}, 0); return S.reg.get(id).horaReal; }, idJ);
  ok('Volver a registrar una toma confirmada no cambia nada', r === '09:01');
  // ---------- Quitar registro deja huella ----------
  await act(p, 'borrarReg', { id: idH }); await p.waitForTimeout(300);
  const hq = await p.locator('.sheet').innerText();
  ok('Quitar registro: primero avisa que la toma vuelve a figurar sin registrar y pide un motivo', /¿Quitar este registro\?/.test(hq) && /va a figurar otra vez sin registrar/.test(hq) && await p.locator('[data-act="quitarOk"]').isDisabled() && (await reg(p, idH)).estado === 'dada', hq.replace(/\n+/g, ' · ').slice(0, 160));
  await p.screenshot({ path: `${O}/quitar-registro.png` });
  await p.locator('.sheet .opt').first().click(); await p.waitForTimeout(200); await p.locator('[data-act="quitarOk"]').click(); await p.waitForTimeout(500);
  r = await p.evaluate((id) => { const x = S.reg.get(id); const t = tomasDe(today()).find((t) => t.id === id); return { est: x.estado, ed: x.ediciones.map((e) => e.accion + ':' + e.antes.estado + ':' + e.por + ':' + e.motivo), pantalla: estado(t) }; }, idH);
  const tarjeta = await p.locator('.pc[data-pid="p-hector"]').innerText();
  ok('Quitar registro: no se borra, queda anulado con quién, por qué y qué decía; en la tarjeta se ve que hubo un registro', r.est === 'anulada' && r.ed[0] === 'anulada:dada:u-lucia:Lo anoté en la persona equivocada' && r.pantalla === 'pendiente' && /Lo quitó Lucía a las 09:\d\d \(lo anoté en la persona equivocada\)/.test(tarjeta) && /Decía «Dada/.test(tarjeta) && /Ronda no sabe si la medicación se dio/.test(tarjeta), JSON.stringify(r));
  await p.evaluate(() => { ui.toast = null; render(); }); await p.locator('.pc[data-pid="p-hector"]').screenshot({ path: `${O}/registro-quitado-tarjeta.png` });
  await p.evaluate((id) => { A.sheet({ s: 'cuando', id }); ui.form.horaReal = '09:04'; A.guardarCuando({ id }); render(); }, idH);
  await p.evaluate((id) => { A.sheet({ s: 'editreg', id }); render(); }, idH); await p.waitForTimeout(300);
  const aud = await p.locator('.sheet .audit').innerText();
  ok('La historia de la toma muestra el registro quitado', /Registro quitado \(lo anoté en la persona equivocada\) por Lucía Gómez/.test(aud) && /antes: Dada/.test(aud), aud.replace(/\n/g, ' '));
  await p.screenshot({ path: `${O}/historia-toma.png` });
  await act(p, 'closeSheet');
  // ---------- Horarios ----------
  await act(p, 'editarPersona', { pid: 'p-hector' }); await act(p, 'medNuevo');
  await p.locator('[data-fm="nombre"]').fill('Vitamina B12'); await p.screenshot({ path: `${O}/med-nuevo.png` });
  await p.locator('[data-act="medGuardar"]').click(); await p.waitForTimeout(300);
  let e = await p.locator('.sheet .err').innerText().catch(() => '');
  ok('Medicamento nuevo: «Listo» sin confirmar la hora no guarda 12:00 a escondidas', /Falta confirmar la hora/.test(e) && await p.evaluate(() => ui.form.med.horas.length === 0), e);
  await p.screenshot({ path: `${O}/med-nuevo-falta-hora.png` });
  await p.locator('.hora-ok').click(); await p.waitForTimeout(300);
  ok('12:00 se puede confirmar sin mover la rueda', await p.evaluate(() => ui.form.med.horas.join() === '12:00'));
  await p.locator('.hc-t').first().click(); await p.waitForTimeout(300);
  await p.evaluate(() => { const c = document.querySelector('.rd-col[data-rd="h"]'); c.scrollTop = 14 * 48; }); await p.waitForTimeout(500);
  const lab = await p.locator('.js-hora-btn').innerText();
  ok('Tocar una hora la elige y el botón dice a qué hora cambia', /Cambiar a las 14:00/.test(lab), lab);
  await p.screenshot({ path: `${O}/med-cambiar-hora.png` });
  await p.locator('[data-act="medGuardar"]').click(); await p.waitForTimeout(300);
  e = await p.locator('.sheet .err').innerText().catch(() => '');
  ok('Mover la rueda sin confirmar: avisa en vez de perder el cambio', /no la confirmaste/.test(e), e);
  await p.locator('.hora-ok').click(); await p.waitForTimeout(300);
  ok('La hora se cambia sin borrar y volver a agregar', await p.evaluate(() => ui.form.med.horas.join() === '14:00'));
  await p.locator('[data-act="medGuardar"]').click(); await p.waitForTimeout(300);
  // cambiar la hora de un remedio que hoy ya se registró (Furosemida 09:00 → 17:00)
  await p.evaluate(() => { const i = ui.form.meds.findIndex((m) => m.nombre === 'Furosemida'); A.medEdit({ i }); ui.form.med.nuevaHora = '17:00'; ui.form.med.movio = true; A.medHoraAdd(); A.medGuardar(); A.guardarPersona(); render(); });
  const tc = await toastTxt(p);
  const hz = await p.evaluate(() => { const f = (iso) => tomasDe(iso).filter((t) => t.m.nombre === 'Furosemida').map((t) => t.hora + ':' + estado(t)).join(); return { hoy: f(today()), man: f(addDays(today(), 1)), ayer: f(addDays(today(), -1)), b12: tomasDe(today()).filter((t) => t.m.nombre === 'Vitamina B12').map((t) => t.hora).join() }; });
  ok('Cambiar la hora de un remedio ya registrado hoy: hoy no reaparece pendiente, mañana va a la hora nueva, ayer no cambia', hz.hoy === '09:00:dada' && hz.man.startsWith('17:00') && hz.ayer.startsWith('09:00') && /empieza mañana/.test(tc), JSON.stringify(hz) + ' · ' + tc);
  await p.waitForTimeout(500); await p.screenshot({ path: `${O}/ficha-horario-manana.png` });
  await act(p, 'closeFicha');
  // ---------- Alarma: apagar no registra ----------
  await p.evaluate(() => { const r = rondasDe(today()).find((x) => x.hora === '09:00'); Alarm.disparar('ronda', r, r.items.filter((t) => abierta(estado(t)))); }); await p.waitForTimeout(300);
  const antes = await p.evaluate(() => S.reg.size);
  await p.locator('[data-act="alarmSilenciar"]').click(); await p.waitForTimeout(400);
  ok('Apagar la alarma no registra nada y lo dice', await p.evaluate(() => S.reg.size) === antes && /siguen pendientes/.test(await toastTxt(p) || ''), await toastTxt(p));
  await p.screenshot({ path: `${O}/alarma-apagada.png` });
  // ---------- No la tomó vs atrasada ----------
  await p.evaluate(() => { const t = tomasDe(today()).find((t) => t.p.nombre.startsWith('Carlos') && t.hora === '09:00'); setReg(t.id, { ...regBase(t), estado: 'nodada', motivo: 'Se negó a tomarla', horaReal: '09:06' }); ui.toast = null; render(); });
  await p.locator('.pc[data-pid="p-carlos"]').screenshot({ path: `${O}/no-la-tomo.png` });
  await act(p, 'tab', { tab: 'historial' }); await p.waitForTimeout(300); await p.screenshot({ path: `${O}/historial.png`, fullPage: true });
  // ---------- Contraseña ----------
  await p.evaluate(async () => { A.sheet({ s: 'miembro' }); ui.form.u.nombre = 'Prueba'; ui.form.u.usuario = 'prueba'; ui.form.u.pass = '1234'; await A.guardarMiembro(); render(); });
  ok('Contraseña de 4 caracteres: no se acepta', /al menos 8/.test(await p.evaluate(() => ui.uErr || '')));
  ok('Sin errores de JavaScript (una pantalla)', p.errs.length === 0, p.errs.join(' | '));
  await ctx.close();
  // ---------- Demostración ----------
  ({ ctx, p } = await ctxNuevo('09:02', '2026-11-26', false));
  const pedidos = []; p.on('request', (q) => { if (/supabase/.test(q.url())) pedidos.push(q.url()); });
  await p.goto(URL); await p.waitForTimeout(900);
  await p.evaluate(async () => { await cargarEjemplo('u-martin'); await loadAll(); });
  const real0 = await p.evaluate(() => ({ reg: S.reg.size, ls: Object.keys(localStorage).join() }));
  pedidos.length = 0;
  await p.goto(URL + '?demo=1'); await p.waitForTimeout(1500);
  const d = await p.evaluate(() => ({ demo: DEMO, user: S.user && S.user.nombre, admin: S.user && S.user.admin, bar: !!document.querySelector('.demo-bar'), per: S.personas.length, nube: Nube.activa }));
  ok('Demostración: entra sola con datos de ejemplo y franja visible', d.demo && d.user === 'Lucía Gómez' && d.bar && d.per === 9 && !d.nube, JSON.stringify(d));
  await p.screenshot({ path: `${O}/demo-hoy.png` });
  await p.locator('.pc .a-dar').first().click(); await p.waitForTimeout(300); await p.locator('[data-act="darTodasOk"]').click(); await p.waitForTimeout(900);
  await act(p, 'tab', { tab: 'mas' }); await act(p, 'sub', { sub: 'ajustes' }); await p.waitForTimeout(300); await p.screenshot({ path: `${O}/demo-ajustes.png`, fullPage: true });
  await act(p, 'demoHora', { h: '09:40' }); await p.waitForTimeout(300);
  const dem = await p.evaluate(() => ({ hora: nowHM(), reg: [...S.reg.values()].filter((r) => r.fecha === today()).length }));
  ok('Demostración: el reloj cambia solo ahí', dem.hora === '09:40' && dem.reg > 0, JSON.stringify(dem));
  ok('Demostración: ninguna llamada al servidor', pedidos.length === 0, pedidos.join());
  await p.goto(URL); await p.waitForTimeout(900);
  const real1 = await p.evaluate(() => ({ reg: S.reg.size, hora: nowHM(), off: Clock.offsetMin, demo: DEMO }));
  ok('Al salir de la demostración, los datos y la hora reales están intactos', real1.reg === real0.reg && real1.off === 0 && !real1.demo, JSON.stringify(real1));
  ok('Sin errores de JavaScript (demostración)', p.errs.length === 0, p.errs.join(' | '));
  await ctx.close();
}

async function dosCelulares() {
  execSync(`sh "${__dirname}/srv/reset.sh"; true`, { stdio: 'ignore' });
  const F = '2026-11-26';
  const a = await ctxNuevo('09:12', F, true); const A1 = a.p;
  await A1.goto(URL); await A1.waitForTimeout(1500);
  ok('Base vacía: ofrece crear la cuenta de administración', await A1.evaluate(() => ui.modo === 'crear'));
  await A1.evaluate(async () => { ui.form = { nombre: 'Ana Admin', usuario: 'ana', pass: 'secreta1' }; await A.crearAdmin(); render(); });
  ok('Ana crea la cuenta y queda con sesión segura', await A1.evaluate(() => !!S.user && !!Nube.token), JSON.stringify(nube.log.slice(-6)));
  await A1.evaluate(async () => { Sound.play = () => {}; await cargarEjemplo(S.user.id); for (const r of rondasDe(today())) { Alarm.marcar('r' + r.hora); Alarm.marcar('a' + r.hora); } render(); });
  await A1.evaluate(async () => { await Nube.subirTodo(); }); await sync(A1);
  await A1.evaluate(async () => { A.sheet({ s: 'miembro' }); Object.assign(ui.form.u, { nombre: 'Bea Cuidadora', usuario: 'bea', pass: 'secreta2' }); await A.guardarMiembro(); ui.sheet = null; render(); }); await sync(A1);
  const bb = await ctxNuevo('09:12', F, true); const B1 = bb.p;
  await B1.goto(URL); await B1.waitForTimeout(1200);
  await B1.evaluate(async () => { Sound.play = () => {}; ui.form = { usuario: 'Béa ', pass: 'secreta2' }; await A.entrar(); for (const r of rondasDe(today())) { Alarm.marcar('r' + r.hora); Alarm.marcar('a' + r.hora); } render(); });
  ok('Bea entra en otro celular y ve los mismos datos', await B1.evaluate(() => S.user && S.user.nombre === 'Bea Cuidadora' && S.personas.length === 9 && !!Nube.token));
  const quien = async (p) => p.evaluate(() => S.user.id); const idA = await quien(A1), idB = await quien(B1);

  // 1. Las dos a la vez, con internet
  let id = await idDe(A1, 'Julio', 'Levotiroxina', '09:00');
  await A1.locator('.pc[data-pid="p-julio"] .a-dar').click(); await B1.locator('.pc[data-pid="p-julio"] .a-dar').click(); await A1.waitForTimeout(300);
  await A1.locator('[data-act="darTodasOk"]').click(); await A1.waitForTimeout(800); await sync(A1);
  await B1.evaluate(async () => { await Nube.sincronizar(); }); // a Bea le llega el registro con la hoja de confirmar abierta
  await B1.locator('[data-act="darTodasOk"]').click(); await B1.waitForTimeout(800); await sync(B1);
  let rb = await reg(B1, id); let tt = await toastTxt(B1);
  ok('1 · Dos cuidadoras a la vez con internet: queda un solo registro (el primero) y la segunda se entera', rb.por === idA && rb.conf === 0 && /ya estaba registrada por Ana/.test(tt || ''), tt);
  await B1.screenshot({ path: `${O}/dos-1-a-la-vez.png` });

  // 2. Sin conexión: las dos registran la misma toma
  id = await idDe(A1, 'Carlos', 'Amlodipina', '09:00');
  await bb.ctx.setOffline(true);
  await B1.evaluate((id) => { A.sheet({ s: 'cuando', id }); ui.form.horaReal = '09:01'; A.guardarCuando({ id }); render(); }, id);
  await A1.evaluate((id) => { A.sheet({ s: 'cuando', id }); ui.form.horaReal = '09:03'; A.guardarCuando({ id }); render(); }, id); await sync(A1);
  rb = await reg(B1, id); ok('2 · Sin conexión, Bea registra y lo ve guardado en su celular', rb.por === idB && rb.horaReal === '09:01' && await B1.evaluate(() => Object.keys(Nube.cola()).length === 1));
  await bb.ctx.setOffline(false); await B1.evaluate(() => { ui.toast = null; }); await sync(B1); await B1.waitForTimeout(300);
  rb = await reg(B1, id); tt = await toastTxt(B1);
  ok('2 · Al volver la conexión: no se pisa; queda el de Ana y el de Bea al lado, marcado para revisar', rb.por === idA && rb.horaReal === '09:03' && rb.conf === 1 && /Posible doble toma/.test(tt || ''), JSON.stringify(rb) + ' · ' + tt);
  await B1.evaluate(() => { ui.toast = null; render(); }); await B1.screenshot({ path: `${O}/dos-2-aviso-hoy.png`, fullPage: true });
  await sync(A1); let ra = await reg(A1, id);
  ok('2 · Ana también ve el aviso en su celular', ra.conf === 1);
  ok('2 · Es una posible doble toma: el aviso lo dice con esas palabras', /Posible doble toma/.test(await B1.locator('.revisar').innerText()) && /Posible doble toma/.test(await B1.locator('.pc[data-pid="p-carlos"]').innerText()));
  // Bea (cuidadora) abre el aviso: ve los dos registros, no puede cerrarlo
  await B1.locator(`.pc[data-pid="p-carlos"] .md[data-id="${id}"]`).click(); await B1.waitForTimeout(400);
  const hojaB = await B1.locator('.sheet').innerText();
  ok('2 · La cuidadora ve los dos registros y el pedido de avisar; no tiene botón para cerrarlo', /09:03/.test(hojaB) && /09:01/.test(hojaB) && /Avisá ahora a coordinación/.test(hojaB) && await B1.locator('.sheet [data-act="conflictoVale"], .sheet [data-act="revisionGuardar"]').count() === 0, hojaB.replace(/\n+/g, ' · ').slice(0, 200));
  await B1.screenshot({ path: `${O}/doble-cuidadora.png` });
  await B1.locator('.sheet .acts [data-act="closeSheet"]').click(); await B1.waitForTimeout(300);
  // aunque el celular de Bea intente cerrarlo por su cuenta, el servidor no lo acepta
  await B1.evaluate((id) => { resolverConflicto(id, -1); render(); }, id); await sync(B1); await sync(B1);
  rb = await reg(B1, id); await sync(A1); ra = await reg(A1, id);
  ok('2 · Un celular de cuidadora no puede hacer desaparecer el aviso (el servidor lo rechaza)', rb.conf === 1 && ra.conf === 1, JSON.stringify(rb) + JSON.stringify(nube.log.slice(-3)));
  // Ana (coordinación) revisa
  await A1.locator(`.pc[data-pid="p-carlos"] .md[data-id="${id}"]`).click(); await A1.waitForTimeout(400);
  const hoja = await A1.locator('.sheet').innerText();
  ok('2 · Coordinación ve las dos versiones y tiene que decir qué pasó', /09:03/.test(hoja) && /09:01/.test(hoja) && /Ana Admin/.test(hoja) && /Bea Cuidadora/.test(hoja) && /Fue una sola toma/.test(hoja) && /Se le dio dos veces/.test(hoja) && await A1.locator('[data-act="revisionGuardar"]').isDisabled());
  await A1.screenshot({ path: `${O}/doble-coordinacion.png`, fullPage: true });
  await A1.locator('.sheet .opt[data-v="una"]').click(); await A1.waitForTimeout(300);
  ok('2 · «Fue una sola toma» pide elegir cuál registro se conserva', await A1.locator('[data-act="revisionGuardar"]').isDisabled() && /Conservar este registro/.test(await A1.locator('.sheet').innerText()));
  await A1.locator('.sheet .ver [data-act="fSet"][data-v="0"]').click(); await A1.waitForTimeout(300);
  await A1.screenshot({ path: `${O}/doble-coordinacion-una.png`, fullPage: true });
  await A1.locator('[data-act="revisionGuardar"]').click(); await A1.waitForTimeout(600); await sync(A1); await sync(B1);
  ra = await A1.evaluate((id) => { const r = S.reg.get(id); return { hr: r.horaReal, por: r.por, conf: (r.conflicto || []).length, rev: r.revision && r.revision.resultado, srv: !!(r.revision && r.revision.porSrv), ed: r.ediciones.map((e) => e.accion + '/descartó:' + e.descartado.map((d) => d.horaReal).join()) }; }, id);
  rb = await reg(B1, id);
  ok('2 · Revisión «una sola toma, se conserva el de Bea»: queda uno, con la revisión y lo descartado, y Bea lo ve igual', ra.hr === '09:01' && ra.por === idB && ra.conf === 0 && ra.rev === 'una' && /revision/.test(ra.ed[0]) && rb.horaReal === '09:01' && rb.conf === 0, JSON.stringify(ra));
  ok('2 · El aviso de arriba desaparece recién ahora, en los dos celulares', await A1.locator('.revisar').count() === 0 && await B1.locator('.revisar').count() === 0);
  const bit = nube.rpc('ronda_historia', { p_token: await A1.evaluate(() => Nube.token), p_tienda: 'registros', p_id: id });
  const bl = JSON.parse(bit.body).map((e) => `${e.staff === idA ? 'Ana' : 'Bea'}:${e.resultado}`).join(' → ');
  ok('2 · La bitácora del servidor guarda toda la secuencia', /Ana:guardado → Bea:conflicto → Bea:sin permiso → Ana:revisado/.test(bl), bl);
  await A1.evaluate((id) => { A.sheet({ s: 'editreg', id }); render(); }, id); await A1.waitForTimeout(400); await A1.screenshot({ path: `${O}/doble-historia.png`, fullPage: true }); await A1.evaluate(() => { ui.sheet = null; render(); });

  // 2b. Otra doble toma: coordinación concluye que se dio dos veces
  id = await idDe(A1, 'Elena', '', '09:00') || await A1.evaluate(() => { const t = tomasDe(today()).find((t) => t.hora === '09:00' && !S.reg.get(t.id)); return t && t.id; });
  await bb.ctx.setOffline(true);
  await B1.evaluate((id) => { A.sheet({ s: 'cuando', id }); ui.form.horaReal = '09:10'; A.guardarCuando({ id }); render(); }, id);
  await A1.evaluate((id) => { A.sheet({ s: 'cuando', id }); ui.form.horaReal = '09:04'; A.guardarCuando({ id }); render(); }, id); await sync(A1);
  await bb.ctx.setOffline(false); await sync(B1); await sync(A1);
  await A1.evaluate((id) => { A.sheet({ s: 'conflicto', id }); render(); }, id); await A1.waitForTimeout(300);
  await A1.locator('.sheet .opt[data-v="dos"]').click({ timeout: 4000 }); await A1.waitForTimeout(200);
  await A1.locator('.sheet input[data-f="nota"]').fill('Se avisó a la familia'); await A1.locator('[data-act="revisionGuardar"]').click(); await A1.waitForTimeout(600); await sync(A1); await sync(B1);
  const r2 = await B1.evaluate((id) => { const r = S.reg.get(id); return { conf: (r.conflicto || []).length, rev: r.revision && r.revision.resultado, doble: (r.doble || []).map((d) => d.horaReal).join(), hr: r.horaReal }; }, id);
  ok('2b · «Se le dio dos veces»: quedan las dos tomas escritas y la tarjeta lo muestra para siempre', r2.conf === 0 && r2.rev === 'dos' && r2.doble === '09:10' && r2.hr === '09:04' && /Dos tomas registradas/.test(await B1.locator('#app').innerText()), JSON.stringify(r2));
  await B1.screenshot({ path: `${O}/doble-dos-tomas.png`, fullPage: true });

  // 3. Dos remedios distintos de la misma persona, una sin conexión: no es conflicto
  const idF = await idDe(A1, 'Héctor', 'Furosemida', '09:00'), idM = await idDe(A1, 'Héctor', 'Memantina', '09:00'), idM16 = await idDe(A1, 'Héctor', 'Memantina', '16:00');
  await bb.ctx.setOffline(true);
  await B1.evaluate((id) => { A.sheet({ s: 'cuando', id }); ui.form.horaReal = '09:05'; A.guardarCuando({ id }); render(); }, idF);
  await B1.evaluate((id) => { A.sheet({ s: 'cuando', id }); ui.form.horaReal = '09:07'; A.guardarCuando({ id }); render(); }, idM16);
  await A1.evaluate((id) => { A.sheet({ s: 'cuando', id }); ui.form.horaReal = '09:06'; A.guardarCuando({ id }); render(); }, idM); await sync(A1);
  await bb.ctx.setOffline(false); await sync(B1); await sync(A1);
  const tres = await A1.evaluate((ids) => ids.map((i) => { const r = S.reg.get(i); return r ? r.estado + (r.conflicto ? '!' : '') : 'falta'; }).join(), [idF, idM, idM16]);
  ok('3 · Tomas distintas (otro remedio, u otra hora del mismo remedio) no se confunden con duplicados', tres === 'dada,dada,dada', tres);

  // 4. Corregir un registro anterior
  await A1.evaluate((id) => { A.sheet({ s: 'editreg', id }); ui.form.horaReal = '09:10'; A.guardarEdit({ id }); render(); }, idM); await sync(A1); await sync(B1);
  rb = await reg(B1, idM); ok('4 · Corrección con la última versión a la vista: se guarda y la otra la ve como corregida', rb.horaReal === '09:10' && rb.ed === 1);
  await bb.ctx.setOffline(true);
  await B1.evaluate((id) => { A.sheet({ s: 'editreg', id }); ui.form.estado = 'nodada'; ui.form.motivo = 'Se negó a tomarla'; A.guardarEdit({ id }); render(); }, idM);
  await A1.evaluate((id) => { A.sheet({ s: 'editreg', id }); ui.form.horaReal = '09:12'; A.guardarEdit({ id }); render(); }, idM); await sync(A1);
  await bb.ctx.setOffline(false); await sync(B1); await sync(A1);
  ra = await reg(A1, idM); ok('4 · Dos correcciones cruzadas (una sin conexión): no se pisan, queda para revisar', ra.estado === 'dada' && ra.horaReal === '09:12' && ra.conf === 1, JSON.stringify(ra));

  // 5. Posponer sin conexión mientras otra la registra
  const idE = await idDe(A1, 'Nelly', 'Omeprazol', '09:00');
  await bb.ctx.setOffline(true);
  await B1.evaluate((id) => { A.posponer({ id, n: 10 }); render(); }, idE);
  await A1.evaluate((id) => { A.sheet({ s: 'cuando', id }); ui.form.horaReal = '09:07'; A.guardarCuando({ id }); render(); }, idE); await sync(A1);
  await bb.ctx.setOffline(false); await B1.evaluate(() => { ui.toast = null; }); await sync(B1);
  rb = await reg(B1, idE); ok('5 · «Posponer» que llega tarde no pisa una toma ya dada ni arma un conflicto falso', rb.estado === 'dada' && rb.conf === 0 && !(await toastTxt(B1)), JSON.stringify(rb));

  // 6. Cambio de horario que llega al otro celular
  await A1.evaluate(() => { A.editarPersona({ pid: 'p-nelly' }); const i = ui.form.meds.findIndex((m) => m.nombre === 'Omeprazol'); A.medEdit({ i }); ui.form.med.nuevaHora = '10:30'; ui.form.med.movio = true; A.medHoraAdd(); A.medGuardar(); A.guardarPersona(); ui.ficha = null; render(); }); await sync(A1); await sync(B1);
  const hz = await B1.evaluate(() => { const f = (iso) => tomasDe(iso).filter((t) => t.m.nombre === 'Omeprazol').map((t) => t.hora + ':' + estado(t)).join(); let d = addDays(today(), 1); while (!tomasDe(d).some((t) => t.m.nombre === 'Omeprazol')) d = addDays(d, 1); return { hoy: f(today()), prox: f(d) }; });
  ok('6 · Cambio de horario en un celular: en el otro, la toma de hoy ya dada no reaparece; la próxima va a la hora nueva', hz.hoy === '09:00:dada' && hz.prox.startsWith('10:30'), JSON.stringify(hz));

  // 7. Permisos y sesiones
  await B1.evaluate(async () => { ui.tab = 'mas'; A.sheet({ s: 'miembro' }); Object.assign(ui.form.u, { nombre: 'Intrusa', usuario: 'intrusa', pass: 'secreta3' }); await A.guardarMiembro(); render(); });
  ok('7 · Bea (no es coordinación) no puede crear usuarios', /Solo coordinación/.test(await B1.evaluate(() => ui.uErr || '')), await B1.evaluate(() => ui.uErr));
  await B1.evaluate(() => { ui.sheet = null; ui.uErr = null; ui.tab = 'hoy'; render(); });
  await A1.evaluate(async (idB) => { A.sheet({ s: 'miembro', uid: idB }); ui.form.u.pass = 'secreta9'; await A.guardarMiembro(); ui.sheet = null; render(); }, idB);
  await B1.evaluate((id) => { const t = tomasDe(today()).find((t) => abierta(estado(t))); A.sheet({ s: 'cuando', id: t.id }); ui.form.horaReal = '09:15'; A.guardarCuando({ id: t.id }); render(); }); 
  await B1.evaluate(async () => { for (let k = 0; Nube._corriendo && k < 50; k++) await new Promise((r) => setTimeout(r, 50)); await Nube.sincronizar(); }); await B1.waitForTimeout(400);
  await B1.waitForTimeout(900);
  const fuera = await B1.evaluate(async () => ({ user: !!S.user, msg: ui.loginMsg, cola: Object.keys(Nube.cola()).length, guardado: Object.values(await DB.dump()).reduce((n, l) => n + l.length, 0) }));
  ok('7 · Si coordinación cambia la contraseña de Bea, la sesión vieja deja de servir y le pide entrar; lo que registró no se pierde', !fuera.user && /entrá de nuevo/.test(fuera.msg || '') && fuera.cola === 1, JSON.stringify(fuera));
  ok('7 · Al caerse la sesión, el celular de Bea queda sin personas, remedios ni registros guardados (solo la cola de lo que falta enviar)', fuera.guardado === 0, JSON.stringify(fuera));
  await B1.screenshot({ path: `${O}/dos-7-sesion.png` });
  await B1.evaluate(async () => { ui.form = { usuario: 'bea', pass: 'secreta9' }; await A.entrar(); render(); }); await sync(B1);
  ok('7 · Bea entra con la contraseña nueva y su registro pendiente sube', await B1.evaluate(() => !!S.user && Object.keys(Nube.cola()).length === 0));
  // 8. Datos sin actualizar: sin conexión, el celular lo dice y marca lo que falta enviar
  await sync(A1); await sync(B1);
  ok('8 · Con todo al día no hay franja de aviso', await B1.locator('.sync-bar').count() === 0);
  await bb.ctx.setOffline(true);
  const idS = await B1.evaluate(() => { const t = tomasDe(today()).find((t) => abierta(estado(t)) && t.hora === '09:00') || tomasDe(today()).find((t) => abierta(estado(t))); return t.id; });
  await B1.evaluate((id) => { A.sheet({ s: 'cuando', id }); ui.form.horaReal = '09:10'; A.guardarCuando({ id }); render(); }, idS);
  await B1.evaluate(async () => { await Nube.sincronizar(); render(); }); await B1.waitForTimeout(300);
  await B1.evaluate((id) => { ui.ag = { ...(ui.ag || {}), [id.split('|')[2]]: true }; render(); }, idS);
  const barra = await B1.locator('.sync-bar').innerText().catch(() => '');
  ok('8 · Sin conexión: franja con la hora de los datos y «1 registro sin enviar»; la toma dice «Sin enviar»', /Sin conexión/.test(barra) && /datos de las \d\d:\d\d/.test(barra) && /1 registro sin enviar/.test(barra) && /Sin enviar/.test(await B1.locator('#app').innerText()), barra.replace(/\n+/g, ' · '));
  await B1.evaluate(() => { ui.toast = null; render(); window.scrollTo(0, 0); }); await B1.screenshot({ path: `${O}/sync-sin-conexion.png`, fullPage: true });
  await bb.ctx.setOffline(false); await B1.locator('[data-act="sincronizarYa"]').click(); await B1.waitForTimeout(1500); await sync(B1);
  ok('8 · Al volver la conexión: se envía, desaparecen la franja y la marca', await B1.locator('.sync-bar').count() === 0 && !/Sin enviar/.test(await B1.locator('#app').innerText()) && await B1.evaluate(() => !Object.keys(Nube.cola()).length));

  // 9. Lo que el servidor le dice a un celular con la app cerrada (ronda_alarmas) coincide con lo que calcula la app
  await sync(A1);
  // (el servidor usa la fecha real; la app de la prueba tiene el reloj fijo: se compara sobre los mismos días reales)
  const tok = await A1.evaluate(() => Nube.token);
  const srv = JSON.parse(nube.rpc('ronda_alarmas', { p_token: tok, p_dias: 7 }).body);
  const hoyReal = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Montevideo' }).format(new Date(srv.ahora));
  const loc = await A1.evaluate((hoy) => { const o = []; for (let i = 0; i < 7; i++) { const iso = addDays(hoy, i); for (const r of rondasDe(iso)) { const pend = r.items.filter((t) => !esFinal(t.r) && !ausente(iso, t.p.id)); if (pend.length) o.push(`${iso} ${r.hora} ${pend.length} ${new Set(pend.map((t) => t.p.id)).size} ${[...new Set(pend.map((t) => primerNombre(t.p.nombre)))].sort().join(',')}`); } } return o; }, hoyReal);
  const rem = srv.rondas.map((x) => `${x.fecha} ${x.hora} ${x.tomas} ${x.personas} ${[...x.nombres].sort().join(',')}`);
  const dif = loc.filter((x) => !rem.includes(x)).concat(rem.filter((x) => !loc.includes(x)));
  ok('9 · Rondas pendientes de 7 días: el servidor calcula lo mismo que la app (' + loc.length + ' rondas)', loc.length > 5 && dif.length === 0, dif.slice(0, 4).join(' | '));
  const atSrv = srv.rondas[0].at, atLoc = new Date(`${srv.rondas[0].fecha}T${srv.rondas[0].hora}:00-03:00`).getTime();
  ok('9 · La hora de la alarma sale en horario de Montevideo', atSrv === atLoc, atSrv + ' ' + atLoc);
  // otro celular registra toda una ronda → deja de figurar; cambia un horario → figura la hora nueva y no la vieja
  const x0 = srv.rondas[0];
  await A1.evaluate(async ([f, h]) => { for (const t of rondasDe(f).find((r) => r.hora === h).items) setReg(t.id, { ...regBase(t), estado: 'dada', horaReal: h }); }, [x0.fecha, x0.hora]); await sync(A1);
  const tokB = await B1.evaluate(() => Nube.token);
  let srv2 = JSON.parse(nube.rpc('ronda_alarmas', { p_token: tokB, p_dias: 7 }).body);
  ok('9 · Si un celular registra toda la ronda, el servidor ya no la da como pendiente a los demás', !srv2.rondas.some((x) => x.fecha === x0.fecha && x.hora === x0.hora) && srv2.rondas.length === srv.rondas.length - 1, x0.fecha + ' ' + x0.hora);
  const x1 = srv2.rondas.find((x) => x.tomas === 1);
  await A1.evaluate(async ([id]) => { const mid = id.split('|')[1]; const m = S.meds.find((m) => m.id === mid); const v = cambiarHoras(m, ['21:45']); saveMed({ ...m, horas: v.horas, ...(v.horarios ? { horarios: v.horarios } : {}) }); }, [x1.ids[0]]); await sync(A1);
  srv2 = JSON.parse(nube.rpc('ronda_alarmas', { p_token: tokB, p_dias: 14 }).body);
  const med1 = x1.ids[0].split('|')[1];
  const viejas = srv2.rondas.filter((x) => x.hora === x1.hora && x.ids.some((i) => i.split('|')[1] === med1) && x.fecha > hoyReal), nuevas = srv2.rondas.filter((x) => x.hora === '21:45');
  ok('9 · Si un celular cambia un horario, el servidor da la hora nueva y deja de dar la vieja (desde mañana)', viejas.length === 0 && nuevas.length > 0, `viejas ${viejas.length} nuevas ${nuevas.length}`);

  // 10. Permisos: lo que no le corresponde a una cuidadora no está en su pantalla y, si igual llega al servidor, se rechaza
  await sync(A1); await sync(B1);
  await B1.evaluate(() => { ui.sheet = null; ui.toast = null; A.tab({ tab: 'personas' }); render(); }); await B1.waitForTimeout(300);
  const sinNueva = await B1.locator('[data-act="nuevaPersona"]').count() === 0;
  await B1.evaluate(() => { A.ficha({ pid: S.personas[0].id }); render(); }); await B1.waitForTimeout(300);
  ok('10 · La cuidadora no tiene «Nueva» ni «Editar» en Personas; coordinación sí', sinNueva && await B1.locator('[data-act="editarPersona"]').count() === 0 && await A1.evaluate(() => puedeEditar()));
  await B1.screenshot({ path: `${O}/permisos-cuidadora-ficha.png` });
  const p0 = await B1.evaluate(() => { const p = S.personas[0]; savePersona({ ...p, nombre: 'Nombre Cambiado' }); const m = S.meds[0]; saveMed({ ...m, horas: ['03:33'] }); return [p.id, p.nombre, m.id, JSON.stringify(m.horas)]; });
  await sync(B1); await sync(B1); await sync(A1);
  const tras = await B1.evaluate(([pid, , mid]) => [persona(pid).nombre, JSON.stringify(S.meds.find((m) => m.id === mid).horas)], p0);
  const enA = await A1.evaluate(([pid, , mid]) => [persona(pid).nombre, JSON.stringify(S.meds.find((m) => m.id === mid).horas)], p0);
  ok('10 · Si el celular de una cuidadora igual manda un cambio de persona u horario, el servidor lo rechaza y el celular vuelve a lo que vale', tras[0] === p0[1] && tras[1] === p0[3] && enA[0] === p0[1] && enA[1] === p0[3], JSON.stringify([p0, tras, enA]) + ' · ' + (await toastTxt(B1)));
  // quitar un registro de otra persona
  const idQ = await A1.evaluate(() => { const t = tomasDe(today()).find((t) => abierta(estado(t))); setReg(t.id, { ...regBase(t), estado: 'dada', horaReal: nowHM() }); return t.id; }); await sync(A1); await sync(B1);
  const puedeB = await B1.evaluate((id) => puedeQuitar(tomaPorId(id)), idQ);
  await B1.evaluate((id) => { anularReg(id, 'forzado'); render(); }, idQ); await sync(B1); await sync(B1); await sync(A1);
  ok('10 · Una cuidadora no puede quitar el registro de otra persona (ni forzándolo: el servidor lo rechaza); coordinación sí', !puedeB && (await reg(B1, idQ)).estado === 'dada' && (await reg(A1, idQ)).estado === 'dada' && await A1.evaluate((id) => puedeQuitar(tomaPorId(id)), idQ), JSON.stringify(await reg(B1, idQ)));

  // 11. Reintento técnico: el servidor guardó el registro pero la respuesta se perdió. Al reintentar no se duplica ni se arma un conflicto
  const idR = await B1.evaluate(() => tomasDe(today()).find((t) => abierta(estado(t))).id);
  let corte = true;
  await bb.ctx.route(/rpc\/ronda_subir2/, async (route) => { if (!corte) return route.fallback(); corte = false; nube.rpc('ronda_subir2', JSON.parse(route.request().postData())); await route.abort(); });
  await B1.evaluate((id) => { ui.toast = null; A.sheet({ s: 'cuando', id }); ui.form.horaReal = '09:11'; A.guardarCuando({ id }); render(); }, idR);
  await B1.evaluate(async () => { await Nube.sincronizar(); render(); }); await B1.waitForTimeout(200);
  const medio = await B1.evaluate(() => [Object.keys(Nube.cola()).length, Nube.estado]);
  await sync(B1); await sync(A1);
  const rr = await reg(B1, idR), ra2 = await reg(A1, idR);
  const hist = JSON.parse(nube.rpc('ronda_historia', { p_token: await A1.evaluate(() => Nube.token), p_tienda: 'registros', p_id: idR }).body).map((e) => e.resultado).join(',');
  ok('11 · Respuesta perdida y reintento: queda un solo registro, sin conflicto ni «doble toma»', medio[0] === 1 && rr.conf === 0 && ra2.conf === 0 && ra2.horaReal === '09:11' && hist === 'guardado,igual' && await B1.locator('.revisar').count() === 0, JSON.stringify(medio) + ' ' + hist);

  // ---------- 12 · Cerrar sesión no deja datos en el celular ----------
  await sync(B1);
  const antes12 = await B1.evaluate(async () => { const d = await DB.dump(); return Object.values(d).reduce((n, l) => n + l.length, 0); });
  await B1.evaluate(() => { A.logout(); render(); }); await B1.waitForTimeout(400);
  const hojaSalir = await B1.locator('.sheet').innerText(); await B1.screenshot({ path: `${O}/cerrar-sesion.png` });
  ok('12 · Cerrar sesión se confirma: dice que el celular deja de avisar las rondas y que para entrar hace falta internet', /¿Cerrar sesión\?/.test(hojaSalir) && /deja de avisar las rondas/.test(hojaSalir) && /hace falta internet/.test(hojaSalir) && !/sin enviar/.test(hojaSalir) && await B1.evaluate(() => !!S.user), hojaSalir.replace(/\n+/g, ' · ').slice(0, 200));
  await B1.locator('[data-act="logoutOk"]').click(); await B1.waitForTimeout(900);
  await B1.waitForFunction(() => !S.user && !Nube._corriendo && !Nube._saliendo, null, { timeout: 8000 }).catch(() => {});
  const antesRpc = nube.log.length; // desde acá la sesión ya está cerrada: una sincronización que venía en curso no cuenta
  const desp12 = await B1.evaluate(async () => { const d = await DB.dump(); return { n: Object.values(d).reduce((n, l) => n + l.length, 0), tok: lsGet('ronda-token'), ses: lsGet('ronda-sesion'), entrada: !!document.querySelector('input[type="password"]') }; });
  ok('12 · Al cerrar sesión con todo enviado, el celular queda sin personas, remedios ni registros, y vuelve a la entrada', antes12 > 10 && desp12.n === 0 && !desp12.tok && !desp12.ses && desp12.entrada, JSON.stringify([antes12, desp12]));
  await B1.clock.runFor(45000); await B1.waitForTimeout(400);
  const trasSalir = nube.log.slice(antesRpc).map((x) => x[0]).filter((f) => f !== 'ronda_salir');
  const desp12b = await B1.evaluate(async () => Object.values(await DB.dump()).reduce((n, l) => n + l.length, 0));
  ok('12 · Sin sesión, el celular no vuelve a pedir datos al servidor (pasado un rato sigue vacío)', desp12b === 0 && !trasSalir.some((f) => /bajar|subir/.test(f)), JSON.stringify(trasSalir));
  const vuelve = await B1.evaluate(async () => { ui.form = { usuario: 'bea', pass: 'secreta9' }; await A.entrar(); render(); return { u: S.user && S.user.nombre, p: S.personas.length, err: ui.loginErr }; });
  ok('12 · Después puede volver a entrar y recupera todo desde el servidor', vuelve.u === 'Bea Cuidadora' && vuelve.p === 9, JSON.stringify(vuelve));
  // con registros sin enviar: se avisa antes, el celular igual queda sin datos y lo pendiente espera en su cola
  await a.ctx.setOffline(true);
  const idS2 = await A1.evaluate(() => { const x = tomasDe(today()).find((t) => abierta(estado(t))); if (!x) return null; darToma(x.id, nowHM()); return x.id; }); await A1.waitForTimeout(400);
  await A1.evaluate(() => { A.logout(); render(); }); await A1.waitForTimeout(400);
  const hojaSalir2 = await A1.locator('.sheet').innerText(); await A1.screenshot({ path: `${O}/cerrar-sesion-sin-enviar.png` });
  ok('12 · Con un registro sin enviar, la hoja lo dice antes de salir: queda en este celular y los otros no lo ven', /Hay 1 registro sin enviar/.test(hojaSalir2) && /sin conexión/.test(hojaSalir2) && /los otros celulares no lo ven/.test(hojaSalir2), hojaSalir2.replace(/\n+/g, ' · ').slice(0, 260));
  await A1.locator('[data-act="logoutOk"]').click(); await A1.waitForTimeout(1200);
  const s12 = await A1.evaluate(async () => { const d = await DB.dump(); return { n: Object.values(d).reduce((n, l) => n + l.length, 0), cola: Nube.pendientes().size, msg: ui.loginMsg, entrada: !!document.querySelector('input[type="password"]') }; });
  await A1.screenshot({ path: `${O}/entrada-con-pendiente.png` });
  ok('12 · Con registros sin enviar, al cerrar sesión el celular queda sin datos; lo pendiente se conserva aparte y la entrada lo avisa', !!idS2 && s12.n === 0 && s12.cola === 1 && /Quedó 1 registro sin enviar/.test(s12.msg || '') && s12.entrada, JSON.stringify(s12));
  await a.ctx.setOffline(false); await bb.ctx.setOffline(false);
  // otra persona del equipo entra en ese celular: el registro pendiente sube y se ve en los dos
  const entraB = await A1.evaluate(async () => { ui.form = { usuario: 'bea', pass: 'secreta9' }; await A.entrar(); render(); return { u: S.user && S.user.nombre, err: ui.loginErr }; }); await sync(A1); await sync(B1);
  const sub = await A1.evaluate((id) => { const r = S.reg.get(id); return { cola: Nube.pendientes().size, r: r && r.estado, por: r && staffNombre(r.por) }; }, idS2);
  const enB = await reg(B1, idS2);
  ok('12 · Cuando otra persona del equipo entra en ese celular, el registro pendiente sube con su autora original y el otro celular lo ve', entraB.u === 'Bea Cuidadora' && sub.cola === 0 && sub.r === 'dada' && sub.por === 'Ana Admin' && enB && enB.estado === 'dada', JSON.stringify([entraB, sub, enB]));

  ok('Sin errores de JavaScript (dos celulares)', A1.errs.length + B1.errs.length === 0, [...A1.errs, ...B1.errs].join(' | '));
  await a.ctx.close(); await bb.ctx.close();
}
(async () => {
  b = await chromium.launch();
  try { if (SOLO !== 'dos') await unaPantalla(); if (SOLO !== 'una') await dosCelulares(); } catch (e) { ok('LA PRUEBA SE CORTÓ', false, e.message.split('\n')[0]); }
  await b.close();
  console.log(`\n${res.filter((r) => r[0] !== 'OK ').length} fallas de ${res.length}`);
  require('fs').writeFileSync(`${O}/pruebas-revision-final${SOLO ? '-' + SOLO : ''}.txt`, res.map((r) => r.join(' | ')).join('\n') + '\n');
})();
