// Sondas de accesibilidad con teclado, foco y contraste no textual. uso: node acc2.js [carpeta]
const { chromium } = require('playwright');
const fs = require('fs');
const O = process.argv[2] || require('path').join(__dirname, 'salida', 'acc2'); fs.mkdirSync(O, { recursive: true });
const out = []; const log = (k, v) => { out.push([k, v]); console.log(k, '→', typeof v === 'string' ? v : JSON.stringify(v)); };
(async () => {
  const b = await chromium.launch();
  const abrir = async (W, H, movil) => {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: !!movil, hasTouch: !!movil, timezoneId: 'America/Montevideo', locale: 'es-UY', reducedMotion: 'reduce' });
    await ctx.route(/supabase\.co/, r => r.abort());
    const p = await ctx.newPage();
    await p.clock.install({ time: new Date('2026-11-26T09:02:00-03:00') }); await p.clock.resume();
    await p.goto('http://localhost:8765/ronda3/'); await p.waitForTimeout(800);
    await p.evaluate(async () => { await cargarEjemplo('u-martin'); await loadAll(); const u = staffById('u-lucia'); u.usuario = 'lucia'; iniciarSesion({ ...u, admin: true }, true); render(); });
    await p.waitForTimeout(300);
    return { ctx, p };
  };
  const act = (p) => p.evaluate(() => { const a = document.activeElement; return a === document.body ? 'BODY' : (a.tagName + '.' + String(a.className).split(' ')[0] + ' «' + (a.getAttribute('aria-label') || a.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40) + '»'); });

  // T1 la hoja conserva su desplazamiento al elegir un motivo (320×568)
  { const { ctx, p } = await abrir(320, 568, true);
    await p.locator('.pc.pend .a2[data-s="otra"]').nth(1).click(); await p.locator('.opt[data-s="nodio"]').click(); await p.waitForTimeout(300);
    const antes = await p.evaluate(() => { const s = document.querySelector('.sheet'); s.scrollTop = 9999; return [s.scrollTop, s.scrollHeight, s.clientHeight]; });
    await p.locator('.opt[data-k="motivo"]').last().click({ force: true }); await p.waitForTimeout(300);
    const desp = await p.evaluate(() => document.querySelector('.sheet').scrollTop);
    log('T1 hoja «por qué no» 320×568: desplazamiento antes/después de elegir el último motivo', { antes, desp });
    await ctx.close(); }

  // Teclado en pantalla de escritorio angosta (sin barra lateral) y ancha
  for (const [W, H] of [[600, 800], [1280, 800]]) {
    const { ctx, p } = await abrir(W, H, false);
    // T2 foco después de apretar una pastilla de filtro
    await p.evaluate(() => { goTab('historial'); render(); });
    await p.locator('.seg button').nth(0).focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
    log(`T2 [${W}] foco después de activar «Hoy» del período con Enter`, await act(p));
    // T6 foco tapado por la barra de pestañas al recorrer Hoy con Tab
    await p.evaluate(() => { goTab('hoy'); render(); window.scrollTo(0, 0); });
    const tapados = []; let n = 0; const vistos = [];
    await p.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {});
    for (let i = 0; i < 70; i++) { await p.keyboard.press('Tab'); const r = await p.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return null; const r = a.getBoundingClientRect(); const tb = document.querySelector('.tabs'); const t = tb && getComputedStyle(tb).display !== 'none' ? tb.getBoundingClientRect() : null; const enTabs = !!a.closest('.tabs, .side'); const cs = getComputedStyle(a); const tapado = t && !enTabs && r.top >= t.top - 1; const parcial = t && !enTabs && r.bottom > t.top + 1 && r.top < t.top; const fuera = r.bottom < 0 || r.top > innerHeight; return { n: (a.getAttribute('aria-label') || a.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30), tapado, parcial, fuera, ow: cs.outlineWidth, oc: cs.outlineColor, os: cs.outlineStyle, fv: a.matches(':focus-visible') }; }); if (!r) break; n++; vistos.push(r.n); if (r.tapado || r.fuera) tapados.push(r); if (r.parcial) tapados.push({ ...r, n: r.n + ' (parcial)' }); if (i === 3) log(`T5a [${W}] anillo de foco en Hoy`, r); }
    log(`T6 [${W}] Hoy con Tab: ${n} paradas; tapadas por la barra o fuera de pantalla`, tapados.map((x) => x.n));
    log(`T6b [${W}] orden`, vistos.slice(0, 14).join(' | '));
    // T3 y T4: hoja abierta con teclado, Tab no debe salir; Escape cierra y devuelve el foco
    await p.evaluate(() => { window.scrollTo(0, 0); });
    await p.locator('.pc.pend .a-dar').first().focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    log(`T3a [${W}] foco al abrir la hoja de confirmar`, await act(p));
    const fuera = []; for (let i = 0; i < 14; i++) { await p.keyboard.press('Tab'); const en = await p.evaluate(() => { const a = document.activeElement; return a === document.body ? 'BODY' : a.closest('.sheet') ? 'hoja' : a.closest('.toast') ? 'aviso' : 'FONDO:' + (a.textContent || '').trim().slice(0, 20); }); if (en !== 'hoja') fuera.push(en); }
    log(`T3b [${W}] 14 Tab dentro de la hoja; salidas al fondo`, fuera);
    await p.keyboard.press('Escape'); await p.waitForTimeout(250);
    log(`T4 [${W}] foco después de cerrar con Escape`, await act(p));
    // T5 anillo en la alarma
    await p.evaluate(() => { Alarm.probar('ronda'); Sound.stop(); }); await p.waitForTimeout(250);
    await p.keyboard.press('Tab'); 
    log(`T5b [${W}] anillo de foco en la alarma`, await p.evaluate(() => { const a = document.activeElement; const cs = getComputedStyle(a); return { n: a.textContent.trim(), oc: cs.outlineColor, ow: cs.outlineWidth, fondoAlarma: getComputedStyle(document.querySelector('.alarm')).backgroundColor, fondoBoton: cs.backgroundColor }; }));
    await p.screenshot({ path: `${O}/alarma-foco-${W}.png` });
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await ctx.close();
  }

  // T10 contraste no textual: bordes de campos, interruptor apagado, segmento elegido
  { const { ctx, p } = await abrir(390, 844, true);
    const medir = () => p.evaluate(() => {
      const lum = (c) => { const a = c.map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * a[0] + .7152 * a[1] + .0722 * a[2]; };
      const parse = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); const v = m[1].split(/[, /]+/).map(Number); return { c: v.slice(0, 3), a: v.length > 3 ? v[3] : 1 }; };
      const fondoDe = (el) => { for (let e = el; e; e = e.parentElement) { const b = parse(getComputedStyle(e).backgroundColor); if (b.a >= .99) return b.c; } return [255, 255, 255]; };
      const cr = (a, b) => { const L1 = lum(a), L2 = lum(b); return +((Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05)).toFixed(2); };
      const res = [];
      document.querySelectorAll('input:not([type=hidden]):not([type=file]), select, textarea').forEach((el) => { const cs = getComputedStyle(el); if (!el.offsetWidth) return; const bd = parse(cs.borderTopColor), bg = parse(cs.backgroundColor).a ? parse(cs.backgroundColor).c : fondoDe(el), fuera = fondoDe(el.parentElement); res.push({ que: 'campo ' + (el.dataset.f || el.dataset.pf || el.dataset.hf || el.dataset.fu || el.dataset.fm || el.type), borde: cs.borderTopWidth + ' ' + cs.borderTopColor, bordeVsFuera: cr(bd.c, fuera), rellenoVsFuera: cr(bg, fuera) }); });
      document.querySelectorAll('.sw').forEach((el) => { const cs = getComputedStyle(el); const k = getComputedStyle(el, '::after'); const on = el.closest('[aria-checked]').getAttribute('aria-checked'); res.push({ que: 'interruptor ' + on, pista: cs.backgroundColor, borde: cs.borderTopWidth + ' ' + cs.borderTopColor, perilla: k.backgroundColor, pistaVsFuera: cr(parse(cs.backgroundColor).c, fondoDe(el.parentElement)), perillaVsPista: cr(parse(k.backgroundColor).c, parse(cs.backgroundColor).c) }); });
      document.querySelectorAll('.seg button').forEach((el) => { const cs = getComputedStyle(el); const pista = fondoDe(el.parentElement); const bg = parse(cs.backgroundColor); res.push({ que: 'segmento ' + el.textContent.trim() + ' ' + el.getAttribute('aria-pressed'), fondo: cs.backgroundColor, borde: cs.borderTopWidth + ' ' + cs.borderTopColor, color: cs.color, peso: cs.fontWeight, fondoVsPista: bg.a ? cr(bg.c, pista) : 1 }); });
      document.querySelectorAll('.dpills button').forEach((el, i) => { if (i > 1) return; const cs = getComputedStyle(el); res.push({ que: 'pastilla ' + el.textContent.trim() + ' ' + el.getAttribute('aria-pressed'), fondo: cs.backgroundColor, borde: cs.borderTopWidth + ' ' + cs.borderTopColor, bordeVsFuera: cr(parse(cs.borderTopColor).c, fondoDe(el.parentElement)) }); });
      document.querySelectorAll('.dsel button').forEach((el, i) => { if (i > 1) return; const cs = getComputedStyle(el); res.push({ que: 'día ' + el.textContent.trim() + ' ' + el.getAttribute('aria-pressed'), fondo: cs.backgroundColor, borde: cs.borderTopWidth + ' ' + cs.borderTopColor, fondoVsFuera: cr(parse(cs.backgroundColor).c, fondoDe(el.parentElement)), bordeVsFuera: cr(parse(cs.borderTopColor).c, fondoDe(el.parentElement)) }); });
      document.querySelectorAll('.opt[aria-pressed]').forEach((el, i) => { if (i > 1) return; const cs = getComputedStyle(el); res.push({ que: 'opción ' + el.textContent.trim().slice(0, 14) + ' ' + el.getAttribute('aria-pressed'), fondo: cs.backgroundColor, borde: cs.borderTopWidth + ' ' + cs.borderTopColor, sombra: cs.boxShadow.slice(0, 60) }); });
      return res; });
    await p.evaluate(() => { goTab('historial'); render(); }); log('T10 historial', await medir());
    await p.evaluate(() => { goTab('personas'); render(); }); log('T10 personas', await medir());
    await p.evaluate(() => { A.editarPersona({ pid: 'p-elena' }); render(); }); log('T10 editar persona', await medir());
    await p.evaluate(() => { A.back(); goTab('mas'); A.sub({ sub: 'ajustes' }); S.cfg.vibrar = false; render(); }); log('T10 ajustes', await medir());
    await p.evaluate(() => { goTab('hoy'); render(); }); await p.locator('.pc.pend .a2[data-s="otra"]').nth(1).click(); await p.locator('.opt[data-s="cuando"]').click(); await p.waitForTimeout(200);
    await p.locator('.opt[data-k="horaReal"]').first().click(); await p.waitForTimeout(200); log('T10 hoja a qué hora (una opción elegida)', await medir());
    await p.screenshot({ path: `${O}/hoja-cuando-elegida.png` });
    await ctx.close(); }
  fs.writeFileSync(`${O}/acc2.json`, JSON.stringify(out, null, 1));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
