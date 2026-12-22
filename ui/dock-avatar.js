// The samurai on the command bar: a flat pixel character in layers, on its own see-through canvas (#avatar) that never takes a click.
// In the full window he walks on the top edge of the message box; in the floating bar on the row of buttons at the bottom, because its message box is at the top.
// One unit is one pixel of the page and y = 0 is that edge. It only looks at the page (busy, typing, mouse, reading aloud) and changes nothing on it.
// He moves while this window is in front, or while TorinAI thinks or reads aloud; hidden, minimised or with less motion asked for, nothing is drawn.
import { WebGLRenderer, Scene, OrthographicCamera, Group, Mesh, InstancedMesh, PlaneGeometry, RingGeometry, MeshBasicMaterial, TextureLoader, DataTexture, NearestFilter, SRGBColorSpace, AdditiveBlending, DoubleSide, Matrix4, Quaternion, Vector3, Color } from './vendor/three.module.js';

const HIGH = 180, UNDER = 12, STEP = 1000 / 30, PATROL = 74, SLASH = .3, REST = .32, SPAN = 54; // SPAN: half of the room he needs
const STATES = ['idle', 'typing', 'thinking', 'sending', 'speaking'];
// every picture with its joint: the point in it, from the left and from the bottom, that it turns around
const ART = { torso: [31, 0], leg_l: [9, 29], leg_r: [6, 29], arm_l: [4, 42], arm_r: [12, 42], scarf: [1, 26], head_neutral: [26, 5], head_smile: [26, 5], head_serious: [26, 5], head_speak: [26, 5], katana: [27, 5], katana_sheath: [0, 5], katana_drawn: [12, 5] };
const near = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (t) => t * t * (3 - 2 * t);
const $ = (id) => document.getElementById(id);

async function art() {
  const loader = new TextureLoader(), out = {};
  await Promise.all(Object.keys(ART).map(async (n) => { const t = await loader.loadAsync('../assets/avatar/' + n + '.png'); t.magFilter = t.minFilter = NearestFilter; t.generateMipmaps = false; t.colorSpace = SRGBColorSpace; out[n] = t; }));
  return out;
}
function dots(rows, colours) { // a small picture from letters
  const h = rows.length, w = rows[0].length, d = new Uint8Array(w * h * 4); rows.forEach((r, y) => [...r].forEach((c, x) => { if (colours[c]) d.set(colours[c], ((h - 1 - y) * w + x) * 4); }));
  const t = new DataTexture(d, w, h); t.magFilter = t.minFilter = NearestFilter; t.colorSpace = SRGBColorSpace; t.needsUpdate = true; return t;
}

export async function createDockAvatar() {
  const card = $('card'), body = document.body, work = body.classList.contains('work'), cmd = $('cmd'), pictures = await art();
  const canvas = document.createElement('canvas'); canvas.id = 'avatar'; canvas.setAttribute('aria-hidden', 'true');
  const wish = { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true }, context = canvas.getContext('webgl2', wish); if (!context) throw new Error('no graphics card');
  const renderer = new WebGLRenderer({ canvas, context, ...wish }); renderer.setClearColor(0, 0); renderer.setPixelRatio(1); // one dot for each pixel of the page, made bigger without smoothing: turned parts stay pixel art
  const scene = new Scene(), camera = new OrthographicCamera(0, 100, HIGH - UNDER, -UNDER, -10, 10), calm = matchMedia('(prefers-reduced-motion: reduce)'), bin = [];

  // ---------- the character ----------
  const flat = (o) => { const m = new MeshBasicMaterial({ depthTest: false, depthWrite: false, side: DoubleSide, ...o }); bin.push(m); return m; };
  const man = new Group(), upper = new Group(), part = {}; scene.add(man); man.add(upper);
  function piece(n, parent, x, y, order, segments = 1) {
    const t = pictures[n], w = t.image.width, h = t.image.height, g = new PlaneGeometry(w, h, segments, 1); g.translate(w / 2 - ART[n][0], h / 2 - ART[n][1], 0); bin.push(g, t);
    const m = new Mesh(g, flat({ map: t, alphaTest: .5 })); m.position.set(x, y, 0); m.renderOrder = order; parent.add(m); part[n] = m; return m;
  }
  piece('scarf', upper, 13, 81, 1, 9); piece('leg_l', man, -13, 29, 2); piece('leg_r', man, 12, 29, 2); piece('torso', upper, 0, 9, 3);
  piece('katana', upper, 9, 57, 4); piece('katana_sheath', upper, 9, 57, 4); piece('arm_r', upper, -12, 96, 5); piece('arm_l', upper, 12, 96, 5);
  const head = new Group(); head.position.set(0, 97, 0); upper.add(head); for (const n of ['neutral', 'smile', 'serious', 'speak']) piece('head_' + n, head, 0, 0, 7);
  piece('katana_drawn', part.arm_r, -5, -38, 6); // held in the hand
  const cloth = part.scarf.geometry.attributes.position, loose = Float32Array.from(cloth.array);

  // ---------- light on the edge, shadow, the cut, and leaves with embers ----------
  const glowT = (() => { const w = 64, h = 9, d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = Math.max(0, 1 - Math.hypot((x - 31.5) / 32, (y - 3) / 6)); d.set([255, 92, 40, Math.round(Math.floor(a * a * 12) / 12 * 255)], (y * w + x) * 4); } const t = new DataTexture(d, w, h); t.magFilter = t.minFilter = NearestFilter; t.colorSpace = SRGBColorSpace; t.needsUpdate = true; return t; })();
  const plane = new PlaneGeometry(1, 1), glow = new Mesh(plane, flat({ map: glowT, transparent: true, opacity: 0, blending: AdditiveBlending })), shade = new Mesh(plane, flat({ color: 0x050203, transparent: true, opacity: .4 }));
  glow.scale.set(256, 36, 1); glow.renderOrder = 0; shade.scale.set(50, 3, 1); shade.renderOrder = 0; scene.add(glow, shade); bin.push(plane, glowT);
  // the path of the tip of the blade, thin at both ends
  const SWEEP = 28, arcG = new RingGeometry(84, 92, SWEEP, 1, 0, 2.5); { const p = arcG.attributes.position; for (let i = 0; i <= SWEEP; i++) { const a = (i / SWEEP) * 2.5, r = 92 - 20 * Math.sin((i / SWEEP) * Math.PI); p.setXY(i, Math.cos(a) * r, Math.sin(a) * r); } }
  const arcM = flat({ color: 0xffb066, transparent: true, opacity: 0, blending: AdditiveBlending }), arc = new Mesh(arcG, arcM); arc.renderOrder = 8; man.add(arc); bin.push(arcG);
  const MANY = 110, leafT = dots(['...#...', '.#.#.#.', '.#####.', '#######', '.#####.', '..###..', '...o...'], { '#': [255, 255, 255, 255], o: [150, 150, 150, 255] });
  const leaves = new InstancedMesh(plane, flat({ map: leafT, alphaTest: .5 }), MANY), embers = new InstancedMesh(plane, flat({ transparent: true, blending: AdditiveBlending }), MANY); bin.push(leafT, leaves, embers);
  const bits = Array.from({ length: MANY * 2 }, () => ({ life: 0 })), m4 = new Matrix4(), q = new Quaternion(), at = new Vector3(), big = new Vector3(), axis = new Vector3(0, 0, 1), none = new Matrix4().makeScale(0, 0, 0), ink = new Color(); let flying = false;
  for (const m of [leaves, embers]) { m.frustumCulled = false; m.renderOrder = 9; for (let i = 0; i < MANY; i++) { m.setMatrixAt(i, none); m.setColorAt(i, ink.setHex(0xff6a2a)); } scene.add(m); }
  function burst() {
    const css = getComputedStyle(document.documentElement), cols = [1, 2, 3, 4].map((n) => css.getPropertyValue('--fall' + n).trim() || '#e5532d'), way = x > W / 2 ? -1 : 1, far = Math.max(x, W - x); flying = true;
    bits.forEach((b, i) => { const leaf = i < MANY, v = .15 + Math.random(); Object.assign(b, { life: .8 + Math.random() * .9, wait: .09 + Math.random() * .2, x: x + way * (20 + Math.random() * 40), y: 3 + Math.random() * (leaf ? 40 : 26), vx: way * far * v * 1.2 * (Math.random() < .12 ? -.4 : 1), vy: 12 + Math.random() * 34, size: leaf ? (Math.random() < .3 ? 14 : 7) : Math.random() < .3 ? 3 : 2, turn: Math.random() * 6, spin: 4 + Math.random() * 9 }); b.all = b.life; (leaf ? leaves : embers).setColorAt(i % MANY, leaf ? ink.set(cols[i % 4]) : ink.setHex(i % 3 ? 0xff7a2c : 0xffd08a)); });
    leaves.instanceColor.needsUpdate = embers.instanceColor.needsUpdate = true;
  }
  function fly(dt) {
    if (!flying) return; flying = false;
    bits.forEach((b, i) => {
      const mesh = i < MANY ? leaves : embers; if (b.life > 0) { flying = true; if (b.wait > 0) b.wait -= dt; else { b.life -= dt; b.vx *= Math.exp(-1.1 * dt); b.vy -= 62 * dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.y < 3) { b.y = 3; b.vy = Math.abs(b.vy) * .45; } b.turn += b.spin * dt; } }
      if (b.life <= 0 || b.wait > 0) { mesh.setMatrixAt(i % MANY, none); return; }
      const s = b.size * (b.life < .25 ? Math.ceil(b.life * 12) / 3 : 1); at.set(Math.round(b.x), Math.round(b.y), 0); q.setFromAxisAngle(axis, i < MANY ? Math.round(b.turn / .785) * .785 : 0); big.set(i < MANY ? s * Math.max(.3, Math.abs(Math.cos(b.turn * .8))) : s, s, 1); mesh.setMatrixAt(i % MANY, m4.compose(at, q, big));
    });
    leaves.instanceMatrix.needsUpdate = embers.instanceMatrix.needsUpdate = true;
  }

  // ---------- where he stands ----------
  let W = 0, left = 0, top = 0, shown = false, x = 0, placed = false, on = true;
  const floor = () => $(work ? 'row' : 'bfoot'), allowed = () => on && body.classList.contains('desk') && !body.classList.contains('mini') && !body.classList.contains('oncall') && body.dataset.view !== 'settings' && body.dataset.view !== 'utils';
  function measure() {
    const f = floor(), r = f && allowed() ? f.getBoundingClientRect() : null, ok = !!r && r.width > 200, c = card.getBoundingClientRect(); if (ok !== shown) { shown = ok; canvas.hidden = !ok; } if (!ok) return;
    const w = Math.round(r.width), l = Math.round(r.left - c.left - card.clientLeft), t = Math.round(r.top - c.top - card.clientTop) - (HIGH - UNDER);
    if (l !== left || t !== top) { left = l; top = t; canvas.style.left = l + 'px'; canvas.style.top = t + 'px'; }
    if (w !== W) { x = placed ? (x / W) * w : w - 58; placed = true; W = w; canvas.style.width = w + 'px'; renderer.setSize(w, HIGH, false); camera.right = w; camera.updateProjectionMatrix(); }
  }
  const perch = () => W - 58;
  const pen = document.createElement('canvas').getContext('2d');
  function caret() { // where the words end, as seen from the canvas
    const r = cmd.getBoundingClientRect(), s = getComputedStyle(cmd); pen.font = s.fontWeight + ' ' + s.fontSize + ' ' + s.fontFamily; const line = cmd.value.slice(0, cmd.selectionEnd).split('\n').pop();
    return r.left - card.getBoundingClientRect().left - left + (pen.measureText(line).width % Math.max(60, r.width - 20)) + 8;
  }

  // ---------- what he does ----------
  let state = 'idle', asked = null, busy = false, typed = -9, answered = false, clock = 0, cut = 9, fresh = false, facing = 1, turn = 1, stride = 0, walk = 0, way = -1, lean = 0, breath = 0, warm = 0;
  const look = { x: 0, y: 0, tilt: 0 }, mouse = { x: 0, y: 0, seen: false };
  const talk = { on: false, until: 0, words: 0, mean: .2, open: false }, level = new Float32Array(24);
  // the real sound of this PC, only if the person allowed the Audio panel to hear it; otherwise the mouth follows the words the voice reports
  const ear = window.makeEar ? window.makeEar({ wanted: () => talk.on && shown && !document.hidden && window.utils.can('audio', 'media') }) : null;
  let line = null; // a sound inside the app can be connected directly
  function connect(node) { const an = node.context.createAnalyser(); an.fftSize = 512; node.connect(an); line = { an, data: new Float32Array(an.fftSize) }; return () => { try { node.disconnect(an); } catch {} line = null; }; }
  function mouth() {
    let v = -1; if (line) { line.an.getFloatTimeDomainData(line.data); let s = 0; for (const f of line.data) s += f * f; v = Math.min(1, Math.sqrt(s / line.data.length) * 6); }
    else if (ear && ear.on()) { ear.read(level); let s = 0; for (let i = 6; i < 18; i++) s += level[i]; v = s / 12; }
    const now = performance.now(); if (v > .02) { talk.mean = talk.mean * .94 + v * .06; return v > Math.max(.08, talk.mean * .98); }
    return now < talk.until && Math.floor((talk.until - now) / 95) % 2 === 0;
  }
  function choose() {
    const b = body.classList.contains('busy'); if (b && !busy) { answered = false; cut = 0; fresh = true; asked = null; } busy = b;
    if (cut < SLASH + REST) return 'sending'; if (asked) return asked; if (talk.on || line) return 'speaking'; if (busy && !answered) return 'thinking'; return clock - typed < 4 && !busy ? 'typing' : 'idle';
  }
  // the one switch for other code: one of the five states, or 'auto' to follow the app again
  function setState(s) { if (s === 'auto') asked = null; else if (STATES.includes(s)) { if (s === 'sending') { cut = 0; fresh = true; asked = null; } else asked = s; } else return false; if (!frame) still(); sync(); return true; }

  function step(dt, jump) {
    clock += dt; measure(); if (!shown) return; state = choose(); if (state === 'sending') { if (fresh) { fresh = false; facing = turn = x > W / 2 ? 1 : -1; if (!calm.matches) burst(); } cut += dt; }
    const lo = work ? SPAN : Math.max(SPAN, W * .34), hi = W - SPAN, k = jump ? 99 : dt;
    // where to go: in small steps, never a jump
    let goal = x, speed = 0;
    if (state === 'idle' || state === 'speaking') goal = perch(); else if (state === 'typing') goal = clamp(caret() + 46, lo, hi);
    if (state === 'thinking') { if (x <= lo + 1) way = 1; else if (x >= hi - 1) way = -1; speed = near(walk, way * PATROL, 7, k); x = clamp(x + speed * dt, lo, hi); }
    else if (state !== 'sending') { const d = goal - x; speed = Math.abs(d) < .6 ? 0 : clamp(d * 3.4, -280, 280); x = jump ? goal : near(walk, speed, 12, dt) * dt + x; if (Math.abs(goal - x) < .6) x = goal; }
    walk = speed; const moving = clamp(Math.abs(walk) / 60, 0, 1), cutting = cut < SLASH + REST, mx = mouse.seen ? mouse.x - left - x : -120, my = mouse.seen ? HIGH - UNDER - (mouse.y - top) - 112 : -20;
    if (state === 'sending') facing = x > W / 2 ? 1 : -1; else if (moving > .25) facing = walk < 0 ? 1 : -1; else if (state === 'typing') facing = 1; else if (state === 'idle' && Math.abs(mx) > 40) facing = mx < 0 ? 1 : -1; // the art looks to the left
    turn = near(turn, facing, 13, k); man.position.x = Math.round(x); man.scale.x = Math.abs(turn) < .2 ? .2 * facing : turn;

    // walking: two legs in turn, and a hop on every step
    stride += Math.abs(walk) * dt * .085; const swing = Math.sin(stride) * moving, hop = Math.round(Math.abs(Math.cos(stride)) * moving * 3); breath += dt * 2.1; const air = Math.round((Math.sin(breath) * .5 + .5) * (1 - moving) * 1.6);
    lean = near(lean, state === 'typing' ? .075 : state === 'thinking' ? .05 : moving * .06, 7, k); let twist = 0, armR = -.07 + swing * .42 - Math.sin(breath) * .02, armL = .07 - swing * .42 + Math.sin(breath) * .02, blade = false;
    if (state === 'typing') { armL = .16; armR = -.2 + Math.sin(breath) * .03; } if (state === 'thinking') armL = .1 - swing * .16; // one hand stays by the sword

    // the cut: 0.3 seconds from the grip to the end of the sweep, then the sword goes back
    arcM.opacity = 0; if (cutting) {
      const t = cut / SLASH; blade = t > .16 && cut < SLASH + REST * .7;
      if (t < .3) { const a = ease(t / .3); armR = -.07 - a * 1.7; twist = a * .09; } else if (t < 1) { const a = ease((t - .3) / .7); armR = -1.77 + a * 2.4; twist = .09 - a * .24; arcM.opacity = Math.sin(a * Math.PI) * .95; { const end = Math.round(a * SWEEP), from = Math.max(0, end - 13); arcG.setDrawRange(from * 6, (end - from) * 6); } } else { const a = ease(clamp((cut - SLASH) / REST, 0, 1)); armR = .63 * (1 - a) - .07 * a; twist = -.15 * (1 - a); }
    }
    for (const l of [part.leg_l, part.leg_r]) { const s = l === part.leg_l ? 1 : -1; l.rotation.z = s * swing * .34 + (cutting ? s * -.13 * Math.sin(Math.min(1, cut / SLASH) * Math.PI) : 0); l.position.y = 29 + Math.round(Math.max(0, s * Math.sin(stride + 1.57)) * moving * 3); }
    upper.position.y = hop + air; upper.rotation.z = lean + twist; part.arm_r.rotation.z = armR; part.arm_l.rotation.z = armL; part.katana.visible = !blade; part.katana_sheath.visible = part.katana_drawn.visible = blade;
    part.katana.rotation.z = part.katana_sheath.rotation.z = -.62 + swing * .05; part.katana_drawn.rotation.z = Math.PI + .5; arc.position.set(-12, 96 + hop, 0); arc.rotation.z = 2.17;

    // the face, and eyes that follow the mouse
    let face = 'neutral', gx = clamp(mx / 160, -1, 1) * facing, gy = clamp(my / 130, -1, 1), tilt = 0;
    if (state === 'typing') { face = 'smile'; gx = -.8; gy = work ? -1 : .9; tilt = work ? .13 : -.07; } else if (state === 'thinking' || state === 'sending') { face = 'serious'; gx = -.4; gy = -.2; } else if (state === 'speaking') { talk.open = mouth(); face = talk.open ? 'speak' : 'neutral'; tilt = Math.sin(clock * 2.3) * .03; } else if (busy && answered) face = 'smile';
    look.x = near(look.x, gx, 6, k); look.y = near(look.y, gy, 6, k); look.tilt = near(look.tilt, tilt - gy * gx * .07, 6, k); head.position.set(Math.round(look.x * 2.4), 97 + Math.round(look.y * 1.8 + (talk.open && state === 'speaking' ? 1 : 0)), 0); head.rotation.z = look.tilt; for (const n of ['neutral', 'smile', 'serious', 'speak']) part['head_' + n].visible = n === face;

    // the loose end of the scarf: the further from the neck, the more it moves
    const wind = 1.4 + moving * 3 + (cutting ? 4 : 0); for (let i = 0; i < cloth.count; i++) { const f = clamp((loose[i * 3] + 1) / 27, 0, 1); cloth.array[i * 3 + 1] = loose[i * 3 + 1] + Math.sin(clock * (2.2 + moving * 5) - f * 3.4) * f * wind + moving * f * 7; } cloth.needsUpdate = true;

    warm = near(warm, state === 'speaking' ? (talk.open ? 1 : .62) : cutting ? .7 : 0, 11, k); glow.material.opacity = warm; glow.position.set(Math.round(x), 1, 0); shade.position.set(Math.round(x), 0, 0); shade.scale.x = 50 - hop * 4;
    canvas.classList.toggle('aside', mouse.seen && Math.abs(mx) < 30 && my > -118 && my < 34 && state !== 'sending'); // under the mouse he steps back, so the words behind him can be read
    fly(dt);
  }

  // ---------- only while there is something to see ----------
  let frame = 0, last = 0, due = 0, drawn = 0, gone = false, lost = false;
  const draw = () => { renderer.render(scene, camera); drawn++; };
  const wanted = () => !gone && !lost && shown && !document.hidden && !calm.matches && (document.hasFocus() || busy || talk.on || flying || cut < SLASH + REST);
  function loop(t) { frame = requestAnimationFrame(loop); if (t < due - 2) return; due = Math.max(due + STEP, t - STEP); const dt = clamp((t - last) / 1000, .001, .07); last = t; step(dt, false); if (shown) draw(); if (!wanted()) sync(); }
  function sync() { if (!gone && !lost && !frame) { measure(); busy = busy && body.classList.contains('busy'); } if (wanted()) { if (!frame) { last = due = performance.now(); frame = requestAnimationFrame(loop); } } else { if (frame) cancelAnimationFrame(frame); frame = 0; } }
  function still() { if (gone || lost || document.hidden) return; if (calm.matches) { cut = 9; step(0, true); if (shown) draw(); } else if (!frame && !drawn) { step(0, true); if (shown) draw(); } }
  const events = new AbortController(), ev = { signal: events.signal }, note = () => { if (!frame) { const was = busy; busy = body.classList.contains('busy') && was; measure(); if (body.classList.contains('busy') && !was) { step(0, false); } still(); } sync(); };
  const seen = new MutationObserver(note), sizes = new ResizeObserver(note);
  window.addEventListener('focus', note, ev); window.addEventListener('blur', sync, ev); document.addEventListener('visibilitychange', note, ev); window.addEventListener('resize', note, ev); calm.addEventListener('change', note, ev);
  window.addEventListener('pointermove', (e) => { const c = card.getBoundingClientRect(); mouse.x = e.clientX - c.left; mouse.y = e.clientY - c.top; mouse.seen = true; }, { passive: true, ...ev }); document.documentElement.addEventListener('pointerleave', () => { mouse.seen = false; }, ev);
  const typing = () => { typed = clock; asked = null; sync(); }; cmd.addEventListener('input', typing, ev); cmd.addEventListener('pointerdown', typing, ev);
  window.api.on('chat', (m) => { if (m && m.state === 'answer') answered = true; });
  window.addEventListener('reading', (e) => { const d = e.detail; if (d.do === 'word') talk.until = performance.now() + clamp(d.long * 62, 110, 700); else { talk.on = d.do === 'start'; talk.until = 0; talk.open = false; if (ear) ear.sync(); } note(); }, ev);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; canvas.hidden = true; sync(); }, ev); canvas.addEventListener('webglcontextrestored', () => { lost = false; shown = false; W = 0; drawn = 0; note(); }, ev);
  function dispose() { if (gone) return; gone = true; if (frame) cancelAnimationFrame(frame); frame = 0; events.abort(); seen.disconnect(); sizes.disconnect(); if (ear) ear.deaf(); for (const b of bin) b.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove(); }
  window.addEventListener('pagehide', dispose, ev);

  // ---------- the switch in Settings, Look ----------
  const box = $('avataron'), saved = () => { try { return localStorage.getItem('torin-avatar') !== '0'; } catch { return true; } }, set = () => { on = box.checked = saved(); body.classList.toggle('hasavatar', on); measure(); note(); };
  box.addEventListener('change', () => { try { localStorage.setItem('torin-avatar', box.checked ? '1' : '0'); } catch {} set(); }, ev); window.addEventListener('storage', set, ev);

  canvas.hidden = true; card.append(canvas); set(); seen.observe(body, { attributes: true, attributeFilter: ['class', 'data-view'] }); sizes.observe(card); sizes.observe(floor()); still(); sync();
  return { setState, connect, dispose, state: () => ({ state, x: Math.round(x), width: W, running: !!frame, drawn, shown, mouth: talk.open, ear: !!(ear && ear.on()), cut, flying, facing, calls: renderer.info.render.calls, memory: { ...renderer.info.memory } }) };
}

// the floating bar must open at once, so he comes a moment after it
const begin = () => createDockAvatar().then((a) => { window.dockAvatar = a; window.setDockAvatarState = a.setState; }).catch(() => { document.body.classList.remove('hasavatar'); }); // without a graphics card the bar simply stays as it was
if (document.readyState === 'complete') requestIdleCallback(begin, { timeout: 1500 }); else window.addEventListener('load', () => requestIdleCallback(begin, { timeout: 1500 }), { once: true });
