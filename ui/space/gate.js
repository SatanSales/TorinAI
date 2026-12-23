// The torii of the start screen: obsidian faces, metal edges, and a small core that hangs between the two beams.
// It stands around the welcome card. While TorinAI thinks, light runs through the edges and the core.
import { Group, Mesh, LineSegments, BoxGeometry, CylinderGeometry, OctahedronGeometry, IcosahedronGeometry, ExtrudeGeometry, EdgesGeometry, Shape, MeshStandardMaterial, LineBasicMaterial, Color, PlaneGeometry, ShaderMaterial, Texture, NearestFilter, LinearFilter, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, Vector4 } from '../vendor/three.module.js';

// the top beam, one wide and one high: it bends up towards both ends
function topBeam() {
  const N = 14, bend = (x) => Math.pow(Math.abs(x) * 2, 2.6) * .85, s = new Shape();
  for (let i = 0; i <= N; i++) { const x = i / N - .5; i ? s.lineTo(x * .975, bend(x)) : s.moveTo(x * .975, bend(x)); }
  for (let i = N; i >= 0; i--) { const x = i / N - .5; s.lineTo(x, bend(x) + 1); }
  s.closePath(); const g = new ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -.5); return g;
}

// A torii that is a picture (gates.js), standing in the same place. Its lanterns and gold light up with the same energy as the edges of the drawn one.
export function createPicture(kind, data, onReady) {
  const map = new Texture(), u = { uMap: { value: map }, uShow: { value: 0 }, uLight: { value: 0 }, uWarm: { value: new Color() }, uClip: { value: new Vector4() } };
  map.magFilter = NearestFilter; map.minFilter = LinearFilter; map.generateMipmaps = false;
  const material = new ShaderMaterial({ uniforms: u, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D uMap; uniform float uShow, uLight; uniform vec3 uWarm; uniform vec4 uClip; varying vec2 vUv;
      void main() {
        vec4 t = texture2D(uMap, vUv); vec2 p = gl_FragCoord.xy; if (t.a < .5 || p.x < uClip.x || p.y < uClip.y || p.x > uClip.z || p.y > uClip.w) discard;
        float lamp = smoothstep(.6, 1., max(t.r, max(t.g, t.b))); vec3 c = t.rgb * (1. + uLight * .3) + uWarm * (lamp * .5 + .06) * uLight;
        gl_FragColor = vec4(min(c, 1.) * uShow, uShow);
      }` });
  const mesh = new Mesh(new PlaneGeometry(1240, 860), material), me = { kind, mesh, u, ready: false, amount: 0, dispose() { mesh.geometry.dispose(); material.dispose(); map.dispose(); } };
  mesh.visible = false; mesh.renderOrder = 1; const image = new Image(); image.onload = () => { map.image = image; map.needsUpdate = true; me.ready = true; onReady(); }; image.src = data;
  return me;
}

export function createGate() {
  const group = new Group(), rim = { value: new Color() }, rimAmount = { value: 1 }, bin = [];
  const stone = new MeshStandardMaterial({ color: 0x1b1418, metalness: .5, roughness: .28, flatShading: true, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  stone.onBeforeCompile = (s) => { // light that catches the outline of every face turned away from you
    s.uniforms.uRim = rim; s.uniforms.uRimAmount = rimAmount;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform float uRimAmount;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uRim * uRimAmount * pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.2);');
  };
  const edge = new LineBasicMaterial({ transparent: true }), shellLine = new LineBasicMaterial({ transparent: true });
  const gem = new MeshStandardMaterial({ color: 0x1a1214, metalness: .5, roughness: .18, flatShading: true, transparent: true, emissiveIntensity: .6 });
  bin.push(stone, edge, shellLine, gem);
  const part = (geometry, turn = 30) => { const lines = new EdgesGeometry(geometry, turn), m = new Mesh(geometry, stone), l = new LineSegments(lines, edge); m.renderOrder = 1; l.renderOrder = 2; m.add(l); group.add(m); bin.push(geometry, lines); return m; };
  const post = new CylinderGeometry(.42, .5, 1, 8, 1), box = new BoxGeometry(1, 1, 1);
  const left = part(post), right = part(post), footL = part(box), footR = part(box), lower = part(box), upper = part(box), top = part(topBeam(), 40), wedgeL = part(box), wedgeR = part(box);
  const heart = new Mesh(new OctahedronGeometry(1, 0), gem), shell = new LineSegments(new EdgesGeometry(new IcosahedronGeometry(1, 0)), shellLine), core = new Group();
  heart.renderOrder = 1; shell.renderOrder = 2; core.add(heart, shell); group.add(core); bin.push(heart.geometry, shell.geometry);

  const set = (m, x, y, z, sx, sy, sz) => { m.position.set(x, y, z); m.scale.set(sx, sy, sz); };
  return {
    group, core, stone, edge, gem, shellLine, rim, rimAmount,
    // half: from the middle to a post; high: from the foot to the top; t: how thick a post is. The group's origin is the middle of the foot
    shape(half, high, t) {
      const beam = high - t * 1.9, low = high - t * 4.3;
      for (const [p, foot, wedge, s] of [[left, footL, wedgeL, -1], [right, footR, wedgeR, 1]]) { set(p, s * half, beam / 2, 0, t, beam, t); set(foot, s * half, t * .2, 0, t * 1.5, t * .5, t * 1.5); set(wedge, s * (half + t * .95), low + t * .02, 0, t * .5, t * .34, t * .5); }
      set(lower, 0, low, 0, half * 2 + t * 3.1, t * .62, t * .55); set(upper, 0, beam + t * .2, 0, half * 2 + t * 3.7, t * .5, t * .9); set(top, 0, beam + t * .47, 0, half * 2 + t * 5, t * .62, t * 1.25);
      core.position.set(0, (low + beam) / 2 + t * .12, 0); core.scale.setScalar(t * .7);
    },
    dispose() { for (const x of bin) x.dispose(); },
  };
}
