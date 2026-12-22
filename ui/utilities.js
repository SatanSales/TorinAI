// The utility system: the dashboard of cards, one small page per utility, and the permission question.
// A utility is described once with window.utility({...}). Its code runs only while its card or page is on the screen: preview() and open()
// may return a function that ends whatever they started. Each gets a "me" object that can reach only that utility's own data and settings.
(() => {
  const defs = new Map(), listeners = []; let state = {}, loaded = false;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const icon = (d) => { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.appendChild(p); return s; };
  const button = (text, run, cls) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = () => run(b); return b; };
  const PERMS = {
    media: ['See what is playing', 'Reads the song, artist and cover from Windows, can pause and skip, and measures the sound of this PC to move the bars. Nothing is recorded or sent.'],
    screen: ['Take a picture of your screen', 'Only when you press the screenshot button. You see the picture first, and it is sent only if you press Send.'],
    microphone: ['Use your microphone', 'Only while you are recording. The recording goes to the AI service your key is from, to be written down, and is not kept by TorinAI.'],
  };
  Object.assign(PERMS, {
    files: ['Open files you choose', 'Only files you pick in a Windows file window. New files are saved as copies. The one tool that changes an original is renaming, and that can be undone. Nothing is sent anywhere.'],
    windows: ['See and move your open windows', 'Reads their program names, titles and places when you save or use a layout, and moves them. Titles are saved encrypted on this PC so the right window can be found again. Nothing is sent anywhere.'],
    clipboard: ['Keep what you copy', 'While TorinAI is open, also in the tray, it looks once a second for something new you copied, in any program. The history is forgotten when TorinAI closes. Only what you pin or put in a collection is saved, encrypted. Nothing is sent unless you put it in a message and press Send.'],
  });
  const get = (id) => state[id] || { on: false, pinned: false, settings: {}, allow: {}, needs: [], data: null };
  const can = (id, p) => get(id).on && get(id).allow[p] === true;
  async function set(id, patch) {
    if (state[id]) { if ('data' in patch) { state[id].data = patch.data; state[id].at = Date.now(); } }
    const r = await window.api.setUtility(id, patch); if (r) { state[id] = { ...state[id], ...r }; if (patch.reset) state[id].data = null; changed(id); } return r;
  }
  // asks once, in plain words; the answer is kept by the main process, which checks it every time
  let asking = null;
  function allow(id, p) {
    if (can(id, p)) return Promise.resolve(true); if (asking) return Promise.resolve(false);
    return new Promise((res) => {
      const back = el('div', 'askback'), box = el('div', 'askbox'), was = document.activeElement; asking = back; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Permission');
      const done = async (yes) => { document.removeEventListener('keydown', keys, true); back.remove(); asking = null; if (yes) await set(id, { allow: { [p]: true } }); if (was && was.focus) was.focus(); res(yes && can(id, p)); };
      const keys = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); } };
      const no = button('Not now', () => done(false)), yes = button('Allow', () => done(true), 'on'), row = el('div', 'rowb'); row.append(no, yes);
      box.append(el('small', '', defs.get(id).name + ' asks to'), el('b', '', PERMS[p][0]), el('p', '', PERMS[p][1]), el('p', 'dim', 'You can take this back any time under Utilities.'), row); back.appendChild(box); card.appendChild(back); document.addEventListener('keydown', keys, true); no.focus();
    });
  }
  window.utility = (d) => defs.set(d.id, d);
  window.utils = { el, icon, button, can, allow, set, isOn: (id) => get(id).on, setting: (id, k) => get(id).settings[k], ready: () => loaded, onChange: (fn) => listeners.push(fn), open: (id) => openOne(id) };
  const changed = (id) => { for (const f of [...listeners]) f(id); };
  window.api.on('utility', (r) => { if (!r || !state[r.id]) return; state[r.id] = { ...state[r.id], ...r }; changed(r.id); });
  window.api.on('alarm', (a) => { toast(a.text); if (a.sound !== false) beep(); if (state[a.id]) state[a.id].alarm = null; changed(a.id); });
  function toast(text) { const t = el('div', 'toast', text); t.setAttribute('role', 'alert'); t.appendChild(button('OK', () => t.remove())); card.appendChild(t); setTimeout(() => t.remove(), 60000); }
  function beep() { try { const c = new AudioContext(), t = c.currentTime; for (let i = 0; i < 3; i++) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(.18, t + i * .35); g.gain.exponentialRampToValueAtTime(.001, t + i * .35 + .28); o.connect(g).connect(c.destination); o.start(t + i * .35); o.stop(t + i * .35 + .3); } setTimeout(() => c.close(), 1500); } catch {} }
  // a utility that is switched off takes its button with it
  listeners.push(() => { if (loaded) { $('shot').style.display = get('shot').on ? '' : 'none'; $('mic').style.display = get('voice').on ? '' : 'none'; } });
  window.addEventListener('load', () => window.api.getUtilities().then((s) => { state = s; loaded = true; changed(); if (body.dataset.view === 'utils') draw(); }).catch(() => {}));
  if (!work) return;

  // ---------- the page ----------
  const page = el('div'); page.id = 'utils'; $('view').appendChild(page);
  let tab = 'dash', one = null, ends = [];
  const stopAll = () => { for (const f of ends) try { f(); } catch {} ends = []; };
  const me = (id) => { const d = defs.get(id); return {
    get data() { return get(id).data; }, save: (v) => set(id, { data: v }),
    get settings() { return { ...Object.fromEntries((d.settings || []).map((s) => [s.key, s.value])), ...get(id).settings }; },
    get alarm() { return get(id).alarm; }, setAlarm: (a) => { state[id].alarm = a; return set(id, { alarm: a }); },
    can: (p) => can(id, p), allow: (p) => allow(id, p),
    // work done by this utility's part in the main process; asks for its permission first
    async run(op, args) { const p = get(id).needs[0]; if (!(await allow(id, p))) return { error: 'Not allowed. Press the button again to change that.' }; return window.api.runUtility(id, op, args).catch(() => ({ error: 'That did not work.' })); },
    listen(fn) { const f = (x) => { if (x === id) fn(); }; listeners.push(f); return () => { const i = listeners.indexOf(f); if (i >= 0) listeners.splice(i, 1); }; },
    // into the message box, where the person decides about sending
    toChat(text, png) { setView('chat'); if (png) { if (attached.length + reading >= 4) return addMsg('You can send up to 4 pictures at a time.', 'err'); attached.push({ url: 'data:image/png;base64,' + png, data: png }); renderThumbs(); } if (text) { const all = (cmd.value.trim() ? cmd.value.trimEnd() + '\n\n' : '') + text; cmd.value = all.slice(0, 8000); if (all.length > 8000) addMsg('Only the first 8,000 letters fit in one message.', 'err'); cmd.dispatchEvent(new Event('input')); } cmd.focus(); }, el, icon, button,
  }; };
  const ago = (t) => { if (!t) return 'Not used yet'; const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'Just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.floor(m / 60) + ' h ago' : new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
  const PLACE = { panel: 'Side panel', button: 'In the message box' };
  const letters = (e, t, o) => { if (body.classList.contains('desk')) window.pixels(e, t, o); else e.textContent = t; };
  function draw() {
    stopAll(); page.textContent = ''; if (!loaded || body.dataset.view !== 'utils') return;
    if (one) return drawOne(one);
    const tabs = el('div', 'utabs'); tabs.setAttribute('role', 'tablist');
    for (const [k, t, d] of [['dash', 'Dashboard', 'M4 4h16v16H4zM8 9h8M8 13h8M8 17h5'], ['all', 'All utilities', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13v7M13 16.5h7']]) { const b = button('', () => { tab = k; draw(); }); b.append(icon(d), el('span', '', t)); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(tab === k)); b.dataset.tab = k; tabs.appendChild(b); }
    const head = el('div', 'uhead'), h = el('h2'), crumb = el('span', 'ucrumb', 'TORINAI / UTILITIES'), local = el('span', 'ulocal', 'LOCAL'); local.title = 'Utilities run on this PC. Only voice typing sends anything, and only to your own AI service.';
    head.append(h, crumb, local); if (tab === 'dash') head.appendChild(button('+ Add utility', () => { tab = 'all'; draw(); }, 'uadd'));
    const grid = el('div', 'ugrid'); page.append(tabs, head, grid); letters(h, tab === 'dash' ? 'Dashboard' : 'All utilities', { size: 13, scale: 2 });
    const list = [...defs.values()].filter((d) => tab === 'all' || (get(d.id).pinned && get(d.id).on));
    if (!list.length) grid.appendChild(el('p', 'uempty', 'Nothing here yet. Press "+ Add utility" and choose what you want on your dashboard.'));
    for (const d of list) grid.appendChild(cardFor(d));
  }
  function cardFor(d) {
    const s = get(d.id), c = el('article', 'ucard' + (s.on ? '' : ' off')); c.dataset.id = d.id;
    const top = button('', () => openOne(d.id), 'utop'), ic = el('span', 'uicon'), names = el('span', 'unames'), t = el('span', 'utitle'), pre = el('div', 'upre'), foot = el('div', 'ufoot'); ic.appendChild(icon(d.icon)); names.append(t, el('span', 'usub', d.about)); top.append(ic, names); top.setAttribute('aria-label', 'Open ' + d.name);
    pre.onclick = () => openOne(d.id);
    foot.append(el('span', '', !s.on ? 'Switched off' : d.place ? PLACE[d.place] : ago(s.at)));
    foot.append(tab === 'all' ? button(s.pinned ? 'On dashboard ✓' : 'Add to dashboard', async () => { await set(d.id, { pinned: !get(d.id).pinned, on: true }); draw(); }, 'upin') : button('Settings', () => openOne(d.id, true), 'uset'));
    c.append(top, pre, foot);
    requestAnimationFrame(() => { if (!c.isConnected) return; letters(t, d.name, { size: 11, scale: 2 }); if (s.on) { const end = d.preview(pre, me(d.id)); if (typeof end === 'function') ends.push(end); } });
    return c;
  }
  function openOne(id, settings) { one = id; if (body.dataset.view !== 'utils') setView('utils'); else draw(); if (settings) { const g = page.querySelector('.ugear'); if (g && g.getAttribute('aria-expanded') === 'false') g.click(); } }
  function drawOne(id) {
    const d = defs.get(id), s = get(id), head = el('div', 'uhead uonehead'), h = el('h2'), gear = button('Settings', () => { const o = side.hidden; side.hidden = !o; gear.setAttribute('aria-expanded', String(o)); }, 'ugear'); gear.setAttribute('aria-expanded', String(!!d.place));
    head.append(button('‹ Back', () => { one = null; draw(); }, 'uback'), h, el('span', 'ucrumb', d.about), gear);
    const row = el('div', 'uone'), main = el('div', 'umain'), side = el('aside', 'uside'); side.hidden = !d.place; row.append(main, side); page.append(head, row); letters(h, d.name, { size: 13, scale: 2 });
    const run = () => { if (!get(id).on) { main.textContent = ''; main.appendChild(el('p', 'uempty', 'This utility is switched off. Switch it on in its settings.')); return; } main.textContent = ''; const end = d.open(main, me(id)); if (typeof end === 'function') ends.push(end); };
    const again = () => { stopAll(); run(); };
    // settings: made from the utility's own list
    const tick = (label, on, set2) => { const l = el('label', 'tick'), i = el('input'); i.type = 'checkbox'; i.checked = on; i.onchange = () => set2(i.checked); l.append(i, document.createTextNode(' ' + label)); return l; };
    side.append(el('h3', '', 'Settings'), tick('Switched on', s.on, async (v) => { await set(id, { on: v }); again(); }), tick('Show on the dashboard', s.pinned, (v) => set(id, { pinned: v })));
    for (const o of d.settings || []) {
      const v = me(id).settings[o.key], put = async (x) => { await set(id, { settings: { [o.key]: x } }); again(); };
      if (o.type === 'toggle') side.appendChild(tick(o.label, v === true, put));
      else { const l = el('label', 'ufield', o.label + ' '), i = el('select'); for (const [val, text] of o.options) { const op = el('option', '', text); op.value = val; i.appendChild(op); } i.value = v; i.onchange = () => put(i.value); i.dataset.key = o.key; l.appendChild(i); side.appendChild(l); }
    }
    side.appendChild(el('h3', '', 'Permissions'));
    if (!s.needs.length) side.appendChild(el('p', 'dim', 'None. It works only with what you put into it.'));
    for (const p of s.needs) { const r = el('div', 'uperm'), b = button('', async () => { if (can(id, p)) await set(id, { allow: { [p]: false } }); else await allow(id, p); paint(); again(); }); const paint = () => { const y = get(id).allow[p] === true; b.textContent = y ? 'Take back' : 'Allow'; r.dataset.ok = y; }; r.append(el('b', '', PERMS[p][0]), el('p', 'dim', PERMS[p][1]), b); paint(); side.appendChild(r); }
    let sure = false; const wipe = button('Delete what it saved', async (b) => { if (!sure) { sure = true; b.textContent = 'Click again to delete for good'; setTimeout(() => { sure = false; b.textContent = 'Delete what it saved'; }, 5000); return; } await set(id, { reset: true }); draw(); }, 'danger'); wipe.title = 'Deletes its content, settings and permissions'; side.appendChild(wipe);
    run();
  }
  window.drawUtilities = (home) => { if (home) one = null; draw(); };
  let sized = 0; window.addEventListener('resize', () => { clearTimeout(sized); sized = setTimeout(() => { if (!one) draw(); }, 200); }); window.api.on('theme', () => setTimeout(draw, 60));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && one && !asking && body.dataset.view === 'utils') { e.preventDefault(); e.stopImmediatePropagation(); one = null; draw(); } }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (!one) stopAll(); } else if (!one) draw(); });
})();
