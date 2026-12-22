// Leaves, snow and gold leaf in real depth. Every kind is one InstancedMesh (one draw call); the graphics card moves every piece,
// so thousands of them cost the processor nothing.
import { InstancedMesh, InstancedBufferAttribute, PlaneGeometry, ShaderMaterial, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, DoubleSide, DataTexture, NearestFilter, Matrix4, Color, Vector3, LinearSRGBColorSpace } from '../vendor/three.module.js';

export const NEAR = 4.6, FAR = -24; // how close to and how far from the camera pieces fall
const rand = (a, b) => a + Math.random() * (b - a), pick = (l) => l[Math.floor(Math.random() * l.length)];

// ---------- the pixel art: '.' nothing, 1 dark, 2 plain, 3 light. Each kind has its shapes side by side in one small texture ----------
const SHAPES = {
  autumn: [
    ['....1....', '....1....', '.3.313.2.', '.3331222.', '333312222', '.3331222.', '..23122..', '....1....', '....1....'],
    ['.........', '3..313..2', '33.313.22', '.3331222.', '..33122..', '.3331222.', '32..1..22', '....1....', '....1....'],
    ['....3....', '...313...', '...313...', '..33122..', '..33122..', '..33122..', '...312...', '....1....', '....1....'],
  ],
  winter: [['3'], ['33', '32'], ['.3.', '333', '.2.']],
  gilded: [['.33', '332', '21.'], ['33.', '.21'], ['.3.', '332', '.21'], ['.33.', '3322', '.21.']],
};
const CELL = 9;
function atlas(shapes) {
  const w = CELL * shapes.length, data = new Uint8Array(w * CELL * 4);
  shapes.forEach((s, n) => { const k = s.length === s[0].length && CELL % s.length === 0 ? CELL / s.length : Math.floor(CELL / Math.max(s.length, s[0].length)), ox = Math.floor((CELL - s[0].length * k) / 2), oy = Math.floor((CELL - s.length * k) / 2);
    for (let y = 0; y < s.length * k; y++) for (let x = 0; x < s[0].length * k; x++) { const v = Number(s[Math.floor(y / k)][Math.floor(x / k)]) || 0; if (!v) continue; const i = ((CELL - 1 - oy - y) * w + n * CELL + ox + x) * 4; data[i] = data[i + 1] = data[i + 2] = [0, 150, 205, 255][v]; data[i + 3] = 255; } });
  const t = new DataTexture(data, w, CELL); t.magFilter = t.minFilter = NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
}

// ---------- how each kind falls. Sizes and speeds are in scene units; the window is about eight units high where the gate stands ----------
const KINDS = {
  autumn: { many: 2000, deep: 1.9, mode: 0, piece: () => ({ cell: pick([0, 0, 1, 2]), size: rand(.17, .27), fall: rand(.32, .75), sway: rand(.12, .42), turn: rand(.5, 1.7) * pick([1, -1]) }) },
  winter: { many: 2800, deep: 1, mode: 1, piece: () => { const n = pick([0, 0, 0, 1, 1, 2]); return { cell: n, size: [.026, .052, .08][n] * rand(.9, 1.1), fall: .34 + n * .2 + rand(0, .22), sway: rand(.1, .3), turn: 0 }; } },
  gilded: { many: 1500, deep: 1, mode: 2, piece: () => ({ cell: pick([0, 1, 2, 3]), size: rand(.06, .13), fall: rand(.16, .42), sway: rand(.12, .36), turn: rand(.6, 1.9) * pick([1, -1]) }) },
};

const vertexShader = `
  attribute vec4 aMove; attribute vec4 aSpin; attribute float aCell;
  uniform float uTime, uFall, uDrift, uTan, uCam, uAspect, uCells, uMode, uSway; uniform vec3 uLamp;
  varying vec2 vUv; varying vec3 vColor; varying float vDepth, vShade, vGlint;
  vec3 turn(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
  void main() {
    vec3 home = instanceMatrix[3].xyz; float size = length(instanceMatrix[0].xyz), z = home.z;
    float high = uTan * (uCam - z) * 1.18 + 0.3, across = high * uAspect;
    vec3 at = vec3(mod(home.x * 2.0 * across + uDrift * (0.5 + aMove.x), 2.0 * across) - across, high - mod(home.y * 2.0 * high + uFall * aMove.x, 2.0 * high), z);
    float a = aSpin.w + uTime * aMove.z; // tumbling; the sway is tied to it, so a leaf slides the way it leans
    at.x += sin(uTime * 0.9 * (0.6 + aMove.x) + aSpin.w) * aMove.y * uSway; at.y += cos(uTime * 1.8 * (0.6 + aMove.x) + aSpin.w * 2.0) * aMove.y * 0.18;
    at.z += sin(a * 0.5) * aMove.y;
    vec3 local = vec3(position.xy * size, 0.0), n = vec3(0.0, 0.0, 1.0);
    if (uMode != 1.0) { local = turn(local, aSpin.xyz, a); n = turn(n, aSpin.xyz, a); }
    vec3 eye = normalize(cameraPosition - at), lamp = normalize(uLamp - at); if (dot(n, eye) < 0.0) n = -n;
    vShade = 0.84 + 0.3 * abs(dot(n, lamp));
    vGlint = pow(max(dot(n, normalize(lamp + eye)), 0.0), 34.0);
    vDepth = smoothstep(${FAR.toFixed(1)}, ${NEAR.toFixed(1)}, z);
    vColor = instanceColor; vUv = vec2((uv.x + aCell) / uCells, uv.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(at + local, 1.0);
  }`;
const fragmentShader = `
  precision highp float;
  uniform sampler2D uArt; uniform float uShow, uMode; uniform vec3 uFog, uShine;
  varying vec2 vUv; varying vec3 vColor; varying float vDepth, vShade, vGlint;
  void main() {
    vec4 art = texture2D(uArt, vUv); if (art.a < 0.5) discard;
    vec3 col = vColor * art.r;
    if (uMode == 1.0) col *= 1.0; else col *= vShade;
    if (uMode == 2.0) col = mix(col * 0.8, uShine, clamp(vGlint * 1.5, 0.0, 1.0)); // gold is dull from the side and flashes when it faces the lamp
    else if (uMode == 0.0) col += uShine * vGlint * 0.16;
    col = mix(uFog, col, 0.5 + 0.5 * smoothstep(0.05, 0.6, vDepth)); // far pieces sink into the mist
    float a = uShow * mix(0.4, 1.0, smoothstep(0.0, 0.6, vDepth)) * (1.0 - 0.14 * smoothstep(0.9, 1.0, vDepth)); // the very near ones are softer, as if out of focus
    gl_FragColor = vec4(col * a, a);
  }`;

// tint: the four colours of the theme; which piece gets which one never changes
export function createWeather(kind) {
  const k = KINDS[kind], art = atlas(SHAPES[kind]);
  const u = { uTime: { value: 0 }, uFall: { value: 0 }, uDrift: { value: 0 }, uTan: { value: 1 }, uCam: { value: 10 }, uAspect: { value: 1 }, uSway: { value: 1 }, uCells: { value: SHAPES[kind].length }, uMode: { value: k.mode }, uLamp: { value: new Vector3(3, 4, 6) }, uArt: { value: art }, uShow: { value: 0 }, uFog: { value: new Color() }, uShine: { value: new Color().setHex(0xfff6d8, LinearSRGBColorSpace) } };
  const geometry = new PlaneGeometry(1, 1), n = k.many;
  const material = new ShaderMaterial({ uniforms: u, vertexShader, fragmentShader, transparent: true, depthTest: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
  const mesh = new InstancedMesh(geometry, material, n), m = new Matrix4(), col = new Color(), axis = new Vector3();
  const move = new Float32Array(n * 4), spin = new Float32Array(n * 4), cell = new Float32Array(n);
  const list = Array.from({ length: n }, () => ({ ...k.piece(), z: FAR + (NEAR - FAR) * Math.pow(Math.random(), k.deep) })).sort((a, b) => a.z - b.z); // the farthest is drawn first
  list.forEach((p, i) => {
    m.makeScale(p.size, p.size, p.size).setPosition(Math.random(), Math.random(), p.z); mesh.setMatrixAt(i, m);
    p.tint = Math.floor(Math.random() * 4); p.light = rand(.88, 1.06); mesh.setColorAt(i, col.setScalar(1));
    move.set([p.fall, p.sway, p.turn, 0], i * 4); axis.set(rand(-1, 1), rand(-1, 1), rand(-.35, .35)).normalize(); spin.set([axis.x, axis.y, axis.z, rand(0, 6.283)], i * 4); cell[i] = p.cell;
  });
  geometry.setAttribute('aMove', new InstancedBufferAttribute(move, 4)); geometry.setAttribute('aSpin', new InstancedBufferAttribute(spin, 4)); geometry.setAttribute('aCell', new InstancedBufferAttribute(cell, 1));
  mesh.frustumCulled = false; mesh.renderOrder = 3;
  let tints = []; function tint(colours) { tints = colours.map((c) => new Color().setStyle(c, LinearSRGBColorSpace)); list.forEach((p, i) => mesh.setColorAt(i, col.copy(tints[p.tint]).multiplyScalar(p.light))); mesh.instanceColor.needsUpdate = true; }
  // the graphics card moves the pieces, so where one is on the screen is worked out here with the same sums as in the shader above. Far ones are too small to matter
  const spot = new Vector3(), wrap = (a, b) => a - b * Math.floor(a / b), hex = [1, 1, 1, 1];
  function near(x, y, r, camera, W, H, pace, out) {
    const v = (n) => u[n].value;
    for (let i = 0; i < n; i++) {
      const p = list[i]; if (p.z < -7) continue; const high = v('uTan') * (v('uCam') - p.z) * 1.18 + .3, across = high * v('uAspect'), hx = mesh.instanceMatrix.array[i * 16 + 12], hy = mesh.instanceMatrix.array[i * 16 + 13], w = spin[i * 4 + 3], a = w + v('uTime') * p.turn;
      spot.set(wrap(hx * 2 * across + v('uDrift') * (.5 + p.fall), 2 * across) - across + Math.sin(v('uTime') * .9 * (.6 + p.fall) + w) * p.sway * v('uSway'), high - wrap(hy * 2 * high + v('uFall') * p.fall, 2 * high) + Math.cos(v('uTime') * 1.8 * (.6 + p.fall) + w * 2) * p.sway * .18, p.z + Math.sin(a * .5) * p.sway);
      const unit = H / (2 * v('uTan') * Math.max(.5, v('uCam') - spot.z)); spot.project(camera); const px = (spot.x * .5 + .5) * W, py = (.5 - spot.y * .5) * H; if ((px - x) ** 2 + (py - y) ** 2 > r * r) continue;
      out.push({ id: i, x: px, y: py, vx: .1 * (.5 + p.fall) * unit, vy: p.fall * pace * unit, size: p.size * unit, colour: tints[p.tint] || hex, kind });
    }
    return out;
  }
  // a piece that was cut starts again above the window
  function take(i) { const p = list[i], high = u.uTan.value * (u.uCam.value - p.z) * 1.18 + .3, m16 = mesh.instanceMatrix; m16.array[i * 16 + 12] = Math.random(); m16.array[i * 16 + 13] = wrap(-u.uFall.value * p.fall / (2 * high), 1); m16.addUpdateRange(i * 16, 16); m16.needsUpdate = true; }
  return { kind, mesh, u, tint, near, take, count: n, leaving: true, dispose() { mesh.dispose(); geometry.dispose(); material.dispose(); art.dispose(); } };
}
