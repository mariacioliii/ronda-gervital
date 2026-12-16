// Anillo de foco: recorre con Tab cada pantalla y mide el contraste del anillo contra lo que tiene detrás (WCAG 2.4.7 y 1.4.11).
// uso: node foco.js [ancho] [alto]
const { chromium } = require('playwright');
const W = +(process.argv[2] || 390), H = +(process.argv[3] || 844);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, timezoneId: 'America/Montevideo', locale: 'es-UY', reducedMotion: 'reduce' });
  await ctx.route(/supabase\.co/, r => r.abort());
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date('2026-11-26T09:02:00-03:00') }); await p.clock.resume();
  await p.goto('http://localhost:8765/ronda3/'); await p.waitForTimeout(900);
  const medir = async (nombre, max = 90) => {
    await p.evaluate(() => document.querySelectorAll('[data-fv]').forEach((e) => e.removeAttribute('data-fv')));
    const vistos = new Set(); const malos = []; let n = 0;
    for (let i = 0; i < max; i++) {
      await p.keyboard.press('Tab');
      const r = await p.evaluate(() => {
        const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
        const rgb = (s) => { const m = /rgba?\(([^)]+)\)/.exec(s || ''); if (!m) return null; const a = m[1].split(',').map(Number); return a.length > 3 && a[3] === 0 ? null : a; };
        const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
        const el = document.activeElement; if (!el || el === document.body) return { body: true };
        const cs = getComputedStyle(el);
        let fondo = null, q = el.parentElement;
        while (q && !fondo) { const c = rgb(getComputedStyle(q).backgroundColor); if (c && (c[3] === undefined || c[3] > 0.5)) fondo = c; q = q.parentElement; }
        fondo = fondo || [255, 255, 255];
        const oc = rgb(cs.outlineColor), ow = parseFloat(cs.outlineWidth) || 0, os = cs.outlineStyle;
        const propio = rgb(cs.backgroundColor);
        const ya = el.hasAttribute('data-fv'); el.setAttribute('data-fv', '1');
        const id = `${el.tagName}.${String(el.className).split(' ').slice(0, 2).join('.')}|${(el.getAttribute('aria-label') || el.innerText || el.name || '').trim().slice(0, 26)}`;
        if (ya) return { repetido: true };
        const sombra = cs.boxShadow, borde = cs.borderColor;
        const tieneAnillo = os !== 'none' && ow >= 2 && oc;
        return { id, anillo: !!tieneAnillo, contraste: tieneAnillo ? +cr(oc, fondo).toFixed(2) : null, contrastePropio: tieneAnillo && propio ? +cr(oc, propio).toFixed(2) : null, sombra: sombra === 'none' ? '' : sombra.slice(0, 70), borde, fondo: fondo.join(',') };
      });
      if (r.body) { if (n) break; else continue; }
      if (r.repetido) break;
      n++;
      if (!r.anillo ? !/rgb\(91, 30, 54\)/.test(r.sombra + r.borde) : r.contraste < 3) malos.push(r);
    }
    console.log(`${nombre}: ${n} paradas, ${malos.length} sin anillo suficiente`, malos.length ? JSON.stringify(malos.slice(0, 8)) : '');
  };
  await medir('entrada');
  await p.evaluate(async () => { await cargarEjemplo('u-martin'); await loadAll(); const u = staffById('u-lucia'); u.usuario = 'lucia'; iniciarSesion({ ...u, admin: true }, true); render(); });
  await medir('hoy');
  await p.evaluate(() => { const t = tomasDe(today()).find((t) => abierta(estado(t))); A.posponer({ id: t.id, n: 10 }); render(); document.querySelector('#main').focus(); });
  await p.evaluate(() => document.querySelector('.toast [data-act=undo]').focus()); 
  console.log('aviso con Deshacer:', JSON.stringify(await p.evaluate(() => { const el = document.activeElement; const cs = getComputedStyle(el); return { el: el.className, oc: cs.outlineColor, ow: cs.outlineWidth, fv: el.matches(':focus-visible'), fondoToast: getComputedStyle(document.querySelector('.toast')).backgroundColor }; })));
  await p.evaluate(() => { ui.toast = null; render(); }); await p.locator('.pc.pend .a2[data-s="otra"]').nth(1).click(); await p.waitForTimeout(200);
  await medir('hoja otra opción');
  await p.evaluate(() => { A.closeSheet(); goTab('personas'); render(); }); await medir('personas');
  await p.evaluate(() => { A.ficha({ pid: 'p-elena' }); render(); }); await medir('ficha');
  await p.evaluate(() => { ui.ficha = null; A.editarPersona({ pid: 'p-elena' }); render(); }); await medir('editar persona');
  await p.evaluate(() => { A.medEdit({ i: 0 }); render(); }); await medir('hoja medicamento');
  await p.evaluate(() => { A.closeSheet(); A.back(); goTab('historial'); render(); }); await medir('historial');
  await p.evaluate(() => { goTab('mas'); render(); }); await medir('perfil');
  await p.evaluate(() => { A.sub({ sub: 'usuarios' }); render(); }); await medir('usuarios');
  await p.evaluate(() => { A.back(); A.sub({ sub: 'ajustes' }); render(); }); await medir('ajustes');
  await p.evaluate(() => { A.back(); Alarm.probar('ronda'); Sound.stop(); render(); }); await medir('alarma de ronda');
  await p.evaluate(() => { Alarm.cerrar(); Alarm.probar('atraso'); Sound.stop(); render(); }); await medir('alarma de atraso');
  console.log('errores JS', errs.length, errs.slice(0, 3).join(' | '));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
