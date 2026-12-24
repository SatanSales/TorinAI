// What TorinAI itself counted today: the gauges in the right panel and the lines in Settings. No service or model is named here.
(() => {
  const box = $('usagebox'), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }; let data = null;
  const row = (label, value) => { const r = el('div', 'urow'); r.append(el('span', '', label), el('b', '', value)); box.appendChild(r); };
  const num = (n) => n.toLocaleString(), left = () => (data.spent ? 'Used up' : data.limit ? data.left + '% left' : 'Not known');
  function lines() {
    box.textContent = ''; if (data.local) { row('Requests sent today', num(data.here.requests)); row('Tokens used today', num(data.here.tokens)); return; } row('Requests sent', num(data.requests)); row('Tokens', num(data.tokens));
    row('Daily limit' + (data.limit ? ' (' + num(data.limit) + (data.from === 'typed' ? ', yours' : '') + ')' : ''), left().toLowerCase());
  }
  // ---------- the gauges (full window) ----------
  // the count starts again at midnight Pacific time, like the free allowances do
  const untilReset = () => { const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Los_Angeles', hour: '2-digit', minute: '2-digit' }).format(new Date()).split(':').map(Number); return 1440 - h * 60 - m; };
  // on the model on this PC there is nothing to use up: the panel shows how fast it writes, live
  let now = null, last = null; const trace = [];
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
    const name = head.firstChild;
    const speeds = () => {
      inner.textContent = ''; const x = now || last, rate = x ? Math.round(x.rate) : 0; sum.textContent = x ? rate + '/s' : '';
      const big = el('div', 'spd', x ? num(rate) : '—'); big.append(el('small', '', ' tokens per second')); inner.append(big);
      const graph = el('div', 'sgraph'), top = Math.max(1, ...trace); graph.setAttribute('role', 'img'); graph.setAttribute('aria-label', 'Speed over the last replies');
      for (let i = 0; i < 40; i++) { const b = el('i'); b.style.setProperty('--h', Math.round(((trace[trace.length - 40 + i] || 0) / top) * 100) + '%'); graph.append(b); }
      inner.append(graph, el('div', 'snote', now ? 'Writing now, ' + num(now.tokens) + ' tokens' : last ? 'Last reply, ' + num(last.tokens) + ' tokens' : 'Waiting for a reply'));
      for (const [label, n, why] of [['Tokens used today', data.here.tokens, 'What the model on this PC read and wrote since midnight. A token is about three quarters of a word.'], ['Requests sent today', data.here.requests, 'Sent to the model on this PC since midnight']]) { const r = el('div', 'gtop'); r.title = why; r.append(el('span', '', label), el('b', '', num(n))); inner.append(r); }
    };
    window.api.on('speed', (x) => { if (!x || !Number.isFinite(x.rate)) return; trace.push(x.rate); if (trace.length > 40) trace.shift(); now = x.live ? x : null; if (!x.live) last = x; if (data && data.local) speeds(); });
    gauges = () => {
      if (!data) return; name.textContent = data.local ? 'Speed' : 'Usage today'; const b = $('usagebtn'), t = data.local ? 'Speed' : 'API usage'; b.querySelector('.t').textContent = t; b.setAttribute('aria-label', t); b.title = data.local ? 'Show or hide how fast it writes' : 'Show or hide what you used today'; if (data.local) return speeds();
      inner.textContent = ''; sum.textContent = num(data.requests);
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
  window.api.on('key', () => load()); // another service was chosen
  $('mylimit').addEventListener('change', () => setTimeout(load, 300));
  load(); setInterval(() => { if (!document.hidden) load(); }, 60000); // so it starts again at midnight by itself
})();
