// The TorinAI look of the full window (theme "desk"): background art, pixel lettering, name banner and header.
// The drawn scene is only used where the picture file is missing. Nothing here talks to the PC.
(() => {
  if (!work) return;
  const el = (tag, id, html = '') => { const d = document.createElement(tag); if (id) d.id = id; d.innerHTML = html; return d; };

  // ---------- pixel lettering (5 x 7), so no font has to be installed ----------
  const G = { A: '0E11111F111111', B: '1E11111E11111E', C: '0E11101010110E', D: '1E11111111111E', E: '1F10101E10101F', F: '1F10101E101010', G: '0E11101711110F', H: '1111111F111111', I: '0E04040404040E',
    J: '0702020202120C', K: '11121418141211', L: '1010101010101F', M: '111B1515111111', N: '11191513111111', O: '0E11111111110E', P: '1E11111E101010', Q: '0E11111115120D', R: '1E11111E141211',
    S: '0F10100E01011E', T: '1F040404040404', U: '1111111111110E', V: '11111111110A04', W: '1111111515150A', X: '11110A040A1111', Y: '11110A04040404', Z: '1F01020408101F', '/': '01010204081010', _: '0000000000001F', ' ': '00000000000000' };
  function pix(text, px) {
    const t = String(text).toUpperCase(); let d = '';
    [...t].forEach((ch, i) => { const g = G[ch] || G[' ']; for (let y = 0; y < 7; y++) { const row = parseInt(g.substr(y * 2, 2), 16); for (let x = 0; x < 5; x++) if (row & (16 >> x)) d += `M${i * 6 + x} ${y}h1.12v1.12h-1.12z`; } });
    const w = Math.max(1, t.length * 6 - 1);
    return `<svg class="pix" role="img" aria-label="${esc(t)}" viewBox="0 0 ${w} 7" style="width:${w * px}px;height:${7 * px}px;stroke:none;fill:currentColor" shape-rendering="crispEdges"><path d="${d}" fill="currentColor"/></svg>`;
  }

  // ---------- the autumn lake behind the panels ----------
  function art() {
    const W = 480, H = 270, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'); let seed = 11; const rnd = (n) => (seed = (seed * 16807) % 2147483647) % n;
    const box = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); };
    ['#6f9fc0', '#86b0c8', '#a3c2cc', '#c3cfc6', '#e4cfae', '#f6c48e', '#f3a878', '#e98d68'].forEach((col, i) => box(0, i * 20, W, 20, col));
    for (let i = 0; i < 70; i++) { const x = rnd(W), y = 10 + rnd(90), w = 12 + rnd(40); box(x, y, w, 2, '#f6e3c8'); box(x + 4, y + 2, w - 6, 2, '#eccdb4'); }
    box(232, 84, 26, 18, '#ffe3a8'); box(236, 80, 18, 26, '#ffe3a8');
    const ridge = (base, amp, col) => { let y = base; for (let x = 0; x < W; x += 3) { y = Math.max(base - amp, Math.min(base + 6, y + rnd(7) - 3)); box(x, y, 3, 176 - y, col); } };
    ridge(132, 40, '#a88a98'); ridge(148, 26, '#7d6276'); ridge(164, 16, '#513f4e');
    [['#d79a82', 170], ['#b9857c', 196], ['#80727c', 222], ['#4f5f74', 248]].forEach(([col, y]) => box(0, y, W, 30, col));
    for (let i = 0; i < 520; i++) { const y = 172 + rnd(98); box(rnd(W), y, 3 + rnd(14), 1, ['#f8c795', '#e9a27c', '#8d6f7d', '#3c4a63'][rnd(4)]); }
    const leaf = () => ['#e8380d', '#c22d08', '#ff6a33', '#8e1f0a', '#f2541f'][rnd(5)];
    const crown = (x, y, r, n) => { for (let i = 0; i < n; i++) { const a = rnd(628) / 100, d = Math.sqrt(rnd(1000) / 1000) * r; box(x + Math.cos(a) * d, y + Math.sin(a) * d * .62, 2 + rnd(3), 2 + rnd(2), leaf()); } };
    box(452, 20, 5, 130, '#3b1d17'); box(10, 60, 6, 210, '#3b1d17');
    crown(470, 18, 60, 900); crown(420, 0, 46, 420); crown(2, 80, 40, 620); crown(16, 170, 34, 420);
    return cv.toDataURL('image/png');
  }
  const paint = () => { let own; try { own = localStorage.getItem('torin-bg'); } catch {} body.style.setProperty('--art', own ? `url("${own}")` : `var(--lake), url("${art()}")`); };
  paint();

  // ---------- the name banner and header ----------
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const head = $('head'), main = $('main'), h1 = head.querySelector('h1');
  const brand = el('div', 'tbrand', `${'<svg class="torii" viewBox="0 0 14 12" aria-hidden="true" style="width:42px;height:36px;stroke:none;fill:var(--k-ff5a2b)" shape-rendering="crispEdges"><path d="M0 0h2v1h10V0h2v2h-1v1H1V2H0zM2 5h10v1.6H2zM3 3h2v9H3zM9 3h2v9H9zM6 3h2v2H6z"/></svg>'}${pix('TorinAI_', 3)}<i></i><span>Windows AI Assistant</span>`);
  head.prepend(brand);
  const chead = el('div', 'chead', `<button type="button" id="tburger" aria-label="Show or hide the sidebar" title="Sidebar (Ctrl+B)">${svg('M4 6h16M4 12h16M4 18h16')}</button><span id="ctitle"></span><span id="cmode"></span><i id="cdot"></i>`);
  main.insertBefore(chead, $('view'));
  $('tburger').onclick = toggleSide;
  function titles() {
    $('ctitle').innerHTML = pix(h1.textContent.slice(0, 40), 2);
    const s = statusEl.dataset.s || 'ready';
    $('cmode').innerHTML = pix(`TorinAI // ${s === 'ready' ? 'Ready' : s === 'working' ? 'Asking' : 'Needs you'}`, 2);
    $('cdot').dataset.s = s; $('cdot').title = statusEl.textContent;
  }
  for (const node of [h1, statusEl]) new MutationObserver(titles).observe(node, { childList: true, characterData: true, subtree: true, attributes: true });
  titles();
  // ---------- a gust of pixel leaves when you start a new conversation or pick a pixel theme; it blows over once and is gone ----------
  window.leafGust = () => {
    if (!body.classList.contains('desk') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    $('leaves')?.remove(); const r = (a, b) => a + Math.random() * (b - a);
    const box = el('div', 'leaves', Array.from({ length: 16 }, (_, i) => `<svg viewBox="0 0 9 9" shape-rendering="crispEdges" style="--x:${r(-20, 85).toFixed()}%;--s:${[14, 18, 18, 27][i % 4]}px;--go:${r(120, 420).toFixed()}px;--t:${r(1.8, 3).toFixed(2)}s;--d:${r(0, .7).toFixed(2)}s;--c:var(--leaf${i % 4 + 1})"><path d="M4 0h1v2h1v1h1V2h1v2h1v1H8v1H7v1H5v2H4V7H2V6H1V5H0V4h1V2h1v1h1V2h1z"/></svg>`).join('')); box.setAttribute('aria-hidden', 'true');
    (body.classList.contains('low') ? card : main).prepend(box); setTimeout(() => box.remove(), 4000);
  };
  $('newconv').addEventListener('click', () => window.leafGust());
  // the send arrow in the TorinAI look
  const sp = $('send').querySelector('path'); const syncArrow = () => sp.setAttribute('d', body.classList.contains('desk') ? 'M3 11.5 21 3l-7 18-3-7.5zM11 13.5 21 3' : 'M12 19V5M5 12l7-7 7 7');
  new MutationObserver(syncArrow).observe(body, { attributes: true, attributeFilter: ['class'] }); syncArrow();

  // ---------- your own background picture (stays on this PC) ----------
  const themeBox = $('theme').closest('details');
  const pick = el('label', null, 'TorinAI background: picture, GIF or video (stays on this PC) <input type="file" id="tbg" accept="image/*,video/mp4,video/webm">');
  const said = el('small', 'tbgsaid');
  const reset = el('button', 'tbgreset', 'Use the standard background'); reset.type = 'button';
  themeBox.append(pick, said, reset);
  $('tbg').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; said.textContent = 'Saving…'; said.textContent = await window.torinBg.save(f); paint(); };
  reset.onclick = async () => { await window.torinBg.clear(); $('tbg').value = ''; said.textContent = ''; paint(); };
})();
