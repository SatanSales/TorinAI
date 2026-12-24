// The samurai pill on the command bar: a button with the samurai, the live state, four small sound bars and a drawer with quick actions.
// The samurai is one of five short clips (assets/samurai, cut out of the owner's own videos, one colouring for each theme): idle, waking, working, making, milestone.
// This file picks the clip that fits what TorinAI is really doing and paints a little light behind it on a 2D canvas. The drawer only presses buttons the app already has.
const sam = $('sam'), pill = $('sampill'), drop = $('samtray'), word = $('samword'), light = $('samlight'), mic = $('mic'), call = $('call');
const bars = [...sam.querySelectorAll('.sam-eq i')], clips = [...sam.querySelectorAll('video')];
const still = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- what TorinAI is doing ----------
const WORDS = { idle: 'Ready', ready: 'Ready', typing: 'Ready', sending: 'Sending', thinking: 'Thinking', answering: 'Answering', making: 'Making', listening: 'Listening', writing: 'Writing', speaking: 'Reading', waking: 'Ready', milestone: 'Done', key: 'Add key', call: 'On a call' };
const CLIP = { sending: 'working', thinking: 'working', answering: 'working', writing: 'working', making: 'making', waking: 'waking', milestone: 'milestone' }; // everything else is idle
const ACTIVE = ['sending', 'thinking', 'answering', 'making', 'listening', 'writing', 'speaking', 'waking', 'milestone', 'call'];
// a mockup is asked for in words, or the answer starts to write code
const MOCKUP = /\b(mock-?ups?|wireframes?|prototypes?|storyboards?)\b|\b(design|draw|sketch|build|create|make|generate|code)\b[^.?!\n]{0,60}\b(web ?page|page|website|site|app|screen|ui|interface|logo|layout|poster|banner|form|dashboard|diagram|button|icon|svg|html|css)\b/i;
const LONG = 20000, NAP = 300000; // an answer that took this long is a milestone; after this long without anyone he has to wake up
let forced = '', state = '', typed = -1e9, sent = -1e9, active = performance.now(), streaming = false, making = false, reading = false, beat = 0, moment = '';
function find(now) {
  if (forced) return forced; if (call.dataset.s === 'on') return 'call';
  if (mic.dataset.s === 'on') return 'listening'; if (mic.dataset.s === 'wait') return 'writing';
  if (busy) return now - sent < 700 ? 'sending' : making ? 'making' : streaming ? 'answering' : 'thinking';
  if (moment) return moment; if (reading) return 'speaking'; if (statusEl.dataset.s === 'approval' || (ready && !hasKey)) return 'key';
  if (now - typed < 1600) return 'typing'; return now - active > 30000 ? 'idle' : 'ready';
}
let wasBusy = false;
function update() {
  const now = performance.now(); if (busy !== wasBusy) { wasBusy = busy; active = now; if (busy) { sent = now; streaming = false; moment = ''; setTimeout(update, 720); } }
  const s = find(now); if (s !== state) { state = s; sam.dataset.state = s; word.textContent = WORDS[s]; pill.setAttribute('aria-label', 'TorinAI: ' + WORDS[s] + '. Quick actions'); }
  film(); wake();
}
const setState = (s) => { if (s !== 'auto' && !(s in WORDS)) return false; forced = s === 'auto' ? '' : s; update(); return true; };
// waking up and a milestone are played once, and only where someone can see them
function once(what) { if (busy || document.hidden || still.matches || !shown()) return; moment = what; update(); }
const seen = () => { try { return +localStorage.getItem('torin-seen') || 0; } catch { return 0; } };
let noted = 0;
function here() { const now = Date.now(); if (now - noted < 5000 || document.hidden || !shown()) return; if (now - Math.max(noted, seen()) > NAP) once('waking'); noted = now; active = performance.now(); try { localStorage.setItem('torin-seen', String(now)); } catch {} }

// ---------- the clips ----------
let front = 0, playing = '', turn = 0;
const moving = () => !document.hidden && !still.matches && shown();
function film() {
  if (!shown()) { for (const v of clips) v.pause(); return; }
  const clip = CLIP[state] || 'idle', name = clip + '-' + theme();
  if (name !== playing) {
    const v = clips[1 - front], mine = ++turn; playing = name; v.loop = clip !== 'waking' && clip !== 'milestone'; v.src = '../assets/samurai/' + name + '.webm';
    v.onended = () => { if (mine === turn && moment === clip) { moment = ''; active = performance.now(); update(); } };
    v.onerror = () => { if (mine === turn && moment === clip) { moment = ''; update(); } };
    v.onloadeddata = () => { if (mine !== turn) return; front = clips.indexOf(v); for (const c of clips) c.classList.toggle('on', c === v); setTimeout(() => { if (mine === turn) clips[1 - front].pause(); }, 260); run(); };
  } else run();
}
function run() { const v = clips[front]; if (v.readyState < 2) return; if (moving()) { if (v.paused && !v.ended) v.play().catch(() => {}); } else v.pause(); }

// ---------- the drawer ----------
let open = false, pinned = false, hover = false, timer = 0;
function show(on, pin = false) { clearTimeout(timer); open = on; pinned = on && pin; sam.classList.toggle('open', on); drop.inert = !on; pill.setAttribute('aria-expanded', String(on)); }
const shut = (back) => { const inside = drop.contains(document.activeElement); show(false); if (back && inside) pill.focus(); };
const later = (fn, ms) => { clearTimeout(timer); timer = setTimeout(fn, ms); };
function drawMic() {
  const s = mic.dataset.s, b = $('sammic'), t = { on: 'Stop', wait: 'Writing…' }[s] || 'Voice'; b.setAttribute('aria-pressed', String(s === 'on')); b.disabled = s === 'wait'; b.lastElementChild.textContent = t;
  b.hidden = mic.style.display === 'none'; const c = $('samcall'), live = call.dataset.s === 'on'; c.setAttribute('aria-pressed', String(live)); c.title = call.title; c.lastElementChild.textContent = live ? 'End call' : 'Call';
}
const drawLook = () => { for (const b of drop.querySelectorAll('[data-theme]')) b.setAttribute('aria-pressed', String(b.dataset.theme === body.dataset.look)); };
const act = (id, run) => { $(id).onclick = () => { shut(); run(); }; };
act('sammic', () => mic.click()); act('samcall', () => call.click());
act('samnew', () => { if (work) $('newconv').click(); else { window.api.newChat(); cmd.focus(); } });
for (const b of drop.querySelectorAll('[data-theme]')) b.onclick = () => { $('theme').value = b.dataset.theme; $('theme').dispatchEvent(new Event('change')); };
for (const [label, start, pic] of EXAMPLES) { const b = document.createElement('button'); b.type = 'button'; b.append(picture(pic), label); b.onclick = () => { shut(); startWith(start); }; $('samlist').appendChild(b); }

// ---------- light behind him: one set of colours for each theme, faded over 400 ms ----------
const LIGHT = {
  autumn: { glow: [255, 106, 40], bit: [255, 140, 52] },
  winter: { glow: [96, 190, 255], bit: [226, 246, 255] },
  gilded: { glow: [255, 204, 110], bit: [255, 212, 122] },
  emerald: { glow: [52, 224, 142], bit: [214, 255, 122] },
};
const theme = () => (LIGHT[document.documentElement.dataset.theme] ? document.documentElement.dataset.theme : 'autumn');
const copy = (l) => ({ glow: [...l.glow], bit: [...l.bit] });
let kind = theme(), from = copy(LIGHT[kind]), col = copy(LIGHT[kind]), since = -1e9;
function fade(now) { const k = Math.min(1, (now - since) / 400); for (const n of ['glow', 'bit']) for (let i = 0; i < 3; i++) col[n][i] = from[n][i] + (LIGHT[kind][n][i] - from[n][i]) * k; return k < 1; }
const ink = (c, a) => 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')';
const SIZE = 184, cx = light.getContext('2d'), bits = Array.from({ length: 12 }, () => ({ x: Math.random() * SIZE, y: Math.random() * SIZE, v: .5 + Math.random(), p: Math.random() * 6.3, s: 1.2 + Math.random() * 1.4 }));
function paint(t, dt, power) {
  cx.clearRect(0, 0, SIZE, SIZE); const m = SIZE / 2, g = cx.createRadialGradient(m, m * 1.1, 0, m, m * 1.1, m); g.addColorStop(0, ink(col.glow, .22 + power * .4)); g.addColorStop(.55, ink(col.glow, .08 + power * .16)); g.addColorStop(1, ink(col.glow, 0)); cx.fillStyle = g; cx.fillRect(0, 0, SIZE, SIZE);
  // embers rise, frost sparkles and sinks, gold dust hangs and turns; near the edge they fade out
  const pace = 1 + power * 1.6;
  for (const b of bits) {
    const wave = Math.sin(t * 1.3 * b.v + b.p);
    b.y += (kind === 'autumn' ? -20 : kind === 'winter' ? 8 : -5) * b.v * dt * pace; b.x += wave * (kind === 'autumn' ? 11 : 6) * dt;
    if (b.y < 0) { b.y = SIZE; b.x = Math.random() * SIZE; } else if (b.y > SIZE) { b.y = 0; b.x = Math.random() * SIZE; }
    const edge = Math.max(0, Math.min(1, 4 * Math.min(b.x, SIZE - b.x, b.y, SIZE - b.y) / SIZE));
    if (kind === 'winter') { const a = Math.max(0, Math.sin(t * 2.1 * b.v + b.p)) ** 3, r = 2 + 3.4 * b.s * a; cx.strokeStyle = ink(col.bit, a * edge); cx.lineWidth = 1.6; cx.beginPath(); cx.moveTo(b.x - r, b.y); cx.lineTo(b.x + r, b.y); cx.moveTo(b.x, b.y - r); cx.lineTo(b.x, b.y + r); cx.stroke(); }
    else if (kind === 'emerald') { const a = Math.max(0, Math.sin(t * 1.9 * b.v + b.p)) ** 2 * edge; for (const [r, k] of [[4, .14], [2.4, .3], [1.1, 1]]) { cx.fillStyle = ink(col.bit, a * k); cx.fillRect(b.x - r * b.s, b.y - r * b.s, 2 * r * b.s, 2 * r * b.s); } }
    else if (kind === 'gilded') { const w = Math.abs(Math.sin(t * 2.4 * b.v + b.p)); cx.fillStyle = ink(col.bit, (.35 + .65 * w) * edge); cx.fillRect(b.x - b.s * w - .4, b.y - b.s, b.s * 2 * w + .8, b.s * 2); }
    else { cx.fillStyle = ink(col.bit, (.45 + .5 * Math.abs(Math.sin(t * 7 * b.v + b.p))) * edge); cx.fillRect(b.x - b.s, b.y - b.s, b.s * 2, b.s * 2); }
  }
}

// ---------- movement: one loop, only while there is something to see ----------
const look = { x: 0, y: 0 }, goal = { x: 0, y: 0 }; let raf = 0, last = 0, drawn = 0, power = .2, level = [0, 0, 0, 0], lit = 0;
const shown = () => sam.offsetParent !== null || sam.getClientRects().length > 0;
const wanted = () => !document.hidden && !still.matches && shown() && (document.hasFocus() || hover || open || ACTIVE.includes(state));
function wake() { run(); if (!raf && wanted()) { last = performance.now(); raf = requestAnimationFrame(frame); } else if (!raf) rest(); }
function rest() { if (!shown()) return; fade(performance.now() + 400); power = .25; place(0, 0); paint(0, 0, power); const h = ACTIVE.includes(state) ? [.45, .8, .6, .35] : [.18, .18, .18, .18]; bars.forEach((b, i) => { b.style.transform = 'scaleY(' + h[i] + ')'; }); }
function place(t, ease) { // he leans a little towards the mouse, and the light behind him the other way
  look.x += (goal.x - look.x) * ease; look.y += (goal.y - look.y) * ease; const at = (x, y) => 'translate3d(' + (look.x * x).toFixed(2) + 'px,' + (look.y * y).toFixed(2) + 'px,0)';
  for (const v of clips) v.style.transform = at(2.4, 1.2); light.style.transform = at(-3, -2);
}
const HEIGHT = {
  idle: () => .16, ready: (t, i) => .24 + .1 * Math.sin(t * 1.8 + i * .9), key: (t, i) => .24 + .1 * Math.sin(t * 1.8 + i * .9), typing: (t, i) => .32 + .16 * Math.sin(t * 5 + i * 1.7),
  sending: (t, i) => .95 - i * .12, thinking: (t, i) => .5 + .36 * Math.sin(t * 4.2 - i * .95), writing: (t, i) => .5 + .36 * Math.sin(t * 4.2 - i * .95),
  making: (t, i) => .5 + .3 * Math.sin(t * 3 - i * 1.4) + .15 * beat, waking: (t, i) => .3 + .2 * Math.sin(t * 2.4 + i * .8), milestone: (t, i) => .7 + .28 * Math.sin(t * 8 + i * 1.6),
  answering: (t, i) => .3 + beat * (.45 + .25 * Math.sin(t * 11 + i * 2.1)) + .12 * Math.sin(t * 5 + i), speaking: (t, i) => .22 + beat * (.55 + .25 * Math.sin(t * 13 + i * 1.9)),
  call: (t, i) => .45 + .3 * Math.sin(t * 3.4 + i * 1.3),
  listening: (t, i) => .18 + Math.min(1, lit * 1.5) * (.6 + .22 * Math.sin(t * 9 + i * 2.3)),
};
function frame(now) {
  raf = 0; if (!wanted()) { rest(); return; }
  const dt = Math.min(.1, (now - last) / 1000), t = now / 1000; last = now; beat *= Math.exp(-dt * 4);
  if (state === 'listening') lit = window.voiceLevel ? window.voiceLevel() : 0;
  const to = { sending: 1, thinking: .55 + .35 * Math.sin(t * 3.2), writing: .6, answering: .5 + beat * .5, making: .75, waking: .5, milestone: 1, speaking: .4 + beat * .5, listening: .4 + lit * .6, idle: .1 }[state] ?? (hover ? .55 : .28);
  power += (to - power) * (1 - Math.exp(-dt * 7)); place(t, 1 - Math.exp(-dt * 7));
  for (let i = 0; i < 4; i++) { const h = Math.max(.14, Math.min(1, HEIGHT[state](t, i))); level[i] += (h - level[i]) * (1 - Math.exp(-dt * 14)); bars[i].style.transform = 'scaleY(' + level[i].toFixed(3) + ')'; }
  fade(now); paint(t, dt, power); drawn++; raf = requestAnimationFrame(frame);
}

// ---------- in its place, and connected ----------
let on = true; try { on = localStorage.getItem('torin-avatar') !== '0'; } catch {}
const fits = () => { body.classList.toggle('hasavatar', on && body.classList.contains('desk')); if (!shown()) show(false); here(); film(); wake(); };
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
  listen(document, 'pointermove', (e) => { const r = pill.getBoundingClientRect(); if (!r.width) return; here(); goal.x = Math.max(-1, Math.min(1, (e.clientX - r.left - 25) / 260)); goal.y = Math.max(-1, Math.min(1, (e.clientY - r.top - 26) / 260)); }, { passive: true });
  listen(document, 'pointerleave', () => { goal.x = goal.y = 0; });
  listen(document, 'visibilitychange', () => { if (document.hidden) moment = ''; here(); update(); }); listen(window, 'focus', () => { here(); wake(); }); listen(document, 'pointerdown', here); listen(document, 'keydown', here); listen(still, 'change', wake); listen(window, 'resize', fits);
  listen(cmd, 'input', () => { typed = active = performance.now(); update(); });
  listen(window, 'reading', (e) => { const d = e.detail.do; reading = d !== 'stop'; active = performance.now(); if (d === 'word') beat = Math.min(1, .55 + e.detail.long / 16); update(); });
  listen(window, 'looked', () => { from = copy(col); kind = theme(); since = performance.now(); drawLook(); fits(); film(); });
  watch(mic, { attributes: true, attributeFilter: ['data-s', 'style'] }, () => { active = performance.now(); drawMic(); update(); }); watch(call, { attributes: true, attributeFilter: ['data-s'] }, () => { drawMic(); update(); });
  watch(body, { attributes: true, attributeFilter: ['class', 'data-view'] }, () => { if (!shown()) show(false); update(); }); watch(statusEl, { attributes: true }, update);
  tick = setInterval(update, 1000);
}
let live = true;
window.api.on('chat', (m) => {
  if (!live || !m) return;
  if (m.state === 'user') making = MOCKUP.test(m.text || ''); else if (m.state === 'answer') { streaming = true; beat = 1; if (!making && String(m.text).includes('```')) making = true; }
  else if (m.state === 'done') { const good = m.text && !m.stopped && !m.lost && !m.cut && (making || performance.now() - sent > LONG); making = false; if (good) setTimeout(() => once('milestone'), 60); }
  else if (['error', 'fresh', 'history', 'no-key'].includes(m.state)) { making = false; if (moment === 'milestone') moment = ''; } else return;
  update();
});
function dispose() { live = false; clearInterval(tick); clearTimeout(timer); for (const v of clips) v.pause(); for (const off of offs.splice(0)) off(); cancelAnimationFrame(raf); raf = 0; show(false); body.classList.remove('hasavatar'); }
(work ? $('dock') : card).appendChild(sam);
drawMic(); drawLook(); connect(); fits(); update();
window.setDockAvatarState = setState;
window.dockAvatar = { setState, connect() { live = true; connect(); fits(); update(); }, dispose, open: (yes) => show(!!yes, true), state: () => ({ state, word: word.textContent, theme: kind, clip: playing, playing: !clips[front].paused, at: clips[front].currentTime, running: !!raf, drawn, open, look: { ...look }, colours: copy(col), bars: [...level] }) };
