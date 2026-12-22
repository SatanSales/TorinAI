// The "Usage today" panel in the full window. It shows what TorinAI itself counted; it never names the service.
(() => {
  if (!work) return;
  const rail = $('rail');
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const panel = make('div'); panel.id = 'usagep';
  const head = make('h4', null, 'USAGE TODAY'), x = make('button', null, '×'); x.type = 'button'; x.id = 'usagex'; x.title = 'Hide the usage panel'; x.setAttribute('aria-label', x.title); head.appendChild(x);
  const inner = make('div', 'ub'); panel.append(head, inner);
  const msgs = make('p', 'umsgs'); const quit = make('button', 'uquit', 'Quit TorinAI'); quit.type = 'button'; quit.id = 'railquit'; quit.onclick = () => window.api.quit();
  rail.append(panel, msgs, quit);

  let data = null, closed = false;
  try { closed = localStorage.getItem('torin-usage') === '0'; } catch {}
  const row = (label, value, left) => {
    const m = make('div', 'meter'), r = make('div', 'mrow'); r.append(make('span', null, label), make('span', null, value)); m.appendChild(r);
    if (left != null) { const bar = make('div', 'mbar'), i = make('i'); i.style.width = left + '%'; i.style.background = left > 40 ? '#5fd38a' : left > 10 ? '#e8b339' : '#ff5a4a'; bar.appendChild(i); m.appendChild(bar); }
    return m;
  };
  function draw() {
    const count = log.querySelectorAll('.msg.user').length;
    msgs.textContent = ''; msgs.append(make('span', null, 'Messages'), make('b', null, String(count)));
    inner.textContent = '';
    if (!data) return;
    const big = make('div', 'big'); big.append(make('b', null, data.requests.toLocaleString()), make('span', null, data.requests === 1 ? 'request sent' : 'requests sent'));
    inner.append(big, row('TorinAI', data.requests + ' today'), row('Tokens', data.tokens.toLocaleString() + ' today'));
    if (data.spent) inner.append(row('Daily limit', 'used up', 0));
    else if (data.limit) inner.append(row('Daily limit ' + data.limit.toLocaleString() + (data.from === 'typed' ? ' (yours)' : ''), data.left + '% left', data.left));
    else inner.append(row('Daily limit', 'not known'));
    inner.append(make('div', 'unote', 'Counts only this app on this PC. Resets at midnight Pacific time.'));
  }
  function show() {
    const open = !closed && window.innerWidth >= 860;
    rail.classList.toggle('empty', !open); body.classList.toggle('nousage', !open);
  }
  const set = (v) => { closed = v; try { localStorage.setItem('torin-usage', v ? '0' : '1'); } catch {} show(); };
  x.onclick = () => set(true);
  $('usagebtn').onclick = () => set(!closed);
  window.addEventListener('resize', show);
  new MutationObserver(draw).observe(log, { childList: true });
  window.api.on('usage', (u) => { data = u; draw(); });
  window.api.getUsage().then((u) => { data = u; draw(); }).catch(() => {});
  setInterval(() => { if (!document.hidden) window.api.getUsage().then((u) => { data = u; draw(); }).catch(() => {}); }, 60000); // so it starts again at midnight by itself
  show(); draw();
})();
