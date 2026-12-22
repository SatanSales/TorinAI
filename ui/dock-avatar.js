// The samurai on the command bar, on his own see-through canvas (#avatar) that never takes a click.
// Every part of him is a solid, rounded shape made from its picture: a height map gives it body, a relief map catches the light, and the light has the colours of the theme.
// He cuts the real weather: window.TorinParticles tells where the leaves, snow or gold flakes are, and a piece that is cut is taken out of the air.
// In the full window he walks on the top edge of the message box; in the floating bar, smaller, on the Send button or the floor of the conversation, because its message box is at the top.
// One unit is one pixel of the page and y = 0 is that edge. He only looks at the page and changes nothing on it. Hidden, minimised or with less motion asked for, nothing is drawn.
import { WebGLRenderer, Scene, OrthographicCamera, Group, Mesh, InstancedMesh, InstancedBufferAttribute, PlaneGeometry, BufferGeometry, BufferAttribute, ShaderMaterial, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, TextureLoader, DataTexture, NearestFilter, LinearFilter, LinearMipmapLinearFilter, DoubleSide, Color, Vector3, LinearSRGBColorSpace } from './vendor/three.module.js';

const STEP = 1000 / 60, PATROL = 74, SLASH = .3, REST = .34, FLICK = .18, REACH = 45, HANG = -.07;
const STATES = ['idle', 'typing', 'thinking', 'sending', 'speaking'];
// every picture: its joint (the point in it, from the left and from the bottom, that it turns around), how many of its dots make one pixel, how thick it is, and whose relief it uses
const BODY = 5.4;
const ART = { torso: [32, 0, BODY, 11], leg_l: [10, 29, BODY, 6], leg_r: [7, 29, BODY, 6], arm: [4, 42, 4.7, 6], scarf: [1, 26, BODY, 2.5], head_neutral: [26, 5, 2, 13], head_smile: [26, 5, 2, 13], head_serious: [26, 5, 2, 13], head_speak: [26, 5, 2, 13], katana: [27, 6.5, 3.4, 2], katana_sheath: [0, 6.5, 3.4, 2], katana_drawn: [12, 6.5, 3.4, 1.5] };
const PAD = 8, FACES = ['neutral', 'smile', 'serious', 'speak'];
// the light of each theme, and the colour of the cut
const LIGHT = {
  autumn: { key: 0xffdcb4, fill: 0x6a4a4c, rim: 0xff7a34, cut: 0xff4500 },
  winter: { key: 0xeaf4ff, fill: 0x4c6288, rim: 0x86d4ff, cut: 0x7df9ff },
  gilded: { key: 0xfff0cc, fill: 0x5c5040, rim: 0xffcf66, cut: 0xffd700 },
};
const near = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (t) => t * t * (3 - 2 * t), out3 = (t) => 1 - (1 - t) ** 3, rand = (a, b) => a + Math.random() * (b - a);
const $ = (id) => document.getElementById(id);

async function art() {
  const loader = new TextureLoader(), out = {}, files = []; for (const n of Object.keys(ART)) { files.push(n); if (!/^head_(?!neutral)/.test(n)) files.push(n + '_n', n + '_h'); }
  await Promise.all(files.map(async (n) => { const t = await loader.loadAsync('../assets/avatar/' + n + '.png'); t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = 4; out[n] = t; }));
  return out;
}

// ---------- the shaders ----------
const bodyVertex = `
  attribute float aSide; uniform sampler2D uHigh; uniform float uThick, uTime, uWind, uDrag, uSoft; uniform vec4 uBox; varying vec2 vUv; varying float vSide, vY;
  void main() {
    vUv = uv; vSide = aSide; vec3 p = position; p.z = texture2D(uHigh, uv).r * uThick * aSide;
    // cloth: the further from where it is held, the more it follows the wind and stays behind a movement
    float f = uSoft > 1.5 ? clamp((p.x + 1.0) / 27.0, 0.0, 1.0) : uSoft > 0.5 ? clamp((40.0 - p.y) / 40.0, 0.0, 1.0) : 0.0; f *= f;
    if (uSoft > 1.5) { p.y += sin(uTime * 2.3 - f * 3.4) * f * uWind * 1.5 + f * abs(uDrag) * 9.0; p.z += cos(uTime * 1.7 - f * 3.0) * f * 6.0; p.x += uDrag * f * 5.0; }
    else if (uSoft > 0.5) { p.x += (sin(uTime * 1.6 + p.x * 0.06) * uWind * 0.7 + uDrag * 6.0) * f; p.z += sin(uTime * 1.9 + p.x * 0.12) * f * 2.0; }
    vec4 w = modelMatrix * vec4(p, 1.0); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const bodyFragment = `
  precision highp float; uniform mat3 normalMatrix; uniform sampler2D uMap, uRelief; uniform vec3 uLamp, uKey, uFill, uRim, uGlow; uniform float uBack, uHeat, uGhost, uUnder, uMetal; varying vec2 vUv; varying float vSide, vY;
  void main() {
    vec4 t = texture2D(uMap, vUv, -1.3); float a = clamp((t.a - 0.5) / max(fwidth(t.a), 0.02) + 0.5, 0.0, 1.0); if (a < 0.04) discard;
    vec3 base = pow(t.rgb, vec3(2.2)), m = texture2D(uRelief, vUv).xyz * 2.0 - 1.0; m.z *= vSide; vec3 n = normalize(normalMatrix * m); if (n.z < 0.0) n.z = -n.z;
    float grey = dot(base, vec3(0.3, 0.59, 0.11)), lit = max(0.0, (dot(n, uLamp) + 0.22) / 1.22), edge = 1.0 - n.z;
    vec3 col = base * (uFill * (1.5 + 0.8 * n.y) + uKey * lit * 3.3);
    // dark lacquer and steel shine, cloth and skin hardly
    float shine = pow(max(dot(n, normalize(uLamp + vec3(0.0, 0.0, 1.0))), 0.0), mix(34.0, 60.0, uMetal)); col += uKey * shine * mix(0.2 * (1.0 - smoothstep(0.02, 0.2, grey)), 1.3, uMetal);
    // light from behind draws his outline, light from the edge he stands on reaches up his legs
    col += uRim * pow(edge, 3.8) * smoothstep(-0.3, 0.8, n.y + abs(n.x) * 0.7) * uBack; col += uGlow * (0.25 + 0.75 * max(0.0, -n.y + 0.3)) * exp(-max(vY, 0.0) / 34.0) * (0.25 + base * 2.0);
    // the red of his armour glows a little, more when he is at work
    col += base * smoothstep(0.12, 0.5, base.r - base.g * 1.3 - base.b) * uHeat;
    col = col / (1.0 + max(max(col.r, max(col.g, col.b)) - 0.75, 0.0)); col = pow(col, vec3(1.0 / 2.2));
    if (uGhost > 0.0) a *= uGhost * smoothstep(-uUnder, 0.0, vY) * smoothstep(-uUnder, 0.0, vY);
    gl_FragColor = vec4(col * a, a);
  }`;
const flatVertex = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// where he stands: a soft shadow, light lying on the edge, and the edge itself catching it
const floorFragment = `
  precision highp float; uniform vec3 uGlow; uniform float uAmount, uDark, uReach; uniform vec2 uSize; varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * uSize; float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) / 255.0;
    float shade = uDark * exp(-pow(p.x / 23.0, 2.0) - pow((p.y + 1.0) / 2.6, 2.0)), pool = exp(-pow(p.x / (62.0 * uReach), 2.0) - pow(p.y / (p.y > 0.0 ? 15.0 : 9.0), 2.0)), line = exp(-pow(p.x / (80.0 * uReach), 2.0)) * smoothstep(1.4, 0.2, abs(p.y));
    float away = smoothstep(0.5, 0.36, abs(vUv.x - 0.5)); vec3 light = uGlow * (pool * 0.34 + line * 0.8) * uAmount * away;
    gl_FragColor = vec4(light + grain * step(0.004, light.r + light.b), clamp(shade + max(light.r, light.b) * 0.35, 0.0, 1.0));
  }`;
const trailVertex = `attribute vec2 aEdge; varying vec2 vEdge; void main() { vEdge = aEdge; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const trailFragment = `
  precision highp float; uniform vec3 uCut; varying vec2 vEdge;
  void main() { float out1 = vEdge.x, life = vEdge.y, body = pow(out1, 2.6) * life * life; vec3 cut = pow(uCut, vec3(1.0 + (1.0 - body) * 0.6)); float hot = smoothstep(0.86, 0.98, out1) * smoothstep(1.0, 0.985, out1) * life; gl_FragColor = vec4(cut * body * 0.95 + vec3(1.0, 0.96, 0.9) * hot, body * 0.3); }`;
// everything that flies: kind 0 a dot, 1 a whole piece, 2 and 3 its two halves, 4 a glint, 5 the stroke of a cut
const bitVertex = `
  attribute vec3 aAt; attribute vec2 aSize; attribute vec4 aCol; attribute vec3 aWhat; varying vec2 vUv; varying vec4 vCol; varying vec3 vWhat;
  void main() { vec2 p = position.xy * aSize; float c = cos(aAt.z), s = sin(aAt.z); vUv = uv; vCol = aCol; vWhat = aWhat; gl_Position = projectionMatrix * viewMatrix * vec4(aAt.xy + vec2(p.x * c - p.y * s, p.x * s + p.y * c), 6.0, 1.0); }`;
const bitFragment = `
  precision highp float; uniform sampler2D uArt; uniform vec3 uCut; varying vec2 vUv; varying vec4 vCol; varying vec3 vWhat;
  void main() {
    vec2 p = vUv - 0.5; vec3 col = vCol.rgb; float a = vCol.a, solid = 1.0;
    if (vWhat.x < 0.5) solid = 0.15;
    else if (vWhat.x < 3.5) {
      vec4 t = texture2D(uArt, vec2((vUv.x + vWhat.z) / 3.0, vUv.y)); if (t.a < 0.5) discard; col *= t.r;
      if (vWhat.x > 1.5) { float d = dot(p, vec2(-sin(vWhat.y), cos(vWhat.y))) * (vWhat.x < 2.5 ? 1.0 : -1.0); if (d < 0.0) discard; col = mix(uCut * 1.5, col, smoothstep(0.0, 0.16, d)); }
    } else if (vWhat.x < 4.5) { vec2 d = abs(p) * 2.0; float s = exp(-d.y * 26.0) * pow(1.0 - d.x, 2.0) + exp(-d.x * 26.0) * pow(1.0 - d.y, 2.0) + exp(-dot(d, d) * 22.0); a *= min(1.0, s); solid = 0.0; }
    else { float s = exp(-pow(p.y * 7.0, 2.0)) * pow(max(0.0, 1.0 - 4.0 * p.x * p.x), 1.5), hot = exp(-pow(p.y * 22.0, 2.0)) * pow(max(0.0, 1.0 - 4.0 * p.x * p.x), 1.5); col = mix(col, vec3(1.0), hot * 0.8); a *= s; solid = 0.1; }
    gl_FragColor = vec4(col * a, a * solid);
  }`;

function dots(shapes) { // small pictures side by side: 1 dark, 2 plain, 3 light
  const c = 9, w = c * shapes.length, d = new Uint8Array(w * c * 4);
  shapes.forEach((s, n) => { const k = Math.floor(c / s.length), o = Math.floor((c - s.length * k) / 2); for (let y = 0; y < s.length * k; y++) for (let x = 0; x < s[0].length * k; x++) { const v = Number(s[Math.floor(y / k)][Math.floor(x / k)]) || 0; if (v) { const i = ((c - 1 - o - y) * w + n * c + o + x) * 4; d[i] = d[i + 1] = d[i + 2] = [0, 150, 205, 255][v]; d[i + 3] = 255; } } });
  const t = new DataTexture(d, w, c); t.magFilter = t.minFilter = NearestFilter; t.needsUpdate = true; return t;
}
const CELL = { autumn: 0, winter: 1, gilded: 2 };

export async function createDockAvatar() {
  const card = $('card'), body = document.body, work = body.classList.contains('work'), cmd = $('cmd'), pictures = await art();
  const HIGH = work ? 224 : 156, UNDER = work ? 26 : 8, S = work ? 1.06 : .68, EDGE = work ? 58 : 38, SPAN = 54 * S;
  const canvas = document.createElement('canvas'); canvas.id = 'avatar'; canvas.setAttribute('aria-hidden', 'true');
  const wish = { alpha: true, antialias: true, depth: true, stencil: false, premultipliedAlpha: true }, context = canvas.getContext('webgl2', wish); if (!context) throw new Error('no graphics card');
  const renderer = new WebGLRenderer({ canvas, context, ...wish }); renderer.setClearColor(0, 0); renderer.autoClear = false;
  const scene = new Scene(), camera = new OrthographicCamera(0, 100, HIGH - UNDER, -UNDER, -200, 200), calm = matchMedia('(prefers-reduced-motion: reduce)'), bin = Object.values(pictures);

  // ---------- the character ----------
  const see = { transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, side: DoubleSide }, val = (value) => ({ value });
  const u = { uTime: val(0), uWind: val(1), uDrag: val(0), uLamp: val(new Vector3(-.45, .65, .6).normalize()), uKey: val(new Color()), uFill: val(new Color()), uRim: val(new Color()), uGlow: val(new Color()), uHeat: val(.4), uUnder: val(UNDER), uCut: val(new Color()) };
  const make = (o) => { const m = new ShaderMaterial(o); bin.push(m); return m; }, man = new Group(), upper = new Group(), part = {}, solid = []; scene.add(man); man.add(upper);
  // front and back in one shape: two sheets that meet at the outline
  function shell(w, h, px, py) {
    const nx = Math.max(6, Math.min(44, Math.round(w / 1.6))), ny = Math.max(6, Math.min(60, Math.round(h / 1.6))), pos = [], uv = [], side = [], idx = [];
    for (const s of [1, -1]) { const o = pos.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { pos.push((i / nx) * w - px, (j / ny) * h - py, 0); uv.push(i / nx, j / ny); side.push(s); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = o + j * (nx + 1) + i, b = a + nx + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('aSide', new BufferAttribute(new Float32Array(side), 1)); g.setIndex(idx); bin.push(g); return g;
  }
  const shapes = {};
  function piece(name, n, parent, x, y, z, soft = 0) {
    const [px, py, dot, thick] = ART[n], map = pictures[n], from = /^head/.test(n) ? 'head_neutral' : n, w = map.image.width / dot, h = map.image.height / dot, own = { ...u, uMap: val(map), uRelief: val(pictures[from + '_n']), uHigh: val(pictures[from + '_h']), uThick: val(thick), uSoft: val(soft), uBack: val(/^head/.test(n) ? .4 : work ? 1 : .55), uMetal: val(n === 'katana_drawn' ? 1 : 0) };
    const g = shapes[from] || (shapes[from] = shell(w, h, px + PAD / dot, py + PAD / dot)), real = make({ uniforms: { ...own, uGhost: val(0) }, vertexShader: bodyVertex, fragmentShader: bodyFragment, ...see, alphaToCoverage: true }), ghost = make({ uniforms: { ...own, uGhost: val(work ? .34 : .3) }, vertexShader: bodyVertex, fragmentShader: bodyFragment, ...see });
    const m = new Mesh(g, real); m.position.set(x, y, z); m.userData = { z, real, ghost }; m.frustumCulled = false; parent.add(m); part[name] = m; solid.push(m); return m;
  }
  piece('scarf', 'scarf', upper, 12, 81, -9, 2); piece('leg_l', 'leg_l', man, -13, 29, -3); piece('leg_r', 'leg_r', man, 12, 29, 1); piece('torso', 'torso', upper, 0, 9, 0, 1);
  piece('katana', 'katana', upper, 9, 57, 14); piece('katana_sheath', 'katana_sheath', upper, 9, 57, 14); piece('arm_r', 'arm', upper, -12, 96, 9).scale.x = -1; piece('arm_l', 'arm', upper, 12, 96, 7);
  const head = new Group(); head.position.set(0, 97, 5); upper.add(head); for (const n of FACES) piece('head_' + n, 'head_' + n, head, 0, 0, 0);
  const hand = new Group(); hand.position.set(-12, 96, 12); upper.add(hand); piece('katana_drawn', 'katana_drawn', hand, -5, -38, 0).rotation.z = Math.PI + .5; // held in the hand

  // ---------- where he stands, the path of the blade, and everything that flies ----------
  const plane = new PlaneGeometry(1, 1), floorU = { uGlow: u.uGlow, uAmount: val(.4), uReach: val(1), uDark: val(.6), uSize: val({ x: 360, y: 60, isVector2: true }) }, ground = new Mesh(plane, make({ uniforms: floorU, vertexShader: flatVertex, fragmentShader: floorFragment, ...see, depthTest: false, depthWrite: false })); bin.push(plane);
  ground.scale.set(360 * S, 60 * S, 1); ground.renderOrder = -1; scene.add(ground);
  const LONG = 64, trailG = new BufferGeometry(), trailP = new Float32Array(LONG * 6), trailE = new Float32Array(LONG * 4), trailI = []; for (let i = 0; i < LONG - 1; i++) trailI.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  trailG.setAttribute('position', new BufferAttribute(trailP, 3)); trailG.setAttribute('aEdge', new BufferAttribute(trailE, 2)); trailG.setIndex(trailI); bin.push(trailG);
  const ribbon = new Mesh(trailG, make({ uniforms: { uCut: u.uCut }, vertexShader: trailVertex, fragmentShader: trailFragment, ...see, depthTest: false, depthWrite: false })); ribbon.frustumCulled = false; ribbon.renderOrder = 8; upper.add(ribbon); let trail = [];
  const MANY = 420, bitG = new PlaneGeometry(1, 1), at = new Float32Array(MANY * 3), size = new Float32Array(MANY * 2), ink = new Float32Array(MANY * 4), what = new Float32Array(MANY * 3), leafT = dots([['....1....', '....1....', '.3.313.2.', '.3331222.', '333312222', '.3331222.', '..23122..', '....1....', '....1....'], ['.3.', '333', '.2.'], ['.33', '332', '21.']]);
  const bitA = { aAt: new InstancedBufferAttribute(at, 3), aSize: new InstancedBufferAttribute(size, 2), aCol: new InstancedBufferAttribute(ink, 4), aWhat: new InstancedBufferAttribute(what, 3) }; for (const n in bitA) bitG.setAttribute(n, bitA[n]);
  const cloud = new InstancedMesh(bitG, make({ uniforms: { uArt: val(leafT), uCut: u.uCut }, vertexShader: bitVertex, fragmentShader: bitFragment, ...see, depthTest: false, depthWrite: false }), MANY); cloud.frustumCulled = false; cloud.renderOrder = 9; cloud.count = 0; scene.add(cloud); bin.push(bitG, leafT, cloud); let bits = [];

  let kind = '', falls = []; const vermilion = new Color(0xff4a1c), tone = new Color(), white = [1, 1, 1];
  const rgb = (c) => [c.r, c.g, c.b], plain = (hex) => rgb(tone.setHex(hex, LinearSRGBColorSpace));
  let CUT = white;
  function theme() { const t = document.documentElement.dataset.theme, l = LIGHT[t]; if (!l || t === kind) return; kind = t; u.uKey.value.setHex(l.key); u.uFill.value.setHex(l.fill); u.uRim.value.setHex(l.rim); u.uCut.value.setHex(l.cut, LinearSRGBColorSpace); CUT = plain(l.cut); const css = getComputedStyle(document.documentElement); falls = [1, 2, 3, 4].map((n) => rgb(tone.setStyle(css.getPropertyValue('--fall' + n).trim() || '#e5532d', LinearSRGBColorSpace))); }
  const fling = (o) => { if (bits.length < MANY) bits.push({ k: 0, x: 0, y: 0, vx: 0, vy: 0, r: 0, spin: 0, w: 2, h: 2, tilt: 0, roll: 0, life: 1, col: white, g: 60, drag: 1, bounce: 0, wait: 0, cut: 0, cell: 0, ...o }); const b = bits[bits.length - 1]; b.all = b.life; return b; };
  // what a cut does to a piece: a leaf falls in two halves, a snowflake bursts into ice, a gold flake into dust that jumps on the edge
  let cuts = 0;
  function slice(p, angle, dir) {
    cuts++; const c = p.col, s = Math.max(p.size, kind === 'autumn' ? 15 : 6), nx = -Math.sin(angle), ny = Math.cos(angle);
    fling({ k: 5, x: p.x, y: p.y, r: angle, w: kind === 'autumn' ? 62 : 50, h: 7, life: .2, g: 0, col: CUT });
    if (kind === 'winter') {
      fling({ k: 4, x: p.x, y: p.y, w: 34, h: 34, life: .26, g: 0, col: [.86, .98, 1], spin: 1.5 });
      for (let i = 0, n = 4 + Math.floor(Math.random() * 3); i < n; i++) { const a = rand(0, 6.283), v = rand(30, 105); fling({ x: p.x, y: p.y, vx: Math.cos(a) * v + dir * 40, vy: Math.sin(a) * v + 25, w: 2, h: 2, r: .785, life: rand(.45, .95), g: 130, col: CUT, shimmer: 1 }); }
    } else if (kind === 'gilded') {
      for (let i = 0; i < 9; i++) { const a = rand(-.6, 1.1) + angle, v = rand(25, 125), z = i % 3 ? 1.5 : 3; fling({ x: p.x, y: p.y, vx: dir * Math.abs(Math.cos(a)) * v, vy: Math.sin(a) * v + 45, w: z, h: z, life: rand(.9, 1.7), g: 260, drag: .5, bounce: .5, col: i % 4 ? CUT : [1, .97, .8], shimmer: 1 }); }
    } else {
      for (const h of [1, -1]) fling({ k: h > 0 ? 2 : 3, x: p.x, y: p.y, vx: nx * h * 34 + dir * 26, vy: ny * h * 34 + 14, r: p.r || 0, spin: h * rand(1.6, 3.6), w: s, h: s, roll: rand(2, 4), life: rand(1.2, 1.7), g: 44, drag: 1.6, col: c, cut: angle - (p.r || 0) });
      for (let i = 0; i < 7; i++) fling({ x: p.x + Math.cos(angle) * rand(-22, 22), y: p.y + Math.sin(angle) * rand(-22, 22), vx: dir * rand(10, 80), vy: rand(-6, 46), w: 2, h: 2, life: rand(.3, .8), g: 30, col: i % 3 ? CUT : [1, .8, .45] });
    }
  }
  // sparks and loose pieces that race along the edge when a message is sent
  function burst(dir) {
    const far = dir > 0 ? W - x : x; for (let i = 0; i < 74; i++) { const p = i < 24, v = rand(.15, 1.15), z = kind === 'autumn' ? rand(8, 15) : kind === 'winter' ? rand(3, 6) : rand(4, 7); fling({ k: p ? 1 : 0, cell: CELL[kind], x: x + dir * rand(14, 60) * S, y: rand(3, p ? 40 : 24) * S, vx: dir * far * v * 1.2, vy: rand(12, 44), r: rand(0, 6), spin: rand(-5, 5), w: p ? z : i % 4 ? 1.6 : 2.6, h: p ? z : i % 4 ? 1.6 : 2.6, roll: p ? rand(2, 6) : 0, life: rand(.7, 1.6), g: 62, drag: 1.1, bounce: .45, wait: rand(.09, .24), col: p ? falls[i % 4] : i % 3 ? CUT : [1, .92, .72], shimmer: !p && kind !== 'autumn' ? 1 : 0 }); }
  }
  function fly(dt) {
    let n = 0; bits = bits.filter((b) => b.life > 0);
    for (const b of bits) {
      if (b.wait > 0) { b.wait -= dt; continue; } b.life -= dt; if (!b.held) { const d = Math.exp(-b.drag * dt); b.vx *= d; b.vy -= b.g * dt; } b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.spin * dt; b.tilt += b.roll * dt;
      if (b.y < 1 && b.vy < 0) { if (b.bounce) { b.y = 1; b.vy *= -b.bounce; b.vx *= .8; } else if (b.k < 4) { b.y = 1; b.vy = 0; b.vx *= .9; b.spin *= .8; b.roll *= .8; } }
      const stroke = b.k > 3.5, t = b.life / b.all, a = stroke ? Math.min(1, t * 1.6) : Math.min(1, b.life * 4) * (b.held ? Math.min(1, (b.all - b.life) * 7) : 1) * (b.shimmer ? .6 + .4 * Math.sin(b.life * 38 + b.x) : 1);
      at.set([b.x, b.y, b.r], n * 3); size.set([b.w * (b.k === 5 ? 1.15 - t * .4 : b.k === 4 ? .5 + .5 * Math.sin(t * 3.14) : 1) * (b.roll ? Math.max(.25, Math.abs(Math.cos(b.tilt))) : 1), b.h * (b.k === 4 ? .5 + .5 * Math.sin(t * 3.14) : 1)], n * 2); ink.set([...b.col, a], n * 4); what.set([b.k, b.cut, b.cell], n * 3); n++;
    }
    cloud.count = n; cloud.visible = n > 0; if (n) for (const k in bitA) bitA[k].needsUpdate = true;
  }

  // ---------- where he stands ----------
  let W = 0, left = 0, top = 0, shown = false, x = 0, placed = false, on = true;
  const floor = () => $(work ? 'row' : 'panel'), allowed = () => on && body.classList.contains('desk') && !body.classList.contains('mini') && !body.classList.contains('oncall') && body.dataset.view !== 'settings' && body.dataset.view !== 'utils';
  canvas.style.height = HIGH + 'px';
  function measure() {
    const f = floor(), r = f && allowed() ? f.getBoundingClientRect() : null, ok = !!r && r.width > 200; if (ok !== shown) { shown = ok; canvas.hidden = !ok; } if (!ok) return; theme();
    // the start screen of the floating bar has no panel with a floor: there he stands on the Send button
    const button = !work && body.classList.contains('welcoming') ? $('bsend').getBoundingClientRect() : null; floorU.uReach.value = button ? .3 : 1;
    const c = card.getBoundingClientRect(), w = Math.round(r.width), l = Math.round(r.left - c.left - card.clientLeft), t = Math.round((work ? r.top : button ? button.top : r.bottom - 3) - c.top - card.clientTop) - (HIGH - UNDER), fine = Math.min(2, devicePixelRatio || 1);
    if (l !== left || t !== top) { left = l; top = t; canvas.style.left = l + 'px'; canvas.style.top = t + 'px'; }
    if (w !== W || fine !== renderer.getPixelRatio()) { x = placed ? (x / W) * w : w - EDGE; placed = true; W = w; canvas.style.width = w + 'px'; renderer.setPixelRatio(fine); renderer.setSize(w, HIGH, false); camera.right = w; camera.updateProjectionMatrix(); }
  }
  const pen = document.createElement('canvas').getContext('2d');
  function caret() { // where the words end, as seen from the canvas
    const r = cmd.getBoundingClientRect(), s = getComputedStyle(cmd); pen.font = s.fontWeight + ' ' + s.fontSize + ' ' + s.fontFamily; const line = cmd.value.slice(0, cmd.selectionEnd).split('\n').pop();
    return r.left - card.getBoundingClientRect().left - left + (pen.measureText(line).width % Math.max(60, r.width - 20)) + 8;
  }
  // the live pieces of the weather around a point of this canvas
  const pool = (px, py, r) => { const t = window.TorinParticles; if (!t) return []; return t.near(px + left, HIGH - UNDER - py + top, r).filter((p) => p.kind === kind).map((p) => ({ id: p.id, x: p.x - left, y: HIGH - UNDER - (p.y - top), vx: p.vx, vy: -p.vy, size: p.size, col: p.colour ? rgb(p.colour) : falls[p.id % 4] })).filter((p) => p.y > 2 && p.y < HIGH - UNDER && p.x > 0 && p.x < W); };

  // ---------- what he does ----------
  let state = 'idle', asked = null, busy = false, typed = -9, answered = false, clock = 0, facing = 1, turn = 0, stride = 0, walk = 0, way = -1, lean = 0, breath = 0, warm = 0, heat = .4, drag = 0, twist = 0, act = null, prey = null, rest = 2, asking = 0;
  const look = { x: 0, y: 0, tilt: 0 }, mouse = { x: 0, y: 0, seen: false }, tip = new Vector3();
  const talk = { on: false, until: 0, mean: .2, open: false }, level = new Float32Array(24);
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

  // the sword. A cut is: raise it, sweep it, hold it, put it back. The blade points this far from where the arm points
  const TIP = Math.atan2(-38 - 68 * Math.sin(.5), -5 - 68 * Math.cos(.5));
  const send = () => { const dir = x > W / 2 ? -1 : 1; let_go(); act = { send: true, t: 0, long: SLASH, rest: REST, a: -1.77, b: .7, up: .3, down: .85, dir, x0: x, go: dir * Math.min(work ? 150 : 90, Math.max(0, (dir > 0 ? W - SPAN - x : x - SPAN))), last: 0, hits: 0 }; facing = -dir; turn = facing > 0 ? 0 : 1; if (!calm.matches) burst(dir); };
  const flick = (b) => { const dir = b.x < x ? -1 : 1, aim = Math.atan2(b.y / S - 96, (b.x - x) / S * -dir + 12); let to = aim - TIP; while (to > .9) to -= Math.PI * 2; while (to < -2.9) to += Math.PI * 2; act = { t: 0, long: FLICK, rest: .3, a: to - 1.15, b: to + .95, up: .22, down: .8, dir, prey: b, last: 0 }; facing = -dir; };
  const let_go = () => { if (prey) { prey.held = false; prey.life = Math.min(prey.life, 1.2); prey = null; } };
  const swept = (c, t) => clamp((t / c.long - c.up) / (c.down - c.up), 0, 1);
  function arm(c, t) { const v = t / c.long; if (v < c.up) return HANG + (c.a - HANG) * ease(v / c.up); if (v < 1) return c.a + (c.b - c.a) * out3(swept(c, t)); return c.b + (HANG - c.b) * ease(clamp((t - c.long - c.rest * .35) / (c.rest * .65), 0, 1)); }
  const blade = (r, d, o) => { const c = Math.cos(r), s = Math.sin(r), hx = -5 - d * Math.cos(.5), hy = -38 - d * Math.sin(.5); o[0] = -12 + hx * c - hy * s; o[1] = 96 + hx * s + hy * c; return o; }, p2 = [0, 0];
  function strike(dt) {
    const c = act, was = c.t; c.t += dt; const s0 = swept(c, was), s1 = swept(c, c.t);
    if (s1 > s0) for (let i = 1; i <= 7; i++) trail.push({ r: arm(c, was + (dt * i) / 7), age: dt * (1 - i / 7) });
    if (c.send && s1 > s0) { // everything in the way of the sweep: from straight up, over the front, to the edge
      const cy = 78 * S, far = work ? 240 : 190; for (const p of pool(x, cy, far)) { const f = (p.x - x) * c.dir, high = Math.atan2(p.y - cy, Math.max(1, f)); if (f < -14 || c.hits >= 34 || (1.6 - high) / 2.4 > s1) continue; c.hits++; window.TorinParticles.take(p.id); slice(p, c.dir * (high - 1.2), c.dir); }
    }
    if (!c.send && c.prey && s1 > .5) { const b = c.prey; c.prey = null; if (b === prey) prey = null; b.life = 0; slice({ x: b.x, y: b.y, r: b.r, size: b.w, col: b.col }, Math.atan2(b.y - 96 * S, b.x - x) + 1.4 * c.dir, c.dir); }
    if (c.t >= c.long + c.rest) { if (!c.send) rest = rand(2.6, 6); act = null; }
  }
  // at rest he watches the air: one piece that will come close is followed, and cut when it is 45 pixels away
  function watch(dt) {
    if (act) return; rest -= dt; const cy = 74 * S; if (prey) { const d = Math.hypot(prey.x - x, prey.y - cy); if (d < REACH) flick(prey); else if (prey.life <= 0 || prey.y < 6) let_go(); else { const pull = clamp((x + (prey.x < x ? -36 : 36) - prey.x) * 1.4, -40, 40); prey.vx = near(prey.vx, pull, 2.4, dt); } return; }
    if (rest > 0 || (asking -= dt) > 0) return; asking = .1; let best = null; for (const p of pool(x, cy + 30 * S, work ? 119 : 125)) { const dx = Math.abs(p.x - x), up = p.y - cy; if (up < 30 * S || dx > (work ? 74 : 104) || dx < 12 || p.size < (kind === 'autumn' ? 9 : 2)) continue; if (!best || Math.abs(dx - 36) < best.off) best = { ...p, off: Math.abs(dx - 36) }; }
    if (!best) return; window.TorinParticles.take(best.id); const z = Math.max(best.size, kind === 'autumn' ? 14 : kind === 'winter' ? 5 : 7); prey = fling({ k: 1, cell: CELL[kind], held: true, x: best.x, y: best.y, vx: best.vx, vy: Math.min(-30, best.vy), r: rand(0, 6), spin: rand(-1.6, 1.6), roll: kind === 'winter' ? 0 : 2.2, w: z, h: z, life: 5, g: 0, col: best.col });
  }

  function choose() {
    const b = body.classList.contains('busy'); if (b && !busy) { answered = false; send(); asked = null; } busy = b;
    if (act && act.send) return 'sending'; if (asked) return asked; if (talk.on || line) return 'speaking'; if (busy && !answered) return 'thinking'; return clock - typed < 4 && !busy ? 'typing' : 'idle';
  }
  // the one switch for other code: one of the five states, or 'auto' to follow the app again
  function setState(s) { if (s === 'auto') asked = null; else if (STATES.includes(s)) { if (s === 'sending') { asked = null; if (W) send(); } else asked = s; } else return false; if (!frame) still(); sync(); return true; }

  function step(dt, jump) {
    clock += dt; measure(); if (!shown) return; state = choose(); if (calm.matches) { act = null; bits = []; trail = []; prey = null; if (state === 'sending') state = 'thinking'; }
    const lo = work ? SPAN : Math.max(SPAN, W * .4), hi = W - Math.min(SPAN, EDGE), k = jump ? 99 : dt;
    // where to go: never a jump
    let goal = x; const before = x;
    if (state === 'idle' || state === 'speaking') goal = W - EDGE; else if (state === 'typing') goal = work ? clamp(caret() + 46, lo, hi) : W - EDGE - (body.classList.contains('welcoming') ? 0 : 60);
    if (act && act.send) { const v = out3(clamp((act.t / act.long - .22) / .7, 0, 1)); x = act.x0 + act.go * v; walk = 0; }
    else if (state === 'thinking') { if (x <= lo + 1) way = 1; else if (x >= hi - 1) way = -1; walk = near(walk, way * PATROL * S, 6, k); x = clamp(x + walk * dt, lo, hi); }
    else if (!act) { const d = goal - x; walk = near(walk, clamp(d * 3.4, -280, 280), 10, k); x = jump ? goal : x + walk * dt; if (Math.abs(goal - x) < .4 && Math.abs(walk) < 4) { x = goal; walk = 0; } } else walk = near(walk, 0, 14, k);
    if (state === 'idle' && !jump && !calm.matches && Math.abs(goal - x) < 30) watch(dt); else if (state !== 'idle') { let_go(); rest = Math.max(rest, 1.5); }
    if (act) strike(dt); const cutting = !!act;
    const moving = clamp(Math.abs(walk) / (60 * S), 0, 1), mx = mouse.seen ? mouse.x - left - x : -120, my = mouse.seen ? HIGH - UNDER - (mouse.y - top) - 112 * S : -20;
    if (!cutting) { if (moving > .25) facing = walk < 0 ? 1 : -1; else if (state === 'typing') facing = 1; else if (state === 'idle' && Math.abs(mx) > 40) facing = mx < 0 ? 1 : -1; } // the art looks to the left

    // he really turns around: half a circle, with his body following his eyes
    let gx = clamp(mx / 170, -1, 1) * facing, gy = clamp(my / 130, -1, 1), tilt = 0, face = 'neutral'; turn = near(turn, facing > 0 ? 0 : 1, cutting ? 30 : 11, k);
    if (state === 'typing') { face = 'smile'; gx = -.8; gy = work ? -1 : .9; tilt = work ? .1 : -.05; } else if (state === 'thinking' || cutting) { face = 'serious'; gx = -.5; gy = -.1; } else if (state === 'speaking') { talk.open = mouth(); face = talk.open ? 'speak' : 'neutral'; tilt = Math.sin(clock * 2.3) * .03; } else if (prey) { gx = clamp((prey.x - x) / 60, -1, 1) * facing; gy = .7; face = 'serious'; } else if (busy && answered) face = 'smile';
    look.x = near(look.x, gx, 6, k); look.y = near(look.y, gy, 6, k); look.tilt = near(look.tilt, tilt, 6, k);
    let spinY = 0, swordOut = false, r = 0; if (cutting) { r = arm(act, act.t); swordOut = act.t > act.long * act.up * .5 && act.t < act.long + act.rest * .75; const s = swept(act, act.t), back = clamp((act.t - act.long) / act.rest, 0, 1); spinY = (act.t < act.long * act.up ? ease(act.t / (act.long * act.up)) * .5 : .5 - s * 1.15) * (1 - ease(back)) * (act.send ? 1 : .7); }
    twist = near(twist, spinY, 34, k); const own = .24 + look.x * .2 + Math.sin(breath * .5) * .03 - moving * .22; man.rotation.y = (turn < .5 ? turn * 1.7 : Math.PI - (1 - turn) * 1.7) + own; // the middle of the turn is skipped: seen from the side he would show both his faces
    const front = Math.cos(man.rotation.y) >= 0 ? 1 : -1; for (const m of solid) m.position.z = m.userData.z * front; head.position.z = 5 * front; hand.position.z = 12 * front; ribbon.position.z = 13 * front;

    // walking: two legs in turn, weight going from one to the other
    stride += Math.abs(walk) * dt * .085 / S; const swing = Math.sin(stride) * moving, hop = Math.abs(Math.cos(stride)) * moving * 3.2; breath += dt * 2.1; const air = (Math.sin(breath) * .5 + .5) * (1 - moving);
    lean = near(lean, state === 'typing' ? .075 : state === 'thinking' ? .05 : cutting && act.send ? .13 : moving * .06, 9, k); let armR = HANG + swing * .42 - Math.sin(breath) * .025, armL = .07 - swing * .42 + Math.sin(breath) * .025;
    if (state === 'typing') { armL = .16; armR = -.2 + Math.sin(breath) * .03; } if (state === 'thinking') armL = .1 - swing * .16; if (cutting) { armR = r; armL = .34; }
    for (const l of [part.leg_l, part.leg_r]) { const s = l === part.leg_l ? 1 : -1, wide = cutting ? Math.sin(clamp(act.t / (act.long + act.rest), 0, 1) * Math.PI) * (act.send ? .3 : .13) : 0; l.rotation.z = s * swing * .34 - s * wide; l.position.y = 29 + Math.max(0, s * Math.sin(stride + 1.57)) * moving * 3; }
    man.position.set(x, 0, 0); man.scale.set(S, S * (1 + air * .008), S); const crouch = cutting ? Math.sin(clamp(act.t / act.long, 0, 1) * Math.PI) * (act.send ? 5 : 2) : 0;
    upper.position.y = hop + air * 1.3 - crouch; upper.rotation.set(0, twist, lean); part.arm_r.rotation.z = armR; hand.rotation.z = armR; part.arm_l.rotation.z = armL; part.katana.visible = !swordOut; part.katana_sheath.visible = part.katana_drawn.visible = swordOut; part.katana.rotation.z = part.katana_sheath.rotation.z = -.62 + swing * .05 + drag * .05;
    head.position.x = look.x * 1.5; head.position.y = 97 + look.y * 1 + (talk.open && state === 'speaking' ? .7 : 0); head.rotation.set(-look.y * .16, look.x * .36 - twist * .5, look.tilt - look.y * look.x * .05 - lean * .5); for (const n of FACES) part['head_' + n].visible = n === face;

    // cloth, light and heat
    const speed = clamp((x - before) / Math.max(dt, .004) / 260, -1, 1) * -facing; drag = near(drag, jump ? 0 : -speed, 7, k); u.uTime.value = clock; u.uDrag.value = -drag; u.uWind.value = 1 + moving * .8 + (cutting ? 2 : 0);
    u.uLamp.value.set(mouse.seen ? clamp(mx / 260, -.8, .8) : -.45, mouse.seen ? clamp(.45 + my / 420, .1, .9) : .65, .62).normalize();
    warm = near(warm, state === 'speaking' ? (talk.open ? 1 : .6) : cutting ? .8 : 0, 11, k); heat = near(heat, state === 'thinking' ? .9 + Math.sin(clock * 3.2) * .3 : cutting ? 1.3 : .4 + warm * .35, 8, k); u.uHeat.value = heat; if (state === 'speaking') u.uGlow.value.lerp(vermilion, clamp(9 * k, 0, 1)); else u.uGlow.value.lerp(u.uRim.value, clamp(6 * k, 0, 1)); floorU.uAmount.value = .42 + warm * .85;
    ground.position.set(x, 0, -100); floorU.uDark.value = .62 - hop * .05;

    trail = trail.filter((e) => (e.age += dt) < .17); const n = Math.min(LONG, trail.length); for (let i = 0; i < n; i++) { const e = trail[trail.length - n + i], life = 1 - e.age / .17; blade(e.r, 12, p2); trailP.set([p2[0], p2[1], 0], i * 6); blade(e.r, 71, p2); trailP.set([p2[0], p2[1], 0], i * 6 + 3); trailE.set([0, life, 1, life], i * 4); } trailG.setDrawRange(0, Math.max(0, n - 1) * 6); ribbon.visible = n > 1; if (n > 1) { trailG.attributes.position.needsUpdate = trailG.attributes.aEdge.needsUpdate = true; }
    canvas.classList.toggle('aside', mouse.seen && Math.abs(mx) < 30 * S && my > -118 * S && my < 34 * S && !cutting); // under the mouse he steps back, so the words behind him can be read
    fly(dt);
  }

  // ---------- only while there is something to see ----------
  let frame = 0, last = 0, due = 0, drawn = 0, gone = false, lost = false;
  function draw() { // first his reflection in the edge, then himself
    renderer.clear(); const v = [ribbon.visible, cloud.visible]; for (const m of solid) m.material = m.userData.ghost; ribbon.visible = cloud.visible = false; man.scale.y *= -1; renderer.render(scene, camera);
    man.scale.y *= -1; for (const m of solid) m.material = m.userData.real; [ribbon.visible, cloud.visible] = v; ground.visible = false; renderer.clearDepth(); renderer.render(scene, camera); ground.visible = true; drawn++;
  }
  const wanted = () => !gone && !lost && shown && !document.hidden && !calm.matches && (document.hasFocus() || busy || talk.on || !!act || bits.some((b) => !b.held));
  function loop(t) { frame = requestAnimationFrame(loop); if (t < due - 2) return; due = Math.max(due + STEP, t - STEP); const dt = clamp((t - last) / 1000, .001, .05); last = t; step(dt, false); if (shown) draw(); if (!wanted()) sync(); }
  function sync() { if (!gone && !lost && !frame) { measure(); busy = busy && body.classList.contains('busy'); } if (wanted()) { if (!frame) { last = due = performance.now(); frame = requestAnimationFrame(loop); } } else { if (frame) cancelAnimationFrame(frame); frame = 0; } }
  function still() { if (gone || lost || document.hidden) return; if (calm.matches || (!frame && !drawn)) { step(0, true); if (shown) draw(); } }
  const events = new AbortController(), ev = { signal: events.signal }, note = () => { if (!frame) { measure(); if (body.classList.contains('busy') && !busy && W) step(0, false); still(); } sync(); };
  const seen = new MutationObserver(note), sizes = new ResizeObserver(note);
  window.addEventListener('focus', note, ev); window.addEventListener('blur', sync, ev); document.addEventListener('visibilitychange', note, ev); window.addEventListener('resize', note, ev); window.addEventListener('looked', () => { measure(); if (!frame && shown && !lost) { step(0, true); draw(); } sync(); }, ev); calm.addEventListener('change', note, ev);
  window.addEventListener('pointermove', (e) => { const c = card.getBoundingClientRect(); mouse.x = e.clientX - c.left; mouse.y = e.clientY - c.top; mouse.seen = true; }, { passive: true, ...ev }); document.documentElement.addEventListener('pointerleave', () => { mouse.seen = false; }, ev);
  const typing = () => { typed = clock; asked = null; sync(); }; cmd.addEventListener('input', typing, ev); cmd.addEventListener('pointerdown', typing, ev);
  window.api.on('chat', (m) => { if (m && m.state === 'answer') answered = true; });
  window.addEventListener('reading', (e) => { const d = e.detail; if (d.do === 'word') talk.until = performance.now() + clamp(d.long * 62, 110, 700); else { talk.on = d.do === 'start'; talk.until = 0; talk.open = false; if (ear) ear.sync(); } note(); }, ev);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; canvas.hidden = true; sync(); }, ev); canvas.addEventListener('webglcontextrestored', () => { lost = false; shown = false; W = 0; placed = false; drawn = 0; note(); }, ev);
  function dispose() { if (gone) return; gone = true; if (frame) cancelAnimationFrame(frame); frame = 0; events.abort(); seen.disconnect(); sizes.disconnect(); if (ear) ear.deaf(); for (const b of bin) b.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove(); }
  window.addEventListener('pagehide', dispose, ev);

  // ---------- the switch in Settings, Look ----------
  const box = $('avataron'), saved = () => { try { return localStorage.getItem('torin-avatar') !== '0'; } catch { return true; } }, set = () => { on = box.checked = saved(); body.classList.toggle('hasavatar', on); measure(); note(); };
  box.addEventListener('change', () => { try { localStorage.setItem('torin-avatar', box.checked ? '1' : '0'); } catch {} set(); }, ev); window.addEventListener('storage', set, ev);

  renderer.setSize(8, 8, false); renderer.compile(scene, camera); canvas.hidden = true; card.append(canvas); set(); seen.observe(body, { attributes: true, attributeFilter: ['class', 'data-view'] }); sizes.observe(card); sizes.observe(floor()); still(); sync();
  return { setState, connect, dispose, state: () => ({ state, x: Math.round(x), width: W, running: !!frame, drawn, shown, mouth: talk.open, ear: !!(ear && ear.on()), flying: bits.length, facing, cuts, reflex: !!(act && !act.send), prey: prey ? [Math.round(prey.x), Math.round(prey.y)] : null, act: act ? +act.t.toFixed(3) : null, kind, calls: renderer.info.render.calls, memory: { ...renderer.info.memory } }) };
}

// the floating bar must open at once, so he comes a moment after it
const begin = () => createDockAvatar().then((a) => { window.dockAvatar = a; window.setDockAvatarState = a.setState; }).catch(() => { document.body.classList.remove('hasavatar'); }); // without a graphics card the bar simply stays as it was
if (document.readyState === 'complete') requestIdleCallback(begin, { timeout: 1500 }); else window.addEventListener('load', () => requestIdleCallback(begin, { timeout: 1500 }), { once: true });
