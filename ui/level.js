// The button beside the message box that chooses how fast or how thorough the answers are (src/levels.js), and the line under each answer.
(() => {
  const $ = (id) => document.getElementById(id), b = $('level'), card = $('card');
  const ALL = [['fast', 'Fast', 'Short, direct answers'], ['balanced', 'Balanced', 'Works in steps when needed'], ['deep', 'Deep', 'Checks its answer'], ['max', 'Max', 'Several attempts, the most reliable']], nameOf = (id) => (ALL.find((x) => x[0] === id) || ALL[1])[1];
  const OWN = { deep: 'Thinks longer', max: 'Thinks longest and checks itself' }, TOKENS = { fast: 280, balanced: 680, deep: 1200, max: 1550 }, ASKS = { fast: '1 request', balanced: '1 request', deep: '2 requests', max: '2 to 4 requests' };
  let st = { now: 'balanced', own: false, local: false }, rate = 0; try { rate = Number(localStorage.getItem('torin-rate')) || 0; } catch {}
  const menu = document.createElement('div'); menu.id = 'levelmenu'; menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'Speed or reasoning'); menu.hidden = true; card.append(menu);
  // on this PC: how long a short question takes at the speed this PC really wrote with; online: how many requests a message uses
  const cost = (id) => { if (!st.local) return st.own ? '1 request' : ASKS[id]; if (!rate) return ''; const s = TOKENS[id] / rate; return 'about ' + (s < 90 ? Math.max(1, Math.round(s)) + ' s' : Math.round(s / 60) + ' min'); };
  const paint = () => { b.querySelector('.lt').textContent = nameOf(st.now); b.setAttribute('aria-label', 'Speed or reasoning: ' + nameOf(st.now)); b.title = 'Fast answers or more reasoning'; };
  const close = (back) => { if (menu.hidden) return; menu.hidden = true; b.setAttribute('aria-expanded', 'false'); if (window.refit) window.refit(); if (back) b.focus(); };
  const pick = async (id) => { close(true); if (id === st.now) return; st.now = id; paint(); await window.api.setSettings({ level: id }); };
  const open = () => {
    menu.textContent = ''; const h = document.createElement('p'); h.textContent = 'More reasoning takes longer' + (st.local ? '.' : st.own ? ' and uses your allowance faster.' : ' and uses more requests.'); menu.append(h);
    for (const [id, name, what] of ALL) { const o = document.createElement('button'), l = document.createElement('span'), t = document.createElement('b'), d = document.createElement('small'), c = document.createElement('i'); o.type = 'button'; o.dataset.level = id; o.setAttribute('role', 'menuitemradio'); o.setAttribute('aria-checked', String(id === st.now)); t.textContent = name; d.textContent = (st.own && OWN[id]) || what; c.textContent = cost(id); l.append(t, d); o.append(l, c); o.onclick = () => pick(id); menu.append(o); }
    if (st.local && rate) { const f = document.createElement('p'); f.textContent = 'Times are for a short question on this PC.'; menu.append(f); }
    menu.hidden = false; b.setAttribute('aria-expanded', 'true'); const r = b.getBoundingClientRect(), up = document.body.classList.contains('work'); menu.style.right = Math.max(8, window.innerWidth - r.right) + 'px'; menu.style.bottom = up ? window.innerHeight - r.top + 8 + 'px' : ''; menu.style.top = up ? '' : r.bottom + 6 + 'px';
    if (!up && window.refit) window.refit(Math.ceil(r.bottom + 6 + menu.offsetHeight + 10)); (menu.querySelector('[aria-checked="true"]') || menu.querySelector('button')).focus();
  };
  b.onclick = () => (menu.hidden ? open() : close(true));
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#levelmenu, #level')) close(); });
  document.addEventListener('keydown', (e) => {
    if (menu.hidden) return; if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); return close(true); } if (e.key === 'Tab') return close();
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!step) return; e.preventDefault(); const l = [...menu.querySelectorAll('button')]; l[(l.indexOf(document.activeElement) + step + l.length) % l.length].focus();
  }, true);
  const take = (s) => { if (s && s.level) { st = s.level; paint(); } };
  window.api.on('key', take); window.api.getSettings().then(take);
  window.api.on('speed', (x) => { if (x && !x.live && Number.isFinite(x.rate) && x.tokens > 40) { rate = x.rate; try { localStorage.setItem('torin-rate', rate.toFixed(1)); } catch {} } });
  window.levelLine = (el, x) => { if (!x || !x.id) return; const n = document.createElement('small'); n.className = 'levelnote'; n.textContent = [nameOf(x.id), x.how, x.secs + ' s'].filter(Boolean).join(' · '); el.append(n); };
  paint();
})();
