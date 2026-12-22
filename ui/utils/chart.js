(() => {
  const COLORS = ['#d3301c', '#f07a2b', '#f2b134', '#a8453a', '#e8593a', '#c98a3c', '#7d2f2a', '#ffcf7a'];
  const rows = (t) => String(t || '').split('\n').map((l) => { const m = /^(.*?)[\s,:;=\t]+(-?[\d.,]+)\s*%?\s*$/.exec(l); const v = m && Number(m[2].replace(/,(?=\d{3})/g, '').replace(',', '.')); return m && m[1].trim() && Number.isFinite(v) && v >= 0 ? { name: m[1].trim().slice(0, 40), v } : null; }).filter(Boolean).slice(0, 24);
  const SAMPLE = 'Rent 900\nFood 350\nFun 150\nSavings 200';
  function drawTo(c, list, kind, names) {
    const k = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; c.width = w * k; c.height = h * k; const g = c.getContext('2d'); g.scale(k, k); const ink = getComputedStyle(c).color, total = list.reduce((a, r) => a + r.v, 0); if (!total) return; g.font = '12px "Segoe UI"'; g.textBaseline = 'middle';
    if (kind === 'pie') { const r = Math.min(w / (names ? 4 : 2), h / 2) - 4, cx = names ? r + 10 : w / 2; let a = -Math.PI / 2; list.forEach((x, i) => { const b = a + (x.v / total) * Math.PI * 2; g.beginPath(); g.moveTo(cx, h / 2); g.arc(cx, h / 2, r, a, b); g.closePath(); g.fillStyle = COLORS[i % COLORS.length]; g.fill(); g.strokeStyle = '#140d0d'; g.lineWidth = 1.5; g.stroke(); a = b; }); if (names) list.slice(0, Math.floor(h / 20)).forEach((x, i) => { const y = 14 + i * 20, sx = cx + r + 24; g.fillStyle = COLORS[i % COLORS.length]; g.fillRect(sx, y - 5, 10, 10); g.fillStyle = ink; g.fillText(`${x.name}  ${x.v.toLocaleString()} (${Math.round((x.v / total) * 100)}%)`, sx + 18, y, w - sx - 20); }); return; }
    const top = Math.max(...list.map((r) => r.v)), low = names ? 24 : 4, step = (w - 8) / list.length; list.forEach((x, i) => { const bh = (x.v / top) * (h - low - (names ? 24 : 6)), bw = Math.min(70, step * .7), bx = 4 + step * i + (step - bw) / 2; g.fillStyle = COLORS[i % COLORS.length]; g.fillRect(bx, h - low - bh, bw, bh); if (names) { g.fillStyle = ink; g.textAlign = 'center'; g.fillText(x.name, bx + bw / 2, h - 10, step - 4); g.fillText(x.v.toLocaleString(), bx + bw / 2, h - low - bh - 10, step - 4); g.textAlign = 'left'; } });
  }
  utility({ id: 'chart', name: 'Chart', about: 'Numbers into a picture', icon: 'M5 20V11h3v9zM11 20V4h3v16zM17 20v-6h3v6z',
    settings: [{ key: 'kind', label: 'Kind of chart', type: 'select', value: 'pie', options: [['pie', 'Pie'], ['bars', 'Bars']] }],
    preview(box, me) { const c = me.el('canvas', 'pfill'); box.appendChild(c); drawTo(c, rows(me.data || SAMPLE), me.settings.kind, false); },
    open(box, me) {
      const t = me.el('textarea', 'narea ctext'), c = me.el('canvas', 'bigchart'), n = me.el('p', 'dim', 'One per line: a name, then a number.'); t.value = me.data || ''; t.placeholder = SAMPLE; t.maxLength = 5000; t.setAttribute('aria-label', 'Names and numbers'); c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Chart');
      const show = () => drawTo(c, rows(t.value || SAMPLE), me.settings.kind, true); let s = null; t.oninput = () => { show(); clearTimeout(s); s = setTimeout(() => { s = null; me.save(t.value); }, 300); };
      const w = me.el('div', 'chart'), l = me.el('div'); l.append(n, t); w.append(l, c); box.appendChild(w); show(); t.focus(); const ro = new ResizeObserver(show); ro.observe(c); return () => { ro.disconnect(); if (s) { clearTimeout(s); me.save(t.value); } };
    } });
})();
