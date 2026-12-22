// The floating bar in the TorinAI look: name on top, a fixed answer area, and a footer with Quit and Review / Send.
(() => {
  if (work) return;
  const el = (tag, id, html = '') => { const d = document.createElement(tag); d.id = id; d.innerHTML = html; return d; };
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const head = el('div', 'bbrand'); head.setAttribute('role', 'img'); head.setAttribute('aria-label', 'TorinAI');
  const foot = el('div', 'bfoot', `<button type="button" id="bquit" title="Close TorinAI completely">${svg('M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0')}Quit TorinAI</button><div class="bact">
    <button type="button" id="breview" title="Open the full window to read this conversation">${svg('M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z')}Review</button>
    <button type="button" id="bsend" title="Send (Enter)">${svg('M3 11.5 21 3l-7 18-3-7.5zM11 13.5 21 3')}Send</button></div><div id="bstat"></div>`);
  card.prepend(head); card.append(foot);
  head.title = 'Double-click to shrink to the logo'; head.ondblclick = () => window.pinMini();
  $('bquit').onclick = () => window.api.quit();
  $('bsend').onclick = () => $('send').click();
  $('breview').onclick = () => goLayout('work');
  const stat = () => { $('bstat').textContent = `● TORINAI v${window.appVersion || ''}  •  トリナイ`; };
  stat(); window.addEventListener('settings', stat);

  // ---------- the header strip: date and time (local clock only) ----------
  const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const dash = el('div', 'bdash', `<button type="button" id="ichip" aria-expanded="false" aria-controls="ipop" title="Date and time: show details"><b id="ctime"></b></button><span id="bready" role="status"></span>`);
  const ipop = el('div', 'ipop', `<div class="tile"><b id="tdate"></b><span id="tyear"></span></div><div class="tile"><b id="ttime"></b><span>Local</span></div>`);
  ipop.className = 'pop'; ipop.hidden = true;
  card.append(dash, ipop);
  const ready = () => { $('bready').dataset.s = statusEl.dataset.s || 'ready'; $('bready').textContent = statusEl.textContent || 'Ready'; };
  new MutationObserver(ready).observe(statusEl, { childList: true, characterData: true, subtree: true, attributes: true }); ready();
  const show = (open) => { ipop.hidden = !open; $('ichip').setAttribute('aria-expanded', String(open)); };
  $('ichip').onclick = () => show(ipop.hidden);
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.pop, #ichip')) show(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') show(false); });
  function tick() {
    if (document.hidden || body.classList.contains('mini')) return;
    const d = new Date();
    $('tdate').textContent = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); $('tyear').textContent = d.getFullYear();
    $('ttime').textContent = $('ctime').textContent = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  tick(); setInterval(tick, 5000);
})();
