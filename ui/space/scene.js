// The space behind the glass of the full window: sky, gate and weather in one Three.js scene, on one canvas (#space) under every panel.
// It only looks at the page (theme, status, microphone, sound level, where the welcome card is) and changes nothing on it. It draws while the window is in front,
// and stops completely when it is hidden, minimised or behind another window, or when Windows asks for less motion: then one still picture stays.
import { WebGLRenderer, Scene, PerspectiveCamera, PointLight, HemisphereLight, Color, Vector3, LinearSRGBColorSpace } from '../vendor/three.module.js';
import { createSky } from './sky.js';
import { createGate, createPicture } from './gate.js';
import { GATES } from './gates.js';
import { createWeather } from './weather.js';

const CAM = 10, FOV = 45, TAN = Math.tan((FOV / 2) * Math.PI / 180), STEP = 1000 / 60, FADE = .5;
// mist, ribbon, glow and dark are painted straight; edge, rim, key and side are light in the scene
const LIGHT = {
  autumn: { mist: 0xe58a5c, ribbon: 0xffb27a, glow: 0xff7a3a, dark: 0x1a0808, edge: 0xff8d4e, rim: 0xff5a22, key: 0xffc089, side: 0xff4a1c, mistAmount: .3 },
  winter: { mist: 0xb9d4f5, ribbon: 0x8fc4ff, glow: 0x4c9be6, dark: 0x060d20, edge: 0xc6ebff, rim: 0x5fb4ff, key: 0xe4f1ff, side: 0x4a86ff, mistAmount: .34 },
  gilded: { mist: 0x7d6238, ribbon: 0xd9ac5c, glow: 0xffd37a, dark: 0x050404, edge: 0xf6d897, rim: 0xd9a04a, key: 0xfff0cc, side: 0xffb648, mistAmount: .26 },
  emerald: { mist: 0x3f9f86, ribbon: 0x62e8b4, glow: 0x36e08e, dark: 0x03100e, edge: 0x9affcf, rim: 0x33d98f, key: 0xdcffe9, side: 0x2bcf86, mistAmount: .3 },
};
const PAINTED = ['mist', 'ribbon', 'glow', 'dark'], LIT = ['edge', 'rim', 'key', 'side'];
// what TorinAI is doing, as light and movement. base, amp and pace: how bright the gate is and how it breathes; fall: how fast the weather falls;
// wave and flow: rings of light around the core (outwards, or inwards while it listens); warm: how far the edges turn to the colour of the lamp
const MOODS = {
  rest: { base: .1, amp: .07, pace: .8, fall: 1, sway: 1, wave: 0, flow: .08, warm: 0 },
  listen: { base: .36, amp: .07, pace: 1.5, fall: .35, sway: .6, wave: .55, flow: -.3, warm: .8 },
  think: { base: .6, amp: .24, pace: 3.4, fall: 1.6, sway: 1.35, wave: .5, flow: .3, warm: .15 },
  answer: { base: .66, amp: .08, pace: 5, fall: 1.25, sway: 1.1, wave: .9, flow: .6, warm: .4 },
};
const near = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt)); // moves the same way at any number of pictures a second

export function createSpace({ body, card, status, mic, voice, music, onChat, onLost, onBack }) {
  const canvas = document.createElement('canvas'); canvas.id = 'space'; canvas.setAttribute('aria-hidden', 'true');
  // asked for here first, so a PC without a real graphics card goes to the flat canvas without a row of errors
  const wish = { alpha: true, depth: true, stencil: false, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true }, context = canvas.getContext('webgl2', wish); if (!context) throw new Error('no graphics card');
  const renderer = new WebGLRenderer({ canvas, context, ...wish });
  renderer.setClearColor(0, 0);
  const scene = new Scene(), camera = new PerspectiveCamera(FOV, 1, .1, 60), sky = createSky(), gate = createGate(), calm = matchMedia('(prefers-reduced-motion: reduce)'), css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const key = new PointLight(0xffffff, 60, 0, 2), sideL = new PointLight(0xffffff, 50, 0, 2), sideR = new PointLight(0xffffff, 50, 0, 2), heart = new PointLight(0xffffff, 0, 0, 2), air = new HemisphereLight(0xffffff, 0x000000, .35);
  sideL.position.set(-7, 1, -3); sideR.position.set(7, 3, -3); scene.add(sky.mesh, gate.group, key, sideL, sideR, heart, air);

  let W = 0, H = 0, frame = 0, last = 0, due = 0, clock = 0, fall = 0, drift = 0, gust = 0, drawn = 0, ticks = 0, kind = '', gone = false, lost = false;
  let mood = 'rest', energy = 0, beat = 0, phase = 0, ring = 0, said = -9, loud = 0, tune = 0, shown = 0, back = 0, close = 0, goal = null, shape = null;
  let calmTill = 0; const feel = { ...MOODS.rest }, middle = new Vector3(), mouse = { x: 0, y: 0, sx: 0, sy: 0 }, now = {}, from = {}, to = {}; let fade = 1;
  for (const n of [...PAINTED, ...LIT]) { now[n] = new Color(); from[n] = new Color(); to[n] = new Color(); }
  now.mistAmount = from.mistAmount = to.mistAmount = .3;
  // all three kinds of weather are made and sent to the graphics card once, so changing the theme builds and frees nothing
  const weathers = Object.keys(LIGHT).map((n) => createWeather(n)); for (const w of weathers) scene.add(w.mesh);

  // themes with a painted gate; until its picture is ready, and in the other themes, the drawn gate stands there
  const pictures = Object.keys(GATES).map((n) => createPicture(n, GATES[n], () => { if (!gone && kind === n && !frame) { step(0, true); draw(); } })), clip = { x: 0, y: 0, z: 0, w: 0 }; for (const p of pictures) scene.add(p.mesh); let painted = 0;

  // ---------- themes: the colours of light move from one to the next in half a second, and the old weather leaves as the new one comes ----------
  function set(next) {
    if (next === kind) return sync(); const first = !kind; kind = next; canvas.hidden = !next; for (const w of weathers) { w.leaving = w.kind !== next; if (!next || (first && w.leaving)) w.u.uShow.value = 0; }
    if (LIGHT[next]) {
      const l = LIGHT[next]; for (const n of PAINTED) { from[n].copy(now[n]); to[n].setHex(l[n], LinearSRGBColorSpace); } for (const n of LIT) { from[n].copy(now[n]); to[n].setHex(l[n]); } from.mistAmount = now.mistAmount; to.mistAmount = l.mistAmount; fade = first ? 1 : 0;
      const w = weathers.find((x) => x.kind === next); w.tint([1, 2, 3, 4].map((n) => css('--fall' + n))); if (first) w.u.uShow.value = 1;
    }
    sync();
  }
  function colours(dt) {
    fade = Math.min(1, fade + dt / FADE); const k = fade * fade * (3 - 2 * fade); for (const n of [...PAINTED, ...LIT]) now[n].lerpColors(from[n], to[n], k); now.mistAmount = from.mistAmount + (to.mistAmount - from.mistAmount) * k;
    sky.u.uMist.value.copy(now.mist); sky.u.uRibbon.value.copy(now.ribbon); sky.u.uGlow.value.copy(now.glow); sky.u.uDark.value.copy(now.dark); sky.u.uMistAmount.value = now.mistAmount;
    gate.edge.color.copy(now.edge).lerp(now.key, feel.warm); gate.shellLine.color.copy(now.edge); gate.rim.value.copy(now.rim); gate.gem.emissive.copy(now.rim); key.color.copy(now.key); sideL.color.copy(now.side); sideR.color.copy(now.side); heart.color.copy(now.rim);
  }

  // ---------- where the gate stands: always centred on the message box, wherever that is; its posts beside the welcome card, its foot behind the box ----------
  const rect = (id) => { const e = document.getElementById(id); return e ? e.getBoundingClientRect() : null; };
  function look() {
    const chat = body.dataset.view === 'chat', open = chat && body.classList.contains('welcoming'), v = rect('view'), a = rect('welcome'), box = rect('row');
    goal = { on: open ? 1 : chat ? .55 : 0, back: open ? 0 : 1, at: shape };
    if (!chat || !v || !box || !v.width) return; if (v.height < 260) { goal.on = 0; return; } // no room for a gate in a very small window
    // the numbers come from gatefit.js, which also makes the card for the opening; without room for that the gate stands around the card
    const fit = window.gateRoom && (!open || body.classList.contains('ingate')) ? window.gateRoom(v, box) : null;
    const w = open && a.width ? a.width : Math.min(584, v.width - 32), top = open && a.height ? a.top : v.top + v.height * .3, t = fit ? 40 * fit.k : Math.max(16, Math.min(38, w * .058)), unit = (2 * TAN * CAM) / H;
    // room: from the middle of the box to the nearest side. When it is narrow the posts stay inside, and only the tips of the roof may pass behind the menu
    const mid = (box.left + box.right) / 2, room = Math.min(mid - v.left, v.right - mid), half = fit ? fit.half : Math.min(w / 2 + t * 1.25, v.width / 2 - t * 3.1, room - t * .9), foot = box.top + t * .3, head = fit ? fit.top - 55 * fit.k - t * 4.61 : Math.max(v.top + 6, top - t * 5.2);
    goal.at = { x: (mid - W / 2) * unit, y: (H / 2 - foot) * unit, half: Math.max(t * 2, half) * unit, high: (foot - head) * unit, t: t * unit };
    // the painted gate keeps its proportions: k is one of its pixels. In a low window it stands deeper in the water, so the beams stay in sight
    const k = Math.max(t * 2, half) / 650 * 2, ideal = box.top - 803 * k, up = Math.max(ideal, v.top + 44 - 150 * k), r = renderer.getPixelRatio();
    goal.at.k = k * unit; goal.at.py = (H / 2 - up - 430 * k) * unit; clip.x = v.left * r; clip.z = v.right * r; clip.w = (H - v.top) * r; clip.y = (H - (up > ideal + 4 ? box.bottom + 12 : box.top + 20)) * r;
  }

  // the real state of the app: the microphone is on, an answer is being thought about, or its words are arriving
  const doing = () => (mic.dataset.s === 'on' ? 'listen' : mic.dataset.s === 'wait' ? 'think' : body.classList.contains('busy') || status.dataset.s === 'working' ? (clock - said < 1.4 ? 'answer' : 'think') : 'rest');
  function step(dt, jump) {
    const k = jump ? 1e6 : dt; mood = doing(); for (const n in feel) feel[n] = near(feel[n], MOODS[mood][n], 3.2, k);
    const heard = music(), low = heard ? (heard[1] + heard[2] + heard[3] + heard[4] + heard[5]) / 5 : 0; loud = near(loud, mood === 'listen' ? voice() : 0, 9, k); tune = near(tune, low, low > tune ? 14 : 3.5, k);
    // speeds are added up, never multiplied by the clock, so a change of pace cannot make anything jump
    clock += dt; phase += dt * feel.pace; ring += dt * feel.flow; gust = Math.max(0, gust - dt / 2.2); fall += dt * (feel.fall + tune * .8 + gust * 1.8); drift += dt * (.1 + Math.sin(clock * .23) * .13 + Math.sin(clock * .71) * .05 + tune * .25 + gust * 2.6);
    if (jump || ticks++ % 6 === 0) look();
    beat = Math.max(0, beat - dt * 1.9); energy = near(energy, Math.min(1.15, feel.base + Math.sin(phase) * feel.amp + beat * .35 + loud * .6 + tune * .34), 7, k);
    mouse.sx = near(mouse.sx, mouse.x, 3.2, dt); mouse.sy = near(mouse.sy, mouse.y, 3.2, dt);
    camera.position.set(mouse.sx * .62, mouse.sy * .36, CAM); camera.lookAt(0, 0, 0); camera.rotation.z = -mouse.sx * .006;
    colours(jump ? 1 : dt);
    shown = near(shown, goal.on, 5, k); back = near(back, goal.back, 4, k);
    if (goal.at) { if (!shape || jump) shape = { ...goal.at }; else for (const n in shape) shape[n] = near(shape[n], goal.at[n], 9, dt); }

    painted = 0; for (const p of pictures) { const on = p.ready && p.kind === kind ? 1 : 0; p.amount = jump ? on : Math.max(0, Math.min(1, p.amount + (on ? dt : -dt) / FADE)); painted = Math.max(painted, p.amount); }
    const old = shown * (1 - painted); gate.group.visible = shown > .01 && !!shape; for (const p of pictures) p.mesh.visible = gate.group.visible && p.amount > 0;
    if (gate.group.visible) {
      const g = gate.group, breath = Math.sin(clock * .8), wide = TAN * CAM; gate.shape(shape.half, shape.high, shape.t);
      const cx = shape.x, cy = shape.y + gate.core.position.y + (shape.py + 145 * shape.k - shape.y - gate.core.position.y) * painted, d = Math.hypot(mouse.sx * wide * W / H - cx, mouse.sy * wide - cy); close = near(close, Math.max(0, 1 - d / 3.2), 4, k);
      g.position.set(shape.x, shape.y + breath * .012 - (1 - Math.min(1, shown * 1.4)) * .35, -back * 2.4); g.rotation.set(-mouse.sy * .035, mouse.sx * .07, 0);
      gate.stone.opacity = gate.gem.opacity = old; gate.edge.opacity = old * Math.min(1, .62 + close * .25 + energy * .5); gate.shellLine.opacity = old * Math.min(1, .7 + energy * .5); gate.rimAmount.value = .5 + close * .5 + energy * 1.5; gate.gem.emissiveIntensity = .45 + energy * 2.4 + close * .5;
      gate.core.rotation.set(clock * .23, clock * (.32), 0); gate.core.children[1].rotation.set(-clock * .4, -clock * .55, 0); gate.core.children[0].scale.setScalar(.62 + breath * .03 + energy * .16); gate.core.children[1].scale.setScalar(1 + energy * .14);
      for (const p of pictures) if (p.mesh.visible) { const m = p.mesh; m.position.set(shape.x, shape.py + breath * .012 - (1 - Math.min(1, shown * 1.4)) * .35, g.position.z); m.rotation.copy(g.rotation); m.scale.setScalar(shape.k); p.u.uShow.value = shown * p.amount; p.u.uLight.value = energy + close * .3; p.u.uWarm.value.copy(now.key); p.u.uClip.value.copy(clip); }
      g.visible = old > .01; heart.position.set(cx, cy, 1 - back * 2.4); heart.intensity = shown * (2 + energy * 16);
      const p = middle.set(cx, cy, g.position.z).project(camera); sky.u.uCore.value.set(p.x * .5 + .5, p.y * .5 + .5);
    } else heart.intensity = 0;
    key.position.set(mouse.sx * 6, 3 + mouse.sy * 3, 6);
    sky.u.uTime.value = clock; sky.u.uEnergy.value = energy; sky.u.uMouse.value.set(mouse.sx * .5 + .5, mouse.sy * .5 + .5); sky.u.uRing.value = ring; sky.u.uWave.value = shown * (feel.wave + loud * .8); sky.u.uTune.value = tune;
    // behind a conversation only its light is seen, so that has to be stronger
    sky.u.uGate.value = shown * (1 + back * (energy * 3.4 - .4));
    // nothing falls while something is being done, and for a while after, so the answer can be read in peace
    if (body.classList.contains('busy') || !!document.querySelector('#jobs:not([hidden])')) calmTill = clock + 15; const fallNow = clock >= calmTill; for (const w of weathers) w.leaving = w.kind !== kind || !fallNow;
    for (const w of weathers) { const u = w.u; if (w.leaving && !u.uShow.value) { w.mesh.visible = false; continue; } u.uShow.value = jump ? (w.leaving ? 0 : 1) : Math.max(0, Math.min(1, u.uShow.value + (w.leaving ? -dt : dt) / FADE)); u.uTime.value = clock; u.uFall.value = fall; u.uDrift.value = drift; u.uTan.value = TAN; u.uCam.value = CAM; u.uAspect.value = W / H; u.uLamp.value.copy(key.position); u.uFog.value.copy(now.mist); u.uSway.value = feel.sway; w.mesh.visible = u.uShow.value > 0; }
  }
  const draw = () => { renderer.render(scene, camera); drawn++; };
  function loop(t) {
    frame = requestAnimationFrame(loop); if (t < due - 2) return; // 60 pictures a second at most, also on faster screens
    due = Math.max(due + STEP, t - STEP); const dt = Math.min(.05, Math.max(.001, (t - last) / 1000)); last = t; step(dt, false); draw();
  }

  // ---------- only while someone is looking ----------
  const wanted = () => !gone && !lost && !!kind && !calm.matches && !document.hidden && document.hasFocus();
  const settled = () => fade === 1 && !!goal && Math.abs(shown - goal.on) < .02 && Math.abs(back - goal.back) < .02 && pictures.every((p) => p.amount === (p.ready && p.kind === kind ? 1 : 0)) && weathers.every((w) => w.u.uShow.value === (w.leaving ? 0 : 1));
  const stop = () => { if (frame) cancelAnimationFrame(frame); frame = 0; };
  function sync() {
    if (gone || lost) return stop();
    if (wanted()) { if (!frame) { last = due = performance.now(); frame = requestAnimationFrame(loop); } return; }
    // at rest the last picture simply stays; it is drawn once more only if something was still on its way, or changed since
    const moving = !!frame; stop(); if (!kind || document.hidden || !W || (moving && settled())) return; step(0, true); draw();
  }
  function size() {
    const w = card.clientWidth, h = card.clientHeight; if (gone || lost || !w || !h || (w === W && h === H && renderer.getPixelRatio() === Math.min(2, devicePixelRatio || 1))) return;
    W = w; H = h; renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); sky.u.uSize.value.set(W, H); if (!frame) sync(); else { look(); shape = goal.at ? { ...goal.at } : shape; step(.001, false); draw(); }
  }
  const events = new AbortController(), at = { signal: events.signal };
  // another screen can have another scale while the window keeps its size, and then only this question notices it
  let scale = null; const sharp = () => { if (scale) scale.removeEventListener('change', sharp); if (gone) return; scale = matchMedia(`(resolution: ${devicePixelRatio}dppx)`); scale.addEventListener('change', sharp); size(); };
  const watch = new ResizeObserver(size), seen = new MutationObserver(() => { if (!frame) sync(); });
  window.addEventListener('pointermove', (e) => { mouse.x = (e.clientX / W) * 2 - 1; mouse.y = 1 - (e.clientY / H) * 2; }, { passive: true, ...at }); document.documentElement.addEventListener('pointerleave', () => { mouse.x = mouse.y = 0; }, at);
  window.addEventListener('focus', sync, at); window.addEventListener('blur', sync, at); document.addEventListener('visibilitychange', sync, at); calm.addEventListener('change', sync, at);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; stop(); canvas.hidden = true; if (!gone) onLost(); }, at);
  canvas.addEventListener('webglcontextrestored', () => { lost = false; canvas.hidden = !kind; onBack(); W = 0; size(); sync(); }, at);
  onChat((m) => { if (m && m.state === 'answer') { beat = Math.min(1, beat + .35); said = clock; } });
  function dispose() {
    if (gone) return; gone = true; stop(); events.abort(); watch.disconnect(); seen.disconnect(); if (scale) scale.removeEventListener('change', sharp); for (const w of weathers) w.dispose(); sky.dispose(); gate.dispose(); for (const p of pictures) p.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
  }
  window.addEventListener('pagehide', dispose, at);

  // drawn once on a tiny canvas nobody sees: every shader is ready and every shape is on the graphics card before the first theme
  renderer.setSize(8, 8, false); renderer.render(scene, camera); card.prepend(canvas); watch.observe(card); seen.observe(body, { attributes: true, attributeFilter: ['class', 'data-view'] }); sharp();
  return {
    set, dispose, gust() { gust = 1; },
    state: () => ({ kind, count: weathers.reduce((n, w) => n + (w.u.uShow.value > 0 ? w.count : 0), 0), running: !!frame, drawn, deep: true, mood, energy, tune, loud, clock, fall, ring, mouse: [mouse.sx, mouse.sy], glow: [sky.u.uMouse.value.x, sky.u.uMouse.value.y], show: weathers.map((w) => w.u.uShow.value), aspect: camera.aspect, programs: renderer.info.programs.length, gate: shown, painted, posts: shape && [-1, 1].map((s) => (shape.x + s * shape.half) * H / (2 * TAN * CAM) + W / 2), calls: renderer.info.render.calls, ratio: renderer.getPixelRatio(), memory: { ...renderer.info.memory } }),
  };
}
