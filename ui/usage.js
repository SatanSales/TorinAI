// What TorinAI itself counted today: the gauges in the right panel and the lines in Settings. No service or model is named here.
(() => {
  const box = $('usagebox'), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }; let data = null;
  const row = (label, value) => { const r = el('div', 'urow'); r.append(el('span', '', label), el('b', '', value)); box.appendChild(r); };
  const num = (n) => n.toLocaleString(), left = () => (data.spent ? 'Used up' : data.limit ? data.left + '% left' : 'Not known');
  function lines() {
    box.textContent = ''; row('Requests sent', num(data.requests)); row('Tokens', num(data.tokens));
    row('Daily limit' + (data.limit ? ' (' + num(data.limit) + (data.from === 'typed' ? ', yours' : '') + ')' : ''), left().toLowerCase());
  }
  // ---------- the gauges (full window) ----------
  // the count starts again at midnight Pacific time, like the free allowances do
  const untilReset = () => { const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Los_Angeles', hour: '2-digit', minute: '2-digit' }).format(new Date()).split(':').map(Number); return 1440 - h * 60 - m; };
  let gauges = () => {};
  if (work) {
    const part = el('details'), head = el('summary'), sum = el('span', 'tnow'), inner = el('div', 'tbody'), rail = $('rail'); part.id = 'telemetry'; head.append(el('span', 'tname', 'Usage today'), sum); part.append(head, inner); rail.append(part);
    let on = true; try { on = localStorage.getItem('torin-usage') !== '0'; part.open = localStorage.getItem('torin-usage-open') !== '0'; } catch { part.open = true; }
    const keep = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch {} };
    const gauge = (label, value, small, part100) => {
      const g = el('div', 'gauge'), top = el('div', 'gtop'), v = el('b', '', value); if (small) v.append(el('small', '', small)); top.append(el('span', '', label), v); g.append(top);
      // a meter only where the end of the scale is really known
      if (part100 != null) { const m = el('div', 'gmeter'), f = el('i'); m.setAttribute('role', 'meter'); m.setAttribute('aria-label', label); m.setAttribute('aria-valuemin', 0); m.setAttribute('aria-valuemax', 100); m.setAttribute('aria-valuenow', part100); f.style.setProperty('--part', Math.min(100, Math.max(0, part100)) + '%'); m.classList.toggle('hot', part100 >= 90); m.append(f); g.append(m); }
      inner.append(g);
    };
    gauges = () => {
      if (!data) return; inner.textContent = ''; sum.textContent = num(data.requests);
      gauge('Requests', num(data.requests), data.limit ? ' / ' + num(data.limit) : '', data.limit ? (data.spent ? 100 : Math.round((data.requests / data.limit) * 100)) : null);
      gauge('Tokens', num(data.tokens)); gauge('Tokens per answer', data.requests ? num(Math.round(data.tokens / data.requests)) : '0'); gauge('Daily limit', data.limit || data.spent ? left() : '');
      if (!data.limit && !data.spent) { const b = el('button', 'gset', 'Set yours'); b.type = 'button'; b.title = 'Your service does not say how much you may use. Type it once in Settings and TorinAI counts down'; b.onclick = () => toSettings($('mylimit')); inner.lastElementChild.querySelector('b').replaceWith(b); }
      const m = untilReset(); gauge('Starts again in', (m >= 60 ? Math.floor(m / 60) + ' h ' : '') + (m % 60) + ' min', '', Math.round(((1440 - m) / 1440) * 100));
    };
    const toSettings = (at) => { setView('settings'); for (let d = at.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; at.scrollIntoView({ block: 'center' }); if (at.focus) at.focus({ preventScroll: true }); };
    const show = () => { part.hidden = !on; $('usagebtn').setAttribute('aria-pressed', String(on && window.innerWidth >= 860)); window.audioPanel?.refresh(); };
    part.ontoggle = () => keep('torin-usage-open', part.open);
    $('usagebtn').onclick = () => { if (window.innerWidth < 860) { toSettings(box); return; } on = !on; if (on) part.open = true; keep('torin-usage', on); show(); };
    window.telemetry = { isOn: () => on }; window.addEventListener('resize', show); show();
  }
  const draw = () => { if (data) { lines(); gauges(); } }, load = () => window.api.getUsage().then((u) => { data = u; draw(); }).catch(() => {});
  window.api.on('usage', (u) => { data = u; draw(); });
  $('mylimit').addEventListener('change', () => setTimeout(load, 300));
  load(); setInterval(() => { if (!document.hidden) load(); }, 60000); // so it starts again at midnight by itself
})();
