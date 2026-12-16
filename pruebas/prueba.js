// Pruebas de lógica con reloj simulado (Playwright). uso: node prueba.js [carpeta capturas]
const { chromium } = require('playwright'); const O = process.argv[2];
const res = []; const ok = (n, c, d = '') => { res.push([c ? 'OK ' : 'FALLA', n, d]); };
async function abrir(hora = '08:58', fecha = '2026-11-26') {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'America/Montevideo', locale: 'es-UY' });
  await ctx.route(/supabase\.co/, r => r.abort());
  const p = await ctx.newPage(); const err = []; p.on('pageerror', e => err.push(e.message));
  await p.clock.install({ time: new Date(`${fecha}T${hora}:00-03:00`) }); await p.clock.resume();
  await p.goto('http://localhost:8765/ronda3/'); await p.waitForTimeout(700);
  await p.evaluate(async () => { await cargarEjemplo('u-martin'); await loadAll(); const u = staffById('u-lucia'); u.usuario = 'lucia'; iniciarSesion(u, true); Sound.play = function (k) { window._sono = (window._sono || []).concat(k); }; render(); });
  return { b, p, err };
}
const al = (p) => p.evaluate(() => Alarm.activa && { k: Alarm.activa.kind, h: Alarm.activa.hora, n: Alarm.activa.total });
(async () => {
  let { b, p, err } = await abrir('08:58');
  ok('08:58 sin alarma antes de hora', !(await al(p)));
  await p.clock.fastForward('02:30'); await p.evaluate(() => tick(true));
  let a = await al(p); ok('09:00 suena alarma de ronda', a && a.k === 'ronda' && a.h === '09:00', JSON.stringify(a));
  if (O) await p.screenshot({ path: `${O}/alarma-real-0900.png` });
  await p.locator('[data-act="alarmPosponer"]').click(); await p.waitForTimeout(400);
  ok('Posponer cierra la alarma', !(await al(p)));
  await p.clock.fastForward('05:00'); await p.evaluate(() => tick(true)); ok('a los 5 min no resuena', !(await al(p)));
  await p.clock.fastForward('05:30'); await p.evaluate(() => tick(true)); a = await al(p); ok('a los 10 min vuelve a sonar', a && a.h === '09:00', JSON.stringify(a));
  await p.locator('[data-act="alarmSilenciar"]').click(); await p.waitForTimeout(300);
  await p.clock.fastForward('10:00'); await p.evaluate(() => tick(true)); ok('Apagar: no resuena a los 10 min', !(await al(p)));
  const hdr = await p.locator('.ag[data-ronda="09:00"] .ag-tx').innerText(); const hero = await p.locator('.prox-card .prox-k').innerText();
  ok('09:21 textos de ronda', true, `fila «${hdr}» · tarjeta «${hero}»`);
  await p.clock.fastForward('11:00'); await p.evaluate(() => tick(true)); a = await al(p); ok('09:32 suena aviso de atraso', a && a.k === 'atraso', JSON.stringify(a));
  if (O) await p.screenshot({ path: `${O}/alarma-real-atraso.png` });
  await p.locator('[data-act="alarmVer"]').click(); await p.waitForTimeout(500);
  const hdr2 = await p.locator('.ag[data-ronda="09:00"] .ag-tx').innerText(); const hero2 = await p.locator('.prox-card .prox-k').innerText(); const tag = await p.locator('.pc .pc-tag').first().innerText();
  ok('09:32 textos de atraso', /Atrasada/i.test(tag), `fila «${hdr2}» · tarjeta «${hero2}» · etiqueta «${tag}»`);
  if (O) await p.screenshot({ path: `${O}/hoy-0932.png`, fullPage: true });
  // registrar atrasada pide hora
  await p.locator('.pc .a-dar').first().click(); await p.waitForTimeout(400);
  ok('Atrasada: pide la hora real', /A qué hora/.test(await p.locator('.sheet h2').innerText()));
  await p.evaluate(() => { A.closeSheet(); render(); });
  // todo registrado → no hay más alarmas
  await p.evaluate(() => { for (const t of tomasDe(today()).filter((t) => t.hora === '09:00')) setReg(t.id, { ...regBase(t), estado: 'dada', horaReal: '09:33' }); render(); });
  await p.clock.fastForward('30:00'); await p.evaluate(() => tick(true)); ok('Ronda registrada: no suena más', !(await al(p)));
  // 13:00 con la pestaña oculta 10 min: ¿suena al volver?
  await p.evaluate(() => { window._vis = 'hidden'; });
  await p.clock.fastForward('03:10:00'); // 13:12 aprox sin tick entre 13:00 y 13:05
  const hora = await p.evaluate(() => nowHM());
  await p.evaluate(() => tick(true)); a = await al(p);
  ok(`Abrir la app a las ${hora} (ronda 13:00 perdida)`, true, a ? `suena ${a.k}` : 'NO suena alarma de ronda; solo se ve en la lista');
  await p.evaluate(() => { Alarm.cerrar(); render(); });
  await p.clock.fastForward('25:00'); await p.evaluate(() => tick(true)); a = await al(p); ok('13:31+ aviso de atraso de la ronda perdida', a && a.k === 'atraso' && a.h === '13:00', JSON.stringify(a));
  await p.evaluate(() => { Alarm.cerrar(); render(); });
  // sin registrar a las 2 h
  await p.clock.fastForward('01:40:00'); await p.evaluate(() => tick(true)); await p.evaluate(() => { Alarm.cerrar(); render(); });
  const sr = await p.evaluate(() => tomasDe(today()).filter((t) => t.hora === '13:00').map((t) => estado(t)));
  ok('13:00 pasa a «sin registrar» a las 2 h', sr.every((e) => e === 'sinreg'), sr.join(','));
  if (O) await p.screenshot({ path: `${O}/hoy-sin-registrar.png`, fullPage: true });
  // doble registro: misma toma dos veces
  const dob = await p.evaluate(() => { const t = tomasDe(today()).find((t) => t.hora === '16:00'); darToma(t.id); darToma(t.id); return [...S.reg.values()].filter((r) => r.id === t.id).length; });
  ok('Misma toma registrada dos veces = 1 registro', dob === 1);
  // cambio de horario de un medicamento ya dado hoy
  const camb = await p.evaluate(() => { const m = S.meds.find((x) => x.id === 'p-hector-m0'); saveMed({ ...m, horas: ['17:00'] }); return tomasDe(today()).filter((t) => t.m.id === m.id).map((t) => t.hora + ':' + estado(t)); });
  ok('Cambiar horario de un remedio ya dado hoy', true, 'queda → ' + camb.join(',') + ' (riesgo de doble dosis si figura pendiente)');
  await p.evaluate(() => render()); if (O) { await p.evaluate(() => { ui.ag = { '17:00': true }; render(); }); await p.screenshot({ path: `${O}/cambio-horario.png`, fullPage: true }); }
  // recarga: los datos persisten
  await p.reload(); await p.waitForTimeout(900);
  const pers = await p.evaluate(() => ({ reg: S.reg.size, per: S.personas.length, user: !!S.user }));
  ok('Recargar: datos guardados en el dispositivo', pers.reg > 0 && pers.per === 9, JSON.stringify(pers));
  ok('Recargar sin internet: sesión', true, pers.user ? 'sigue abierta' : 'pide entrar (sin la clave del centro no restaura sesión en la prueba local)');
  ok('Sin errores de JavaScript', err.length === 0, err.join(' | '));
  await b.close();
  // cambio de día
  ({ b, p, err } = await abrir('23:58'));
  await p.clock.fastForward('04:00'); await p.evaluate(() => tick(true));
  const f = await p.locator('.hoy-top .fecha').innerText(); ok('Pasar la medianoche: Hoy cambia de fecha', /27/.test(f), f);
  await b.close();
  // fin de semana
  ({ b, p, err } = await abrir('10:00', '2026-11-28'));
  const v = await p.locator('.hoy').innerText(); ok('Sábado sin tomas: estado vacío', /no hay medicación/i.test(v)); if (O) await p.screenshot({ path: `${O}/hoy-vacio.png` });
  await b.close();
  for (const r of res) console.log(r.join(' | '));
  console.log(res.filter((r) => r[0] !== 'OK ').length, 'fallas de', res.length);
})().catch(e => { for (const r of res) console.log(r.join(' | ')); console.error(e); process.exit(1); });
