// Comprobaciones de lo corregido tras las revisiones independientes. uso: node prueba4.js
const { chromium } = require('playwright');
const res = []; const ok = (n, c, d = '') => { res.push(!!c); console.log(`${c ? 'OK   ' : 'FALLA'} | ${n} | ${String(d).slice(0, 260)}`); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'America/Montevideo', locale: 'es-UY', reducedMotion: 'reduce' });
  await ctx.route(/supabase\.co/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date('2026-11-26T09:02:00-03:00') }); await p.clock.resume();
  await p.goto('http://localhost:8765/ronda3/'); await p.waitForTimeout(800);
  await p.evaluate(async () => { await cargarEjemplo('u-martin'); await loadAll(); const u = staffById('u-lucia'); u.usuario = 'lucia'; iniciarSesion({ ...u, admin: true }, true); S.cfg.sonido = false; render(); });
  // 1. «Recordarme en 30 min»: no corre la hora de la toma y suena a la hora elegida
  const id = await p.evaluate(() => { const t = tomasDe(today()).find((t) => t.p.id === 'p-julio' && t.hora === '09:00'); Alarm.marcar('r09:00'); A.posponer({ id: t.id, n: 30 }); render(); return t.id; });
  let tt = await p.evaluate(() => ui.toast && ui.toast.msg || document.querySelector('.toast')?.innerText || '');
  ok('«Recordarme en 30 min» avisa a qué hora recuerda y que sigue sin registrar', /Te lo recuerdo a las 09:32\. Sigue sin registrar/.test(tt), tt);
  let card = (await p.evaluate(() => { ui.ag = { '09:00': true }; render(); return document.querySelector('.pc[data-pid="p-julio"]').innerText; })).replace(/\n/g, ' ');
  ok('La tarjeta dice «Recordatorio 09:32», no «Para las»', /Recordatorio 09:32/.test(card) && !/Para las/.test(card), card);
  await p.evaluate(() => { Alarm.marcar('a09:00'); }); await p.clock.fastForward('29:00'); const antesRec = await p.evaluate(() => !!Alarm.activa);
  await p.clock.fastForward('02:00'); await p.waitForTimeout(300);
  let al = await p.evaluate(() => Alarm.activa && { k: Alarm.activa.kind, t: Alarm.activa.total, p: Alarm.activa.pospuesta, antes: false });
  if (al) al.antes = antesRec;
  ok('A las 09:33 suena el recordatorio, solo por esa toma', al && al.t === 1 && al.p === true && al.antes === false, JSON.stringify(al));
  await p.evaluate(() => { Alarm.cerrar(); Sound.stop(); render(); });
  const est = await p.evaluate((id) => estado(tomaPorId(id)), id);
  ok('Pasado el margen de la ronda la toma figura atrasada aunque tenga recordatorio (el atraso se cuenta desde la hora de la ronda)', est === 'atrasada', est);
  await p.evaluate(() => { Alarm.check(); }); al = await p.evaluate(() => !!Alarm.activa);
  ok('El recordatorio no vuelve a sonar una segunda vez', al === false);
  // 2. Hora que todavía no llegó
  await p.evaluate((id) => { ui.toast = null; A.sheet({ s: 'cuando', id }); ui.form.horaReal = '21:10'; A.guardarCuando({ id }); render(); }, id);
  tt = await p.evaluate(() => ui.toast && ui.toast.msg || document.querySelector('.toast')?.innerText || '');
  ok('Registrar con una hora que todavía no llegó (21:10 a las 09:33): no se guarda y lo dice', /todavía no llegó/.test(tt) && await p.evaluate((id) => !esFinal(S.reg.get(id)), id), tt);
  await p.evaluate(() => { A.closeSheet(); render(); });
  // 3. Historial: una toma sin registro válido no viene con «La tomó» elegido
  await p.evaluate((id) => { setReg(id, { ...regBase(tomaPorId(id)), estado: 'dada', horaReal: '09:10' }); anularReg(id, 'Lo anoté antes de dársela'); A.sheet({ s: 'editreg', id }); render(); }, id);
  const hoja = await p.evaluate(() => ({ tx: document.querySelector('.sheet').innerText.replace(/\n+/g, ' · '), sel: document.querySelectorAll('.sheet .seg [aria-pressed="true"]').length, dis: document.querySelector('.sheet [data-act="guardarEdit"]').disabled }));
  ok('Corregir desde el historial un registro quitado: nada elegido, «Guardar» inactivo y el aviso del registro quitado a la vista', hoja.sel === 0 && hoja.dis && /Registro quitado\. Ronda no sabe si la medicación se dio/.test(hoja.tx), hoja.tx);
  await p.evaluate((id) => { A.guardarEdit({ id }); }, id);
  ok('Aunque se llame a guardar, sin elegir estado no se crea ningún registro', await p.evaluate((id) => !esFinal(S.reg.get(id)), id));
  await p.evaluate(() => { A.closeSheet(); render(); });
  card = (await p.evaluate(() => { ui.ag = { '09:00': true }; render(); return document.querySelector('.pc[data-pid="p-julio"]').innerText; })).replace(/\n/g, ' ');
  ok('Registro quitado: lo primero que se lee es que Ronda no sabe si se dio', /Registro quitado\. Ronda no sabe si la medicación se dio: confirmalo con Lucía antes de registrar\. Lo quitó Lucía/.test(card), card);
  // 4. «No vino»: dice qué horas quedan sin alarma
  await p.evaluate(() => { A.ausencia({ pid: 'p-raul' }); render(); });
  const nv = await p.evaluate(() => document.querySelector('.sheet').innerText.replace(/\n+/g, ' · '));
  ok('«No vino» nombra las horas que quedan sin alarma y cómo se cambia si llega más tarde', /\(09:00, 13:00 y 16:00\)/.test(nv) && /no suena la alarma/.test(nv) && /No vinieron/.test(nv), nv);
  await p.evaluate(() => { A.closeSheet(); render(); });
  // 5. Reloj corrido: dice la hora de Uruguay, también un día sin rondas
  const rel = await p.evaluate(() => { Nube.relojDif = 12 * 60000; render(); return document.querySelector('.sync-bar')?.innerText.replace(/\n+/g, ' · ') || ''; });
  ok('Aviso de reloj: dice la hora del celular y la de Uruguay', /adelantada 12 min/.test(rel) && /en Uruguay son las 09:2\d/.test(rel), rel);
  ok('Sin errores de JavaScript', errs.length === 0, errs.join(' | '));
  console.log(`\n${res.filter((x) => !x).length} fallas de ${res.length}`);
  await b.close();
})().catch((e) => { console.log('FALLA | LA PRUEBA SE CORTÓ | ' + e.message); process.exit(1); });
