// The air of the scene, drawn first and over the whole window: slow mist and ribbons of light, a soft light under the mouse,
// a glow behind the gate, and darker corners. It is see-through, so the picture behind it stays the background.
import { Mesh, PlaneGeometry, ShaderMaterial, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, Color, Vector2 } from '../vendor/three.module.js';

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const fragmentShader = `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime, uEnergy, uGate, uMistAmount, uRing, uWave, uTune;
  uniform vec2 uSize, uMouse, uCore;
  uniform vec3 uMist, uRibbon, uGlow, uDark;

  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }

  void main() {
    // blocks of four dots, so the mist belongs to the pixel picture behind it
    vec2 uv = (floor(vUv * uSize / 4.0) + 0.5) * 4.0 / uSize, wide = vec2(uSize.x / uSize.y, 1.0), q = uv * wide;
    float bend = fbm(q * 1.3 + uTime * 0.012);
    float mist = smoothstep(0.42, 0.78, fbm(q * vec2(1.5, 3.2) + vec2(uTime * 0.03, bend * 1.4))) * mix(1.0, 0.18, smoothstep(0.1, 0.85, uv.y)) * uMistAmount;
    float ribbon = smoothstep(0.46, 0.8, fbm(vec2(q.x * 1.1 - uTime * 0.02, uv.y * 3.4 + bend * 1.8))) * smoothstep(0.4, 0.95, uv.y) * (0.2 + uTune * 0.32); // the ribbons swell with the music

    vec2 m = (vUv - uMouse) * wide, c = (vUv - uCore) * wide;
    float mouse = exp(-dot(m, m) * 9.0) * 0.17;
    float core = (exp(-dot(c, c) * 16.0) * 0.34 + exp(-dot(c, c) * 4.0) * 0.16) * uGate * (0.55 + uEnergy * 1.5);
    float r = length((uv - uCore) * wide), a1 = fract(uRing), a2 = fract(uRing + 0.5); // two rings on their way, each faint at both ends of it
    float w1 = (r - a1 * 0.8) * 13.0, w2 = (r - a2 * 0.8) * 13.0, wave = (exp(-w1 * w1) * sin(a1 * 3.1416) + exp(-w2 * w2) * sin(a2 * 3.1416)) * uWave * 0.17;
    float dark = smoothstep(0.42, 1.0, length((vUv - 0.5) * vec2(1.1, 1.2))) * 0.42;

    vec3 col = uDark * dark; float a = dark;
    col = col * (1.0 - mist) + uMist * mist; a = a + mist * (1.0 - a);
    col = col * (1.0 - ribbon) + uRibbon * ribbon; a = a + ribbon * (1.0 - a);
    vec3 light = uGlow * (mouse + core + wave); // light is added, and covers only a little
    col += light; a = min(1.0, a + (mouse + core + wave) * 0.3);
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0 * a;
    gl_FragColor = vec4(max(col, 0.0), a);
  }`;

export function createSky() {
  const u = { uTime: { value: 0 }, uEnergy: { value: 0 }, uGate: { value: 0 }, uMistAmount: { value: .3 }, uRing: { value: 0 }, uWave: { value: 0 }, uTune: { value: 0 }, uSize: { value: new Vector2(1, 1) }, uMouse: { value: new Vector2(.5, .5) }, uCore: { value: new Vector2(.5, .6) }, uMist: { value: new Color() }, uRibbon: { value: new Color() }, uGlow: { value: new Color() }, uDark: { value: new Color() } };
  const material = new ShaderMaterial({ uniforms: u, vertexShader, fragmentShader, transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
  const mesh = new Mesh(new PlaneGeometry(2, 2), material); mesh.frustumCulled = false; mesh.renderOrder = 0;
  return { mesh, u, dispose() { mesh.geometry.dispose(); material.dispose(); } };
}
