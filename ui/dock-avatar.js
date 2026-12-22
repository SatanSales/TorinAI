// The samurai pill on the command bar: a button with a layered samurai, the live state, four small sound bars and a drawer with quick actions.
// The samurai is an SVG in bar.html with four layers (aura, shoulders, helm, crest). This file moves the layers with the mouse, paints the light on one small
// 2D canvas over them, and says what TorinAI is doing. The drawer only presses buttons the app already has. The 3D scene is elsewhere.
const sam = $('sam'), pill = $('sampill'), drop = $('samtray'), word = $('samword'), light = $('samlight'), mic = $('mic'), call = $('call');
const layers = Object.fromEntries([...sam.querySelectorAll('[data-layer]')].map((g) => [g.dataset.layer, g])), bars = [...sam.querySelectorAll('.sam-eq i')];
const still = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- what TorinAI is doing ----------
const WORDS = { idle: 'Idle', ready: 'Ready', typing: 'Ready', sending: 'Sending', thinking: 'Thinking', answering: 'Answering', listening: 'Listening', writing: 'Writing', speaking: 'Reading', key: 'Add key' };
const ACTIVE = ['sending', 'thinking', 'answering', 'listening', 'writing', 'speaking'];
let forced = '', state = '', typed = -1e9, sent = -1e9, active = performance.now(), streaming = false, reading = false, beat = 0;
function find(now) {
  if (forced) return forced;
  if (mic.dataset.s === 'on') return 'listening'; if (mic.dataset.s === 'wait') return 'writing';
  if (busy) return now - sent < 700 ? 'sending' : streaming ? 'answering' : 'thinking';
  if (reading) return 'speaking'; if (statusEl.dataset.s === 'approval' || (ready && !hasKey)) return 'key';
  if (now - typed < 1600) return 'typing'; return now - active > 30000 ? 'idle' : 'ready';
}
let wasBusy = false;
function update() {
  const now = performance.now(); if (busy !== wasBusy) { wasBusy = busy; active = now; if (busy) { sent = now; streaming = false; setTimeout(update, 720); } }
  const s = find(now); if (s !== state) { state = s; sam.dataset.state = s; word.textContent = WORDS[s]; pill.setAttribute('aria-label', 'TorinAI: ' + WORDS[s] + '. Quick actions'); }
  wake();
}
const setState = (s) => { if (s !== 'auto' && !(s in WORDS)) return false; forced = s === 'auto' ? '' : s; update(); return true; };

// ---------- the drawer ----------
let open = false, pinned = false, hover = false, timer = 0;
function show(on, pin = false) { clearTimeout(timer); open = on; pinned = on && pin; sam.classList.toggle('open', on); drop.inert = !on; pill.setAttribute('aria-expanded', String(on)); }
const shut = (back) => { const inside = drop.contains(document.activeElement); show(false); if (back && inside) pill.focus(); };
const later = (fn, ms) => { clearTimeout(timer); timer = setTimeout(fn, ms); };
function drawMic() {
  const s = mic.dataset.s, b = $('sammic'), t = { on: 'Stop', wait: 'Writing…' }[s] || 'Voice'; b.setAttribute('aria-pressed', String(s === 'on')); b.disabled = s === 'wait'; b.lastElementChild.textContent = t;
  b.hidden = mic.style.display === 'none'; $('samcall').hidden = call.style.display === 'none';
}
const drawLook = () => { for (const b of drop.querySelectorAll('[data-theme]')) b.setAttribute('aria-pressed', String(b.dataset.theme === body.dataset.look)); };
const act = (id, run) => { $(id).onclick = () => { shut(); run(); }; };
act('sammic', () => mic.click()); act('samcall', () => call.click());
act('samnew', () => { if (work) $('newconv').click(); else { window.api.newChat(); cmd.focus(); } });
for (const b of drop.querySelectorAll('[data-theme]')) b.onclick = () => { $('theme').value = b.dataset.theme; $('theme').dispatchEvent(new Event('change')); };
for (const [label, start, pic] of EXAMPLES) { const b = document.createElement('button'); b.type = 'button'; b.append(picture(pic), label); b.onclick = () => { shut(); startWith(start); }; $('samlist').appendChild(b); }

// ---------- light: one set of colours for each theme, faded over 400 ms ----------
const LIGHT = {
  autumn: { glow: [255, 122, 44], rim: [255, 170, 108], bit: [255, 140, 52] },
  winter: { glow: [96, 232, 255], rim: [206, 234, 255], bit: [226, 246, 255] },
  gilded: { glow: [255, 214, 130], rim: [255, 206, 118], bit: [255, 212, 122] },
};
const theme = () => (LIGHT[document.documentElement.dataset.theme] ? document.documentElement.dataset.theme : 'autumn');
const copy = (l) => ({ glow: [...l.glow], rim: [...l.rim], bit: [...l.bit] });
let kind = theme(), from = copy(LIGHT[kind]), col = copy(LIGHT[kind]), since = -1e9;
function fade(now) { const k = Math.min(1, (now - since) / 400); for (const n of ['glow', 'rim', 'bit']) for (let i = 0; i < 3; i++) col[n][i] = from[n][i] + (LIGHT[kind][n][i] - from[n][i]) * k; return k < 1; }
const ink = (c, a) => 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')';

const cx = light.getContext('2d'), rim = document.createElement('canvas'); rim.width = rim.height = 80; const rx = rim.getContext('2d');
// the outline of each layer, taken from the drawing itself, so particles can pass behind him and light can lie on his edges
const outline = {}, mirror = new DOMMatrix([-1, 0, 0, 1, 80, 0]);
for (const n of ['shoulders', 'helm', 'crest']) { const all = outline[n] = new Path2D(); for (const p of layers[n].querySelectorAll('path[fill^="url"], path.ink')) { const one = new Path2D(p.getAttribute('d')); all.addPath(one); all.addPath(one, mirror); } }
const DEPTH = { aura: [-3, -2, .3], shoulders: [1.4, .8, .7], helm: [3, 2, 1.5], crest: [5.2, 3.4, 1.9] }, at = { aura: [0, 0], shoulders: [0, 0], helm: [0, 0], crest: [0, 0] };
const bits = Array.from({ length: 11 }, () => ({ x: Math.random() * 80, y: Math.random() * 80, v: .5 + Math.random(), p: Math.random() * 6.3, s: .7 + Math.random() }));
const fill = (g, n, dx = 0, dy = 0) => { g.setTransform(.875, 0, 0, .875, 5 + (at[n][0] + dx) * .875, 7 + (at[n][1] + dy) * .875); g.fill(outline[n]); };

function glowAt(x, y, r, a) { const g = cx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, ink(col.glow, a)); g.addColorStop(.35, ink(col.glow, a * .4)); g.addColorStop(1, ink(col.glow, 0)); cx.fillStyle = g; cx.fillRect(x - r, y - r, r * 2, r * 2); }
function paint(t, dt, power) {
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalCompositeOperation = 'source-over'; cx.clearRect(0, 0, 80, 80);
  // embers rise, frost sparkles and sinks, gold dust hangs and turns
  const pace = 1 + power * 1.6;
  for (const b of bits) {
    const wave = Math.sin(t * 1.3 * b.v + b.p);
    b.y += (kind === 'autumn' ? -9 : kind === 'winter' ? 3.4 : -2.4) * b.v * dt * pace; b.x += wave * (kind === 'autumn' ? 5 : 3) * dt;
    if (b.y < -3) { b.y = 82; b.x = Math.random() * 80; } else if (b.y > 83) { b.y = -2; b.x = Math.random() * 80; }
    if (kind === 'winter') { const a = Math.max(0, Math.sin(t * 2.1 * b.v + b.p)) ** 3, r = 1.2 + 2.6 * b.s * a; cx.strokeStyle = ink(col.bit, a); cx.lineWidth = .9; cx.beginPath(); cx.moveTo(b.x - r, b.y); cx.lineTo(b.x + r, b.y); cx.moveTo(b.x, b.y - r); cx.lineTo(b.x, b.y + r); cx.stroke(); }
    else if (kind === 'gilded') { const turn = Math.abs(Math.sin(t * 2.4 * b.v + b.p)); cx.fillStyle = ink(col.bit, .35 + .65 * turn); cx.fillRect(b.x - b.s * turn - .3, b.y - b.s, b.s * 2 * turn + .6, b.s * 2); }
    else { cx.fillStyle = ink(col.bit, .45 + .5 * Math.abs(Math.sin(t * 7 * b.v + b.p))); cx.beginPath(); cx.arc(b.x, b.y, b.s, 0, 6.3); cx.fill(); }
  }
  cx.globalCompositeOperation = 'destination-out'; cx.fillStyle = '#000'; for (const n in outline) fill(cx, n);
  // a thin edge of light on the side that faces the mouse
  const len = Math.hypot(look.x, look.y - .55) || 1, lx = (look.x / len) * 1.9, ly = ((look.y - .55) / len) * 1.9;
  rx.setTransform(1, 0, 0, 1, 0, 0); rx.globalCompositeOperation = 'source-over'; rx.clearRect(0, 0, 80, 80); rx.fillStyle = ink(col.rim, .85); for (const n of ['shoulders', 'helm']) fill(rx, n);
  rx.globalCompositeOperation = 'destination-out'; rx.fillStyle = '#000'; for (const n of ['shoulders', 'helm']) fill(rx, n, -lx, -ly); fill(rx, 'crest');
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalCompositeOperation = 'lighter'; cx.drawImage(rim, 0, 0);
  // a slow shine across the helm: ice and lacquer only
  if (kind !== 'autumn') { const x = ((t * 26) % 210) - 40; if (x < 120) { cx.save(); cx.setTransform(.875, 0, 0, .875, 5 + at.helm[0] * .875, 7 + at.helm[1] * .875); cx.clip(outline.helm); const g = cx.createLinearGradient(x - 9, 0, x + 9, 9); g.addColorStop(0, ink(col.rim, 0)); g.addColorStop(.5, ink(col.rim, .4)); g.addColorStop(1, ink(col.rim, 0)); cx.fillStyle = g; cx.fillRect(0, 0, 80, 80); cx.restore(); } }
  // the light of the eyes
  const ex = 5 + at.crest[0] * .875, ey = 7 + (50.5 + at.crest[1]) * .875, a = .3 + power * .55, r = 9 + power * 6; glowAt(ex + 32 * .875, ey, r, a); glowAt(ex + 48 * .875, ey, r, a);
}

// ---------- movement: one loop, only while there is something to see ----------
const look = { x: 0, y: 0 }, goal = { x: 0, y: 0 }; let raf = 0, last = 0, drawn = 0, power = .2, level = [0, 0, 0, 0], lit = 0;
const shown = () => sam.offsetParent !== null || sam.getClientRects().length > 0;
const wanted = () => !document.hidden && !still.matches && shown() && (document.hasFocus() || hover || open || ACTIVE.includes(state));
function wake() { if (!raf && wanted()) { last = performance.now(); raf = requestAnimationFrame(frame); } else if (!raf) rest(); }
function rest() { if (!shown()) return; fade(performance.now() + 400); power = .25; place(0, 0); paint(0, 0, power); const h = ACTIVE.includes(state) ? [.45, .8, .6, .35] : [.18, .18, .18, .18]; bars.forEach((b, i) => { b.style.transform = 'scaleY(' + h[i] + ')'; }); }
function place(t, ease) {
  look.x += (goal.x - look.x) * ease; look.y += (goal.y - look.y) * ease; const breath = Math.sin((t / 3.5) * Math.PI * 2);
  for (const n in layers) { const d = DEPTH[n], p = at[n]; p[0] = look.x * d[0]; p[1] = look.y * d[1] + breath * d[2] * .6; layers[n].style.transform = 'translate3d(' + p[0].toFixed(2) + 'px,' + p[1].toFixed(2) + 'px,0)'; }
}
const HEIGHT = {
  idle: () => .16, ready: (t, i) => .24 + .1 * Math.sin(t * 1.8 + i * .9), key: (t, i) => .24 + .1 * Math.sin(t * 1.8 + i * .9), typing: (t, i) => .32 + .16 * Math.sin(t * 5 + i * 1.7),
  sending: (t, i) => .95 - i * .12, thinking: (t, i) => .5 + .36 * Math.sin(t * 4.2 - i * .95), writing: (t, i) => .5 + .36 * Math.sin(t * 4.2 - i * .95),
  answering: (t, i) => .3 + beat * (.45 + .25 * Math.sin(t * 11 + i * 2.1)) + .12 * Math.sin(t * 5 + i), speaking: (t, i) => .22 + beat * (.55 + .25 * Math.sin(t * 13 + i * 1.9)),
  listening: (t, i) => .18 + Math.min(1, lit * 1.5) * (.6 + .22 * Math.sin(t * 9 + i * 2.3)),
};
function frame(now) {
  raf = 0; if (!wanted()) { rest(); return; }
  const dt = Math.min(.1, (now - last) / 1000), t = now / 1000; last = now; beat *= Math.exp(-dt * 4);
  if (state === 'listening') lit = window.voiceLevel ? window.voiceLevel() : 0;
  const to = { sending: 1, thinking: .55 + .35 * Math.sin(t * 3.2), writing: .6, answering: .5 + beat * .5, speaking: .4 + beat * .5, listening: .4 + lit * .6, idle: .1 }[state] ?? (hover ? .55 : .28);
  power += (to - power) * (1 - Math.exp(-dt * 7)); place(t, 1 - Math.exp(-dt * 7));
  for (let i = 0; i < 4; i++) { const h = Math.max(.14, Math.min(1, HEIGHT[state](t, i))); level[i] += (h - level[i]) * (1 - Math.exp(-dt * 14)); bars[i].style.transform = 'scaleY(' + level[i].toFixed(3) + ')'; }
  fade(now); paint(t, dt, power); drawn++; raf = requestAnimationFrame(frame);
}

// ---------- in its place, and connected ----------
let on = true; try { on = localStorage.getItem('torin-avatar') !== '0'; } catch {}
const fits = () => { body.classList.toggle('hasavatar', on && body.classList.contains('desk')); if (!shown()) show(false); wake(); };
const box = $('avataron'); box.checked = on; box.addEventListener('change', () => { on = box.checked; try { localStorage.setItem('torin-avatar', on ? '1' : '0'); } catch {} fits(); });
const offs = []; const listen = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); offs.push(() => el.removeEventListener(ev, fn, opt)); };
const watch = (el, opt, fn) => { const m = new MutationObserver(fn); m.observe(el, opt); offs.push(() => m.disconnect()); };
let tick = 0;
function connect() {
  if (offs.length) return;
  listen(pill, 'click', (e) => { const keys = e.detail === 0; if (pinned) show(false); else { show(true, true); if (keys) drop.querySelector('button:not([hidden]):not(:disabled)').focus(); } });
  listen(sam, 'pointerenter', (e) => { hover = true; wake(); if (e.pointerType === 'mouse' && !open) later(() => show(true), 170); else clearTimeout(timer); });
  listen(sam, 'pointerleave', () => { hover = false; if (!open) clearTimeout(timer); else if (!pinned) later(() => shut(), 280); });
  listen(sam, 'focusout', (e) => { if (open && e.relatedTarget && !sam.contains(e.relatedTarget)) show(false); });
  listen(document, 'pointerdown', (e) => { if (open && !sam.contains(e.target)) show(false); }, true);
  listen(document, 'keydown', (e) => { if (e.key === 'Escape' && open) { e.preventDefault(); e.stopImmediatePropagation(); shut(true); } }, true);
  listen(document, 'pointermove', (e) => { const r = pill.getBoundingClientRect(); if (!r.width) return; goal.x = Math.max(-1, Math.min(1, (e.clientX - r.left - 25) / 260)); goal.y = Math.max(-1, Math.min(1, (e.clientY - r.top - 26) / 260)); }, { passive: true });
  listen(document, 'pointerleave', () => { goal.x = goal.y = 0; });
  listen(document, 'visibilitychange', wake); listen(window, 'focus', wake); listen(still, 'change', wake); listen(window, 'resize', fits);
  listen(cmd, 'input', () => { typed = active = performance.now(); update(); });
  listen(window, 'reading', (e) => { const d = e.detail.do; reading = d !== 'stop'; active = performance.now(); if (d === 'word') beat = Math.min(1, .55 + e.detail.long / 16); update(); });
  listen(window, 'looked', () => { from = copy(col); kind = theme(); since = performance.now(); drawLook(); fits(); });
  watch(mic, { attributes: true, attributeFilter: ['data-s', 'style'] }, () => { active = performance.now(); drawMic(); update(); }); watch(call, { attributes: true, attributeFilter: ['style'] }, drawMic);
  watch(body, { attributes: true, attributeFilter: ['class', 'data-view'] }, () => { if (!shown()) show(false); update(); }); watch(statusEl, { attributes: true }, update);
  tick = setInterval(update, 1000);
}
let live = true;
window.api.on('chat', (m) => { if (live && m && m.state === 'answer') { streaming = true; beat = 1; update(); } });
function dispose() { live = false; clearInterval(tick); clearTimeout(timer); for (const off of offs.splice(0)) off(); cancelAnimationFrame(raf); raf = 0; show(false); body.classList.remove('hasavatar'); }
(work ? $('dock') : card).appendChild(sam);
drawMic(); drawLook(); connect(); fits(); update();
window.setDockAvatarState = setState;
window.dockAvatar = { setState, connect() { live = true; connect(); fits(); update(); }, dispose, open: (yes) => show(!!yes, true), state: () => ({ state, word: word.textContent, theme: kind, running: !!raf, drawn, open, look: { ...look }, colours: copy(col), bars: [...level] }) };
