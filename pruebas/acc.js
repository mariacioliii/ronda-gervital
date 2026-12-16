// Recorre todas las pantallas de Ronda con datos de prueba, captura y mide.
// uso: node walk.js <carpeta> [ancho] [alto] [escalaTexto] [soloPrincipales]
const { chromium } = require('playwright');
const fs = require('fs');
const O = process.argv[2], W = +(process.argv[3] || 390), H = +(process.argv[4] || 844), TS = process.argv[5] || '', SOLO = process.argv[6] === '1', ZOOM = +(process.argv[7] || 0);
fs.mkdirSync(O, { recursive: true });
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'America/Montevideo', locale: 'es-UY', reducedMotion: 'reduce' });
  await ctx.route(/supabase\.co/, r => r.abort());
  const p = await ctx.newPage();
  const errores = [];
  p.on('console', m => { if (m.type() === 'error' && !/supabase|ERR_FAILED|Failed to load resource/.test(m.text())) errores.push(m.text()); });
  p.on('pageerror', e => errores.push('PAGEERROR ' + e.message));
  await p.clock.install({ time: new Date('2026-11-26T09:02:00-03:00') });
  await p.clock.resume();
  await p.goto('http://localhost:8765/ronda3/'); await p.waitForTimeout(900);
  // Letra del sistema (Android → Pantalla → Tamaño de fuente): el WebView agranda todo el texto en ese porcentaje
  if (ZOOM) await p.addStyleTag({ content: `html, html * { -webkit-text-size-adjust: ${ZOOM}% !important; text-size-adjust: ${ZOOM}% !important; }` });
  if (ZOOM) await p.evaluate(() => window.dispatchEvent(new Event('resize')));
  if (TS) await p.evaluate((ts) => { if (typeof aplicarLetra === 'function') { lsSet('ronda-letra', ts); aplicarLetra(); } }, TS);
  const medidas = {};
  const sh = async (n) => { await p.waitForTimeout(350);
    if (!(await p.evaluate(() => !!window.axe))) await p.addScriptTag({ content: AXE });
    const r = await p.evaluate(async () => { const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }, resultTypes: ['violations', 'incomplete'] });
      const f = (x) => x.map((v) => ({ id: v.id, impact: v.impact, tags: v.tags.filter((t) => /^wcag|best/.test(t)).join(' '), help: v.help, n: v.nodes.length, nodes: v.nodes.slice(0, 4).map((nd) => ({ t: nd.target.join(' '), h: nd.html.slice(0, 160), m: (nd.any[0] || nd.all[0] || nd.none[0] || {}).message })) }));
      return { v: f(r.violations), i: f(r.incomplete), passes: (r.passes || []).length }; });
    medidas[n] = r; };
  const ev = (f, a) => p.evaluate(f, a);
  await sh('00-entrada', false);
  await ev(() => { A.entrar(); render(); }); await sh('00b-entrada-error', false);
  await ev(async () => { await cargarEjemplo('u-martin'); await loadAll(); const u = staffById('u-lucia'); u.usuario = 'lucia'; iniciarSesion(u, true); render(); });
  await sh('01-hoy');
  if (!SOLO) {
    await p.locator('.a-dar').first().click(); await sh('02-hoja-la-tomo', false);
    await p.getByRole('button', { name: /Confirmar/ }).click(); await p.waitForTimeout(600); await sh('03-hoy-registrada');
    await p.locator('.pc.pend .a2[data-s="otra"]').first().click(); await sh('04-hoja-otra', false);
    await p.locator('.opt[data-s="nodio"]').click(); await sh('05-hoja-por-que-no', false);
    await ev(() => { A.closeSheet(); render(); });
    await p.locator('.pc.pend .a2[data-s="otra"]').first().click(); await p.locator('.opt[data-s="cuando"]').click(); await sh('06-hoja-a-que-hora', false);
    await ev(() => { A.closeSheet(); render(); });
    await p.locator('.pc.pend .a2[data-act="ausencia"]').first().click(); await sh('07-hoja-no-vino', false);
    await p.getByRole('button', { name: /Confirmar/ }).click(); await p.waitForTimeout(600); await sh('08-hoy-no-vino');
    await ev(() => { ui.ag = { '13:00': true }; render(); }); await sh('09-hoy-ronda-futura-abierta');
    await ev(() => { ui.ag = null; Alarm.probar('ronda'); Sound.stop(); }); await sh('10-alarma-ronda', false);
    await ev(() => { Alarm.probar('atraso'); Sound.stop(); }); await sh('11-alarma-atraso', false);
    await ev(() => { Alarm.cerrar(); render(); });
    await p.clock.fastForward('50:00'); await ev(() => { tick(true); Alarm.cerrar(); render(); }); await sh('12-hoy-atrasada');
    await p.locator('.pc.tarde .a-dar').first().click().catch(() => {}); await sh('13-hoja-atrasada-hora', false);
    await ev(() => { A.closeSheet(); render(); });
    await ev(() => { goTab('personas'); render(); }); await sh('14-personas');
    await ev(() => { ui.pf.dia = 2; render(); }); await sh('15-personas-dia');
    await ev(() => { ui.pf.dia = null; ui.pf.q = 'zzz'; render(); }); await sh('16-personas-sin-resultado');
    await ev(() => { ui.pf.q = ''; A.ficha({ pid: 'p-elena' }); render(); }); await sh('17-ficha', false);
    await ev(() => { A.editarPersona({ pid: 'p-elena' }); render(); }); await sh('18-editar-persona');
    await ev(() => { A.medEdit({ i: 0 }); render(); }); await sh('19-hoja-medicamento', false);
    await ev(() => { A.closeSheet(); A.nuevaPersona(); render(); A.guardarPersona(); render(); }); await sh('20-nueva-persona-error');
    await ev(() => { A.back(); goTab('historial'); render(); }); await sh('21-historial');
    await ev(() => { ui.hf.estado = 'nodada'; render(); }); await sh('22-historial-no-tomadas');
    await ev(() => { ui.hf.estado = ''; const x = historial(addDays(today(), -3), today()).find((y) => y.e === 'dada'); A.sheet({ s: 'editreg', id: x.id }); render(); }); await sh('23-hoja-corregir', false);
    await ev(() => { A.closeSheet(); goTab('mas'); render(); }); await sh('24-perfil');
    await ev(() => { S.user = { ...S.user, admin: true }; render(); }); await sh('25-perfil-administra');
    await ev(() => { A.sub({ sub: 'equipo' }); render(); }); await sh('26-usuarios');
    await ev(() => { A.sheet({ s: 'miembro' }); render(); }); await sh('27-hoja-usuario-nuevo', false);
    await ev(() => { A.closeSheet(); A.sub({ sub: 'ajustes' }); render(); }); await sh('28-alarmas-y-tiempos');
    await ev(() => { A.sub({ sub: 'importar' }); render(); }); await sh('29-importar');
    await ev(() => { A.back(); A.sheet({ s: 'probar' }); render(); }); await sh('30-hoja-probar', false);
    await ev(() => { A.sheet({ s: 'pin' }); render(); }); await sh('31-hoja-contrasena', false);
    await ev(() => { A.sheet({ s: 'install' }); render(); }); await sh('32-hoja-instalar', false);
    await ev(() => { A.sheet({ s: 'avisos' }); render(); }); await sh('33-hoja-alarma-cerrada', false);
    if (await ev(() => typeof LETRAS !== 'undefined')) {
      await ev(() => { A.sheet({ s: 'letra' }); render(); }); await sh('35-hoja-letra', false);
      await ev(() => { A.closeSheet(); goTab('hoy'); const t = tomasDe(today()).find((t) => t.r && t.r.estado === 'dada'); t.r.conflicto = [{ por: 'u-martin', ts: Date.now(), estado: 'dada', horaReal: '09:07', tsCel: Date.now() }]; window._tc = t.id; ui.ag = { [t.hora]: true }; render(); }); await sh('36-hoy-dos-registros');
      await ev(() => { A.sheet({ s: 'editreg', id: window._tc }); render(); }); await sh('37-hoja-dos-registros', false);
      await ev(() => { delete S.reg.get(window._tc).conflicto; A.closeSheet(); A.editarPersona({ pid: 'p-elena' }); A.medNuevo(); render(); }); await sh('38-hoja-medicamento-nuevo', false);
      await ev(() => { A.closeSheet(); A.back(); const t = tomasDe(today()).find((t) => abierta(estado(t)) && agrupar(tomasDe(today()).filter((x) => x.hora === t.hora && x.p.id === t.p.id && abiertaT(x)))[0].tomas.length > 1); if (t) { A.sheet({ s: 'otra', id: t.id, ids: t.id }); } render(); }); await sh('39-hoja-un-remedio', false);
      await ev(() => { A.closeSheet(); ui.ag = null; });
    }
    // ---- versión candidata: registro quitado, cerrar sesión, «No vino» con registros, reloj corrido ----
    await ev(() => { A.closeSheet(); goTab('hoy'); ui.ag = { '09:00': true };
      const abiertas = tomasDe(today()).filter((t) => t.hora === '09:00' && !t.r);
      const tq = abiertas[0], tn = abiertas[abiertas.length - 1];
      setReg(tq.id, { ...regBase(tq), estado: 'dada', horaReal: '09:10' });
      setReg(tn.id, { ...regBase(tn), estado: 'dada', horaReal: '09:12' });
      window._pq = tq.p.id; window._tq = tq.id; window._pn = tn.p.id; anularReg(tq.id, 'Lo anoté antes de dársela'); render(); });
    await sh('40-hoy-registro-quitado');
    await ev(() => { const t = tomasDe(today()).find((t) => t.id === window._tq); A.sheet({ s: 'cuando', id: t.id, ids: t.id }); render(); }); await sh('41-hoja-fuera-de-hora-registro-quitado', false);
    await ev(() => { A.closeSheet(); goTab('historial'); ui.hf.rango = 'hoy'; ui.hf.estado = ''; ui.hf.pid = window._pq; render(); }); await sh('42-historial-registro-quitado');
    await ev(() => { ui.hf.pid = ''; ui.hf.rango = '7'; goTab('hoy'); ui.ag = { '09:00': true }; render(); A.ausencia({ pid: window._pn }); render(); }); await sh('43-hoja-no-vino-con-registros', false);
    await ev(() => { A.closeSheet(); goTab('mas'); render(); A.logout(); render(); }); await sh('44-hoja-cerrar-sesion', false);
    await ev(() => { A.closeSheet(); goTab('hoy'); ui.ag = null; Nube.relojDif = 12 * 60000; render(); }); await sh('45-hoy-reloj-adelantado', false);
    await ev(() => { Nube.relojDif = 0; render(); });
    await ev(() => { A.closeSheet(); goTab('hoy'); for (const t of tomasDe(today())) setReg(t.id, { ...regBase(t), estado: 'dada', horaReal: '09:05' }); render(); }); await sh('34-hoy-todo-registrado');
  }
  fs.writeFileSync(`${O}/axe.json`, JSON.stringify({ viewport: [W, H], errores, medidas }, null, 1));
  const tot = {}; const inc = {};
  for (const [n, m] of Object.entries(medidas)) { for (const v of m.v) (tot[v.id] = tot[v.id] || { impact: v.impact, tags: v.tags, help: v.help, pantallas: [], ej: v.nodes[0] }).pantallas.push(n); for (const v of m.i) (inc[v.id] = inc[v.id] || { help: v.help, pantallas: [], ej: v.nodes[0] }).pantallas.push(n); }
  console.log('pantallas', Object.keys(medidas).length, 'errores consola', errores.length);
  console.log('VIOLACIONES'); for (const [k, v] of Object.entries(tot)) console.log(' ', k, '[' + v.impact + ']', v.tags, '|', v.help, '|', v.pantallas.length, 'pantallas:', v.pantallas.slice(0, 6).join(','), '\n     ej:', JSON.stringify(v.ej));
  console.log('A REVISAR A MANO'); for (const [k, v] of Object.entries(inc)) console.log(' ', k, '|', v.help, '|', v.pantallas.length, 'pantallas', '\n     ej:', JSON.stringify(v.ej));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
