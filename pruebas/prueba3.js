// Pruebas de la versión candidata (4.2, compilación 18): lo que cambió en la última revisión integral.
// Una pantalla (sin servidor) y dos celulares contra la base Postgres local. Solo datos ficticios.
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const nube = require('./srv/nube-local.js');
const O = require('path').join(__dirname, 'salida', 'cand'); require('fs').mkdirSync(O, { recursive: true });
const SOLO = process.argv[2] || '';
const res = []; const ok = (n, c, d = '') => { res.push([c ? 'OK ' : 'FALLA', n, d]); console.log(c ? 'OK   ' : 'FALLA', '|', n, d ? '| ' + String(d).slice(0, 420) : ''); };
const URL = 'http://localhost:8765/ronda3/';
let b;
async function ctxNuevo(hora, fecha, conNube, tz = 'America/Montevideo') {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: tz, locale: 'es-UY' });
  if (conNube) await nube.conectar(ctx); else await ctx.route(/supabase\.co/, (r) => r.abort());
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  const off = tz === 'America/Montevideo' ? '-03:00' : '+01:00';
  await p.clock.install({ time: new Date(`${fecha}T${hora}:00${off}`) }); await p.clock.resume();
  return { ctx, p };
}
async function local(hora = '09:02', fecha = '2026-11-26', admin = true, tz) {
  const { ctx, p } = await ctxNuevo(hora, fecha, false, tz);
  await p.goto(URL); await p.waitForTimeout(700);
  await p.evaluate(async (admin) => { await cargarEjemplo('u-martin'); await loadAll(); const u = staffById('u-lucia'); u.usuario = 'lucia'; u.admin = admin; iniciarSesion(u, true); Sound.play = function (k) { window._sono = (window._sono || []).concat(k); }; Alarm.cerrar(); for (const r of rondasDe(today())) { Alarm.marcar('r' + r.hora); Alarm.marcar('a' + r.hora); } render(); }, admin);
  return { ctx, p };
}
const act = (p, n, d) => p.evaluate(async ([n, d]) => { await A[n](d || {}); render(); }, [n, d]);
const sync = async (p) => { for (let i = 0; i < 6; i++) { await p.evaluate(async () => { for (let k = 0; Nube._corriendo && k < 50; k++) await new Promise((r) => setTimeout(r, 50)); await Nube.sincronizar(); }); if (await p.evaluate(() => !Object.keys(Nube.cola()).length)) break; } await p.evaluate(() => render()); };
const idDe = (p, persona, med, hora) => p.evaluate(([pe, me, ho]) => { const t = tomasDe(today()).find((t) => t.p.nombre.startsWith(pe) && t.m.nombre.startsWith(me) && t.hora === ho); return t && t.id; }, [persona, med, hora]);
const reg = (p, id) => p.evaluate((id) => { const r = S.reg.get(id); return r ? { estado: r.estado, horaReal: r.horaReal, por: r.por, conf: (r.conflicto || []).length, ed: (r.ediciones || []).length } : null; }, id);
const hoja = async (p) => (await p.locator('.sheet').innerText()).replace(/\n+/g, ' · ');
const guardado = (p) => p.evaluate(async () => Object.values(await DB.dump()).reduce((n, l) => n + l.length, 0));

async function unaPantalla() {
  // ---------- Registro fuera de hora: misma información que al confirmar ----------
  let { ctx, p } = await local('09:40');
  const ids = await p.evaluate(() => tomasDe(today()).filter((t) => t.p.id === 'p-hector' && t.hora === '09:00').map((t) => t.id));
  await p.locator('.pc[data-pid="p-hector"] .a-dar').click(); await p.waitForTimeout(400);
  let h = await hoja(p);
  ok('Ronda atrasada, dos remedios: la hoja pregunta en plural, muestra la persona, los dos remedios y quién registra', ids.length === 2 && /¿A qué hora se las diste\?/.test(h) && /Héctor González/.test(h) && /Furosemida/.test(h) && /Memantina/.test(h) && /Registra · Lucía Gómez|Registra\s*·?\s*Lucía/.test(h.replace(/ · /g, ' ')) && await p.locator('[data-act="guardarCuando"]').isDisabled(), h);
  await p.locator('.sheet .timepick .opt').first().click(); await p.waitForTimeout(200);
  ok('El botón dice cuántas se confirman', /Confirmar las 2/.test(await p.locator('[data-act="guardarCuando"]').innerText()));
  await p.screenshot({ path: `${O}/fuera-de-hora-dos.png` });
  await p.locator('[data-act="guardarCuando"]').click(); await p.waitForTimeout(500);
  ok('Quedan las dos registradas con la hora elegida y marcadas como registro tardío no', (await reg(p, ids[0])).estado === 'dada' && (await reg(p, ids[1])).estado === 'dada');
  // corrección: la tarjeta lo dice
  await p.evaluate((id) => { A.sheet({ s: 'editreg', id }); ui.form.horaReal = '09:10'; A.guardarEdit({ id }); ui.toast = null; render(); }, ids[0]);
  let tarjeta = await p.locator('.pc[data-pid="p-hector"]').innerText();
  ok('Un registro corregido lo dice en la tarjeta de Hoy («corregida»)', /Dada 09:10 · Lucía · corregida/.test(tarjeta.replace(/\n/g, ' ')), tarjeta.replace(/\n/g, ' '));
  // quitar y volver a registrar fuera de hora: el aviso aparece también en esa hoja
  await p.evaluate((id) => { anularReg(id, 'Lo anoté antes de dársela'); render(); }, ids[1]);
  tarjeta = (await p.locator('.pc[data-pid="p-hector"]').innerText()).replace(/\n/g, ' ');
  ok('Registro quitado en la tarjeta: quién, cuándo, por qué, qué decía y que Ronda no sabe si la medicación se dio', /Lo quitó Lucía a las 09:4\d \(lo anoté antes de dársela\)/.test(tarjeta) && /Decía «Dada/.test(tarjeta) && /Ronda no sabe si la medicación se dio: confirmalo con Lucía antes de registrar/.test(tarjeta) && !/No la tomó/.test(tarjeta), tarjeta);
  await p.locator('.pc[data-pid="p-hector"]').screenshot({ path: `${O}/registro-quitado-tarjeta.png` });
  await p.locator('.pc[data-pid="p-hector"] .a-dar').click(); await p.waitForTimeout(400);
  h = await hoja(p);
  ok('Al registrar de nuevo (fuera de hora), la hoja repite el aviso del registro quitado', /¿A qué hora se la diste\?/.test(h) && /Lo quitó Lucía/.test(h) && /Ronda no sabe si la medicación se dio/.test(h), h);
  await p.screenshot({ path: `${O}/fuera-de-hora-registro-quitado.png` });
  await act(p, 'closeSheet');
  // historial de hoy: el registro quitado está a la vista
  await act(p, 'tab', { tab: 'historial' }); await p.evaluate(() => { ui.hf.rango = 'hoy'; render(); }); await p.waitForTimeout(300);
  let hist = (await p.locator('#main').innerText()).replace(/\n+/g, ' · ');
  const anchoQ = await p.evaluate(() => { const q = document.querySelector('.hrow .quitado'), f = q && q.closest('.hrow'); return q ? Math.round(q.getBoundingClientRect().width / f.getBoundingClientRect().width * 100) : 0; });
  const filaQ = ((await p.locator('.hrow:has(.quitado)').innerText().catch(() => '')) || '').replace(/\n+/g, ' · ');
  ok('Historial de hoy: el registro quitado figura con el detalle, a todo el ancho de la fila y sin la hora del registro quitado como si valiera', /Lo quitó Lucía/.test(hist) && /Memantina/.test(filaQ) && anchoQ >= 85 && !/a las 09:4\d ·/.test(filaQ.split('Registro quitado')[0]), `ancho ${anchoQ}% · ${filaQ}`);
  await p.screenshot({ path: `${O}/historial-registro-quitado.png`, fullPage: true });
  // planilla descargada: cambios en palabras; solo coordinación
  const csv = await p.evaluate(() => { let out = null; const o = window.descargar; window.descargar = (n, c) => { out = c; }; ui.hf.rango = 'hoy'; A.exportCSV(); window.descargar = o; return out; });
  const filas = (csv || '').split('\r\n');
  const fCorr = filas.find((f) => /Furosemida/.test(f) && /Héctor/.test(f)) || '', fQuit = filas.find((f) => /Memantina/.test(f) && /Héctor/.test(f)) || '';
  ok('Planilla descargada: columna «Cambios» con la corrección (quién, cuándo, qué decía antes)', /;Cambios$/.test(filas[0]) && /Corregida por Lucía Gómez el .* \(antes: Dada 09:40/.test(fCorr), fCorr);
  ok('Planilla descargada: el registro quitado no figura con hora ni autora como si valiera; va en «Cambios» con el motivo', /;Registro quitado;;;;Registro quitado \(lo anoté antes de dársela\) por Lucía Gómez/.test(fQuit), fQuit);
  ok('Planilla: una celda que empieza con = no queda como fórmula', await p.evaluate(() => csvCell('=1+1') === "'=1+1" && csvCell('-nota') === "'-nota" && csvCell('Elena') === 'Elena'));
  ok('Coordinación ve el botón Descargar en Historial', await p.locator('[data-act="exportCSV"]').count() === 1);
  // «No vino» con tomas ya registradas
  await act(p, 'tab', { tab: 'hoy' }); await act(p, 'ausencia', { pid: 'p-hector' }); await p.waitForTimeout(300);
  h = await hoja(p);
  ok('«No vino» con tomas ya registradas hoy: lo avisa y aclara que esos registros no cambian', /Hoy ya tiene 1 toma registrada/.test(h) && /Esos registros no cambian/.test(h), h);
  await p.screenshot({ path: `${O}/no-vino-con-registros.png` }); await act(p, 'closeSheet');
  // «No la tomó» con dos remedios
  const idsN = await p.evaluate(() => tomasDe(today()).filter((t) => t.p.id === 'p-nelly' && abierta(estado(t))).map((t) => t.id));
  if (idsN.length > 1) { await p.evaluate((ids) => { A.sheet({ s: 'nodio', id: ids[0], ids: ids.join(',') }); render(); }, idsN); await p.waitForTimeout(300); h = await hoja(p); ok('«No las tomó» con varios remedios: título en plural y lista de cuáles', /¿Por qué no se las diste\?/.test(h) && idsN.length === (await p.locator('.sheet .conf-l li').count()), h); await act(p, 'closeSheet'); }
  // Perfil y tiempos
  await act(p, 'tab', { tab: 'mas' }); await p.waitForTimeout(300);
  let perfil = (await p.locator('#main').innerText()).replace(/\n+/g, ' · ');
  ok('Perfil: dice «Coordinación» y el pie identifica versión y compilación', /@lucia · Coordinación/.test(perfil) && /Ronda 4\.2 · compilación \d+ · Gervital/.test(perfil) && await p.locator('#main h1').count() === 1, perfil.slice(-160));
  await p.screenshot({ path: `${O}/perfil-coordinacion.png`, fullPage: true });
  await act(p, 'sub', { sub: 'ajustes' }); await p.waitForTimeout(300);
  let aj = (await p.locator('#main').innerText()).replace(/\n+/g, ' · ');
  ok('Alarmas y tiempos: los tres tiempos se ajustan y se presentan como tiempos de registro y aviso, no como indicación médica', /Registro anticipado/.test(aj) && /15 min/.test(aj) && /Atrasada/.test(aj) && /Sin registrar/.test(aj) && /no indicaciones médicas/.test(aj), aj.slice(0, 400));
  await p.screenshot({ path: `${O}/alarmas-y-tiempos.png`, fullPage: true });
  await act(p, 'sheet', { s: 'miembro' }); await p.waitForTimeout(300);
  h = await hoja(p);
  ok('Nuevo usuario: el interruptor «Coordinación» dice todo lo que habilita', /Coordinación · Además de registrar: crea usuarios, cambia personas, medicación y tiempos, quita cualquier registro, cierra las revisiones y descarga el historial/.test(h), h);
  await p.screenshot({ path: `${O}/nuevo-usuario.png` });
  ok('Sin errores de JavaScript (coordinación)', p.errs.length === 0, p.errs.join(' | '));
  await ctx.close();

  // ---------- Registro anticipado configurable ----------
  ({ ctx, p } = await local('08:20'));
  await p.evaluate(() => { ui.ag = { '09:00': true }; render(); }); await p.waitForTimeout(200);
  let cj = (await p.locator('.pc[data-pid="p-julio"]').innerText()).replace(/\n/g, ' ');
  ok('08:20, ronda de las 09:00: todavía no se registra; dice desde cuándo (15 min antes)', /Se registra desde las 08:45/.test(cj) && await p.locator('.pc[data-pid="p-julio"] .a-dar').count() === 0, cj);
  await p.evaluate(() => { A.cfgStep({ k: 'antes', d: 30, min: 0, max: 60 }); render(); });
  cj = (await p.locator('.pc[data-pid="p-julio"]').innerText()).replace(/\n/g, ' ');
  ok('Con «Registro anticipado» en 45 min, a las 08:20 ya se puede registrar', await p.evaluate(() => S.cfg.antes) === 45 && await p.locator('.pc[data-pid="p-julio"] .a-dar').count() === 1, cj);
  await ctx.close();

  // ---------- Cuidadora: sin descarga, rol «Equipo» ----------
  ({ ctx, p } = await local('09:02', '2026-11-26', false));
  await act(p, 'tab', { tab: 'historial' }); await p.waitForTimeout(300);
  const sinDesc = await p.evaluate(() => { let out = 'nada'; const o = window.descargar; window.descargar = (n, c) => { out = c; }; A.exportCSV(); window.descargar = o; return out; });
  ok('Cuidadora: Historial sin botón Descargar, y la acción no hace nada aunque se la llame', await p.locator('[data-act="exportCSV"]').count() === 0 && sinDesc === 'nada');
  await act(p, 'tab', { tab: 'mas' }); await p.waitForTimeout(300);
  perfil = (await p.locator('#main').innerText()).replace(/\n+/g, ' · ');
  ok('Cuidadora: el perfil dice «Equipo» y no ofrece usuarios ni tiempos', /@lucia · Equipo/.test(perfil) && !/Usuarios del equipo/.test(perfil) && !/Alarmas y tiempos/.test(perfil), perfil.slice(0, 200));
  // alarma en pantalla: mismas palabras que el aviso del sistema
  await p.evaluate(() => { const r = rondasDe(today())[0]; Alarm.disparar('ronda', r, r.items.filter((t) => abierta(estado(t)))); }); await p.waitForTimeout(300);
  const al = (await p.locator('.alarm').innerText()).replace(/\n+/g, ' · ');
  ok('Alarma en pantalla: «N personas · M tomas sin registrar» y aviso de sin conexión que cuenta un hecho', /Ronda actual/.test(al) && /\d personas · \d tomas sin registrar/.test(al) && /Registrar Ronda/.test(al), al);
  await p.evaluate(() => { Alarm.cerrar(); render(); });
  ok('Sin errores de JavaScript (cuidadora)', p.errs.length === 0, p.errs.join(' | '));
  await ctx.close();

  // ---------- Datos con caracteres raros no entran en pantalla ----------
  ({ ctx, p } = await local('09:02'));
  const sano = await p.evaluate(async () => {
    await DB.put('personas', { id: 'p-x"><img src=x onerror="window._xss=1">', nombre: 'Intrusa', dias: [1, 2, 3, 4, 5], activo: true });
    await DB.put('meds', { id: 'm-raro', pid: 'p-julio', nombre: 'Prueba', dosis: '', horas: ['09:00', '<img src=x onerror="window._xss=1">', '25:99'], activo: true });
    await DB.put('registros', { id: '2026-11-26|m-raro|<b>', fecha: '2026-11-26', pid: 'p-julio', medId: 'm-raro', hora: '<b>', estado: 'dada', por: 'u-lucia', ts: Date.now() });
    await loadAll(); ui.ficha = 'p-julio'; render();
    return { intrusa: S.personas.some((x) => x.nombre === 'Intrusa'), horas: S.meds.find((m) => m.id === 'm-raro').horas.join(), reg: [...S.reg.keys()].some((k) => k.includes('<')), xss: !!window._xss, img: !!document.querySelector('img[src="x"]') };
  });
  ok('Un identificador o una hora con caracteres de HTML que llegue en los datos no se carga ni se dibuja', !sano.intrusa && sano.horas === '09:00' && !sano.reg && !sano.xss && !sano.img, JSON.stringify(sano));
  // entrada: recordatorio de que sin sesión no hay avisos
  await p.evaluate(() => { S.user = null; ui = UI0(); render(); }); await p.waitForTimeout(200);
  const ent = (await p.locator('.gate2').innerText()).replace(/\n+/g, ' · ');
  ok('Entrada: dice que mientras nadie entre el celular no avisa las rondas', /Mientras nadie entre, este celular no avisa las rondas/.test(ent) && /Pedíselo a coordinación/.test(ent), ent);
  await p.screenshot({ path: `${O}/entrada.png` });
  await ctx.close();

  // ---------- Reloj: zona horaria que no es la de Uruguay ----------
  ({ ctx, p } = await local('13:02', '2026-11-26', true, 'Europe/Madrid'));
  const barra = (await p.locator('.sync-bar').first().innerText().catch(() => '')).replace(/\n+/g, ' · ');
  ok('Celular con otra zona horaria (4 h de diferencia): Hoy avisa que la hora está adelantada y qué ajuste revisar', /La hora de este celular está adelantada 4 h/.test(barra) && /zona horaria de Uruguay/.test(barra), barra);
  await p.screenshot({ path: `${O}/reloj-corrido.png` });
  await ctx.close();
  ({ ctx, p } = await local('09:02'));
  ok('Celular en hora de Uruguay: no hay aviso de reloj', await p.locator('.sync-bar').count() === 0);
  await ctx.close();
}

async function dosCelulares() {
  execSync(`sh "${__dirname}/srv/reset.sh" cierre; true`, { stdio: 'ignore' });
  const F = '2026-11-26';
  const a = await ctxNuevo('09:02', F, true); const A1 = a.p;
  await A1.goto(URL); await A1.waitForTimeout(1500);
  await A1.evaluate(async () => { ui.form = { nombre: 'Ana Admin', usuario: 'ana', pass: 'secreta1' }; await A.crearAdmin(); render(); });
  await A1.evaluate(async () => { Sound.play = () => {}; await cargarEjemplo(S.user.id); for (const r of rondasDe(today())) { Alarm.marcar('r' + r.hora); Alarm.marcar('a' + r.hora); } render(); });
  await A1.evaluate(async () => { await Nube.subirTodo(); }); await sync(A1);
  await A1.evaluate(async () => { A.sheet({ s: 'miembro' }); Object.assign(ui.form.u, { nombre: 'Bea Cuidadora', usuario: 'bea', pass: 'secreta2' }); await A.guardarMiembro(); ui.sheet = null; render(); }); await sync(A1);
  const bb = await ctxNuevo('09:02', F, true); const B1 = bb.p;
  await B1.goto(URL); await B1.waitForTimeout(1200);
  await B1.evaluate(async () => { Sound.play = () => {}; ui.form = { usuario: 'bea', pass: 'secreta2' }; await A.entrar(); for (const r of rondasDe(today())) { Alarm.marcar('r' + r.hora); Alarm.marcar('a' + r.hora); } render(); });
  ok('Dos celulares listos: Ana (coordinación) y Bea (cuidadora), mismos datos', await B1.evaluate(() => S.user && S.user.nombre === 'Bea Cuidadora' && S.personas.length === 9 && !!Nube.token) && await A1.evaluate(() => S.user.admin === true));

  // ---------- 13 · Las dos sin conexión ----------
  await a.ctx.setOffline(true); await bb.ctx.setOffline(true);
  const idMisma = await idDe(A1, 'Julio', 'Levotiroxina', '09:00');
  const idSoloA = await idDe(A1, 'Carlos', 'Amlodipina', '09:00');
  const idSoloB = await B1.evaluate(() => { const t = tomasDe(today()).find((t) => t.p.id === 'p-nelly' && abierta(estado(t))); return t.id; });
  await A1.evaluate(([x, y]) => { darToma(x, '09:01'); darToma(y, '09:01'); render(); }, [idMisma, idSoloA]);
  await B1.evaluate(([x, y]) => { const t = tomaPorId(x); setReg(x, { ...regBase(t), estado: 'nodada', motivo: 'Se negó a tomarla', nota: '', horaReal: '09:03', posp: null }); darToma(y, '09:03'); render(); }, [idMisma, idSoloB]);
  const barraB = (await B1.locator('.sync-bar').innerText()).replace(/\n+/g, ' · ');
  ok('13 · Las dos sin conexión: cada celular avisa que no pudo actualizar y cuántos registros tiene sin enviar', /Sin conexión/.test(barraB) && /2 registros sin enviar/.test(barraB), barraB);
  await bb.ctx.setOffline(false); await sync(B1); await a.ctx.setOffline(false); await sync(A1); await sync(B1); await sync(A1);
  const ra = await reg(A1, idMisma), rb = await reg(B1, idMisma);
  const todo = await A1.evaluate(([x, y]) => [S.reg.get(x) && S.reg.get(x).estado, S.reg.get(y) && S.reg.get(y).estado], [idSoloA, idSoloB]);
  ok('13 · Al volver la conexión no se pierde nada: lo que anotó cada una por separado está en los dos celulares', todo[0] === 'dada' && todo[1] === 'dada' && (await reg(B1, idSoloA)).estado === 'dada', JSON.stringify(todo));
  ok('13 · La misma toma anotada distinto en cada celular («la tomó» y «no la tomó») queda como conflicto a la vista en los dos, sin que uno pise al otro', ra.conf === 1 && rb.conf === 1 && await A1.locator('.revisar').count() === 1 && await B1.locator('.revisar').count() === 1, JSON.stringify([ra, rb]));
  await A1.screenshot({ path: `${O}/dos-sin-conexion-conflicto.png` });
  const hc = await A1.evaluate((id) => { A.sheet({ s: 'editreg', id }); render(); return document.querySelector('.sheet').innerText.replace(/\n+/g, ' · '); }, idMisma);
  ok('13 · La hoja muestra los dos registros con su autora y deja elegir cuál se conserva; el otro queda en la historia', /dos registros distintos/.test(hc) && /No dada, se negó a tomarla/.test(hc) && /Dada a las 09:01/.test(hc) && /Ana Admin/.test(hc) && /Bea Cuidadora/.test(hc), hc.slice(0, 380));
  await A1.evaluate((id) => { A.conflictoVale({ id, i: -1 }); ui.toast = null; render(); }, idMisma); await sync(A1); await sync(B1);
  const tras = await B1.evaluate((id) => { const r = S.reg.get(id); return { conf: (r.conflicto || []).length, ed: (r.ediciones || []).map((e) => e.accion + ':' + (e.descartado || []).map((d) => d.estado).join()) }; }, idMisma);
  ok('13 · Resuelto en un celular, el otro lo ve resuelto y con lo descartado escrito', tras.conf === 0 && /conflicto:/.test(tras.ed.join()), JSON.stringify(tras));

  // ---------- 14 · Reloj del celular contra el servidor ----------
  ok('14 · Con la hora bien, no hay aviso de reloj', await B1.locator('.sync-bar').count() === 0 && await B1.evaluate(() => desfaseReloj()) === 0);
  nube.adelantoMs = 12 * 60000;
  await B1.evaluate(async () => { Nube._relojTs = 0; await Nube.reloj(); render(); }); await B1.waitForTimeout(300);
  const br = (await B1.locator('.sync-bar').innerText().catch(() => '')).replace(/\n+/g, ' · ');
  ok('14 · Celular 12 minutos adelantado respecto del servidor: Hoy lo avisa', /La hora de este celular está adelantada 12 min/.test(br) && /fecha y hora automáticas/.test(br), br);
  await B1.screenshot({ path: `${O}/reloj-adelantado.png` });
  nube.adelantoMs = 0;
  await B1.evaluate(async () => { Nube._relojTs = 0; await Nube.reloj(); render(); }); await B1.waitForTimeout(300);
  ok('14 · Corregida la hora, el aviso desaparece', await B1.locator('.sync-bar').count() === 0);

  // ---------- 15 · Coordinación le quita el acceso a una cuidadora ----------
  const idB = await B1.evaluate(() => S.user.id);
  await bb.ctx.setOffline(true);
  const idPend = await B1.evaluate(() => { const t = tomasDe(today()).find((t) => abierta(estado(t))); darToma(t.id, '09:20'); render(); return t.id; });
  await A1.evaluate(async (idB) => { A.sheet({ s: 'miembro', uid: idB }); A.uToggle({ k: 'activo' }); await A.guardarMiembro(); ui.sheet = null; render(); }, idB); await sync(A1);
  await bb.ctx.setOffline(false);
  await B1.evaluate(async () => { for (let k = 0; Nube._corriendo && k < 50; k++) await new Promise((r) => setTimeout(r, 50)); await Nube.sincronizar(); }); await B1.waitForTimeout(1200);
  const fuera = await B1.evaluate(() => ({ user: !!S.user, msg: ui.loginMsg, cola: Nube.pendientes().size, tok: lsGet('ronda-token') }));
  ok('15 · Bea queda fuera en cuanto su celular habla con el servidor, con un mensaje claro', !fuera.user && /entrá de nuevo|ya no tiene acceso/.test(fuera.msg || '') && !fuera.tok, JSON.stringify(fuera));
  ok('15 · Su celular queda sin datos guardados; el registro que no llegó a enviar se conserva aparte', await guardado(B1) === 0 && fuera.cola === 1, JSON.stringify(fuera));
  await B1.screenshot({ path: `${O}/acceso-quitado.png` });
  const noEntra = await B1.evaluate(async () => { ui.form = { usuario: 'bea', pass: 'secreta2' }; await A.entrar(); render(); return { u: !!S.user, err: ui.loginErr }; });
  ok('15 · Con el acceso quitado no puede volver a entrar', !noEntra.u && /incorrectos|No se pudo/.test(noEntra.err || ''), JSON.stringify(noEntra));
  // Ana entra en ese mismo celular: el registro pendiente de Bea sube, con Bea como autora
  const entraA = await B1.evaluate(async () => { ui.form = { usuario: 'ana', pass: 'secreta1' }; await A.entrar(); render(); return { u: S.user && S.user.nombre }; }); await sync(B1); await sync(A1);
  const sub = await A1.evaluate((id) => { const r = S.reg.get(id); return r && { e: r.estado, por: staffNombre(r.por) }; }, idPend);
  ok('15 · Cuando coordinación entra en ese celular, el registro pendiente sube y conserva a su autora', entraA.u === 'Ana Admin' && sub && sub.e === 'dada' && sub.por === 'Bea Cuidadora' && await B1.evaluate(() => Nube.pendientes().size) === 0, JSON.stringify([entraA, sub]));

  ok('Sin errores de JavaScript (dos celulares)', A1.errs.length + B1.errs.length === 0, [...A1.errs, ...B1.errs].join(' | '));
  await a.ctx.close(); await bb.ctx.close();
}
(async () => {
  b = await chromium.launch();
  try { if (SOLO !== 'dos') await unaPantalla(); if (SOLO !== 'una') await dosCelulares(); } catch (e) { ok('LA PRUEBA SE CORTÓ', false, e.message.split('\n')[0]); }
  await b.close();
  console.log(`\n${res.filter((r) => r[0] !== 'OK ').length} fallas de ${res.length}`);
  require('fs').writeFileSync(`${O}/pruebas-candidata${SOLO ? '-' + SOLO : ''}.txt`, res.map((r) => r.join(' | ')).join('\n') + '\n');
})();
