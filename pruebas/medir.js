(() => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
  // capa superior: si hay hoja, alarma o ficha, medir solo eso
  const top = document.querySelector('.alarm') || document.querySelector('.sheet') || document.querySelector('.drawer') || document.querySelector('#app');
  const nombre = (el) => (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.className || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  // 1) objetivos táctiles
  const chicos = [], sinNombre = [];
  top.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=option], label.btn').forEach((el) => {
    if (!vis(el) || el.closest('.side') || el.closest('[hidden]')) return;
    const r = el.getBoundingClientRect();
    if (r.width < 44 || r.height < 44) chicos.push({ n: nombre(el), c: String(el.className).slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) });
    if (el.tagName === 'BUTTON' && !nombre(el).replace(String(el.className), '').trim()) sinNombre.push(String(el.className));
    if (/INPUT|SELECT|TEXTAREA/.test(el.tagName) && el.type !== 'file') { const lab = el.getAttribute('aria-label') || el.closest('label')?.textContent.trim(); if (!lab) sinNombre.push('campo ' + (el.dataset.f || el.type)); }
  });
  // 2) contraste de texto
  const lum = (c) => { const a = c.map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * a[0] + .7152 * a[1] + .0722 * a[2]; };
  const parse = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[, /]+/).map(Number); return { c: v.slice(0, 3), a: v.length > 3 ? v[3] : 1 }; };
  const mezcla = (fg, a, bg) => fg.map((v, i) => v * a + bg[i] * (1 - a));
  const fondo = (el) => { const capas = []; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); const b = parse(s.backgroundColor); if (b && b.a > 0) { capas.push(b); if (b.a >= 1) break; } if (s.backgroundImage && s.backgroundImage !== 'none') return null; } let c = [255, 255, 255]; for (const k of capas.reverse()) c = mezcla(k.c, k.a, c); return c; };
  const contraste = []; const vistos = new Set();
  const w = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const t = n.nodeValue.trim(); if (!t) continue; const el = n.parentElement; if (!vis(el) || el.closest('.side') || el.closest('[aria-hidden=true]')) continue;
    const s = getComputedStyle(el); const fg = parse(s.color); const bg = fondo(el); if (!fg || !bg) continue;
    let op = 1; for (let e = el; e; e = e.parentElement) op *= +getComputedStyle(e).opacity;
    const c = mezcla(fg.c, fg.a * op, bg); const L1 = lum(c), L2 = lum(bg); const ratio = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
    const px = parseFloat(s.fontSize), bold = +s.fontWeight >= 700; const grande = px >= 24 || (px >= 18.66 && bold);
    const min = grande ? 3 : 4.5;
    if (ratio < min) { const k = `${el.className}|${Math.round(ratio * 10)}`; if (vistos.has(k)) continue; vistos.add(k); contraste.push({ t: t.slice(0, 30), c: String(el.className).slice(0, 24) || el.tagName, r: +ratio.toFixed(2), px, dis: !!el.closest('[disabled]') }); }
  }
  // 3) desborde horizontal y textos cortados
  const VW = window.__W0 || innerWidth; /* ancho real de la pantalla: con la letra del sistema ampliada, innerWidth crece si algo desborda */
  const desborde = document.documentElement.scrollWidth > VW + 1;
  const cortados = [];
  top.querySelectorAll('button, b, span, h1, h2, h3, p').forEach((el) => { if (!vis(el) || el.closest('.side') || el.closest('.sr') || el.children.length) return; /* .sr: texto solo para lector de pantalla, recortado a propósito */ const s = getComputedStyle(el); if ((s.overflow === 'hidden' || s.textOverflow === 'ellipsis') && el.scrollWidth > el.clientWidth + 1) cortados.push(nombre(el)); const r = el.getBoundingClientRect(); if ((r.right > VW + 1 || r.left < -1) && !el.closest('.dpills,.rueda,.preview,.sr,.rpills,.stories')) cortados.push('SALE: ' + nombre(el)); });
  const minFont = Math.min(...[...top.querySelectorAll('*')].filter((e) => vis(e) && !e.closest('.side') && [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())).map((e) => parseFloat(getComputedStyle(e).fontSize)));
  return { chicos, sinNombre, contraste, desborde, cortados: [...new Set(cortados)].slice(0, 12), minFont };
})()
