// The weather behind the glass: pixel leaves (autumn), snow (winter), gold flakes (gilded) or glowing bamboo leaves with fireflies (emerald) on one canvas under the panels.
// The floating bar always uses this flat canvas. The full window uses the deep scene in space/scene.js, and comes back to this one if the graphics card cannot draw it.
// It moves only while this window is in front, and not at all when Windows is set to show less motion.
(() => {
  const canvas = document.createElement('canvas'); canvas.id = 'particles'; canvas.setAttribute('aria-hidden', 'true'); card.prepend(canvas);
  const g = canvas.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const rand = (a, b) => a + Math.random() * (b - a), pick = (l) => l[Math.floor(Math.random() * l.length)];
  const FRAMES = 16, FADE = 400, STEP = 1000 / 60;
  let W = 0, H = 0, unit = 2, sets = [], frame = 0, last = 0, due = 0, clock = 0, gust = 0, drawn = 0;

  // ---------- the sprites, drawn once for each colour ----------
  const LEAF = ['....#....', '....#....', '.#.###.#.', '.#######.', '#########', '.#######.', '..#####..', '....#....', '....#....'];
  const BAMBOO = ['....#....', '....#....', '...##....', '...###...', '...###...', '...###...', '....##...', '....#....', '....#....'];
  const FLAKES = [['.##', '###', '##.'], ['##.', '.##'], ['.#.', '###', '.##'], ['###', '.##'], ['.##.', '####', '.##.']];
  const sheet = (w, h, dot) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const col = dot(i, j); if (col) { x.fillStyle = col; x.fillRect(i, j, 1, 1); } } return c; };
  const shade = (col, k) => `color-mix(in srgb, ${col}, ${k < 0 ? 'black' : 'white'} ${Math.abs(k)}%)`;
  // a leaf turning over: every frame is turned a little further and seen from another side
  const leafFrames = (col, art = LEAF) => Array.from({ length: FRAMES }, (_, f) => {
    const a = (f / FRAMES) * Math.PI * 2, flat = .45 + .55 * Math.abs(Math.cos(a)), cos = Math.cos(a), sin = Math.sin(a);
    return sheet(13, 13, (i, j) => { const dx = i - 6, dy = j - 6, x = Math.round((dx * cos + dy * sin) / flat + 4), y = Math.round(-dx * sin + dy * cos + 4); if (!art[y] || art[y][x] !== '#') return null; return x === 4 ? shade(col, -34) : y < 4 && x > 4 ? shade(col, 20) : col; });
  });
  const flakeFrames = (shape, cols) => [cols[3], cols[1], cols[2], cols[0]].map((col, f) => sheet(shape[0].length, shape.length, (i, j) => (shape[j][i] !== '#' ? null : f === 3 && i + j < 2 ? '#fffdf2' : (i + j) % 3 === 2 ? shade(col, -22) : col)));

  // ---------- how each kind looks and moves; sizes are in art pixels, speeds in art pixels a second ----------
  const KINDS = {
    autumn: { many: 24000, make: (cols) => { const looks = cols.map(leafFrames); return () => ({ look: pick(looks), size: pick([1, 1, 1.5]), fall: rand(11, 24), sway: rand(7, 17), turn: rand(2.4, 6) * pick([1, -1]) }); },
      draw(p, x, y) { const im = p.look[((Math.floor(p.age * p.turn + p.start) % FRAMES) + FRAMES) % FRAMES], s = Math.round(13 * unit * p.size); g.drawImage(im, x, y, s, s); } },
    winter: { many: 7600, make: (cols) => () => { const near = pick([1, 1, 1, 2, 2, 3]); return { near, col: cols[near === 1 ? pick([1, 3]) : pick([0, 2])], fall: 9 + near * 9 + rand(0, 6), sway: rand(2, 5) * near, turn: 0 }; },
      draw(p, x, y) { g.fillStyle = p.col; g.fillRect(x, y, p.near * unit, p.near * unit); }, seen: (p) => .4 + p.near * .2 },
    gilded: { many: 15000, make: (cols) => { const looks = FLAKES.map((f) => flakeFrames(f, cols)); return () => ({ look: pick(looks), size: pick([1, 1, 1, 1.5]), fall: rand(6, 14), sway: rand(5, 13), turn: rand(.5, 1.3) }); },
      // a flake is dull from the side and flashes when it faces the light
      draw(p, x, y) { const light = Math.sin((p.age * p.turn + p.start) * 2.4), im = p.look[light > .9 ? 3 : light > .35 ? 2 : light > -.4 ? 1 : 0]; g.drawImage(im, x, y, Math.max(unit, Math.round(im.width * unit * p.size * (.55 + .45 * Math.abs(light)))), Math.round(im.height * unit * p.size)); }, seen: () => .95 },
    emerald: { many: 14000, make: (cols) => { const looks = cols.map((c) => leafFrames(c, BAMBOO)); return () => (Math.random() < .42 ? { fly: pick([1, 1, 1.5]), col: pick(['#e2ff7a', cols[0], cols[2]]), fall: rand(2, 6), sway: rand(12, 26), turn: rand(1.2, 2.6) } : { look: pick(looks), size: pick([1, 1, 1.5]), fall: rand(9, 20), sway: rand(8, 18), turn: rand(1.8, 4.6) * pick([1, -1]) }); },
      // a firefly breathes: a bright middle in two soft squares of light
      draw(p, x, y) {
        if (!p.fly) return KINDS.autumn.draw(p, x, y); const a = g.globalAlpha, light = .25 + .75 * Math.max(0, Math.sin(p.age * p.turn + p.start)) ** 2, u = unit * p.fly, box = (r, k) => { g.globalAlpha = a * light * k; g.fillRect(Math.round(x - r * u), Math.round(y - r * u), Math.round(r * 2 * u), Math.round(r * 2 * u)); };
        g.fillStyle = p.col; box(3.5, .1); box(2, .22); box(1, 1); g.globalAlpha = a;
      } },
  };
  function fill(kind) {
    const css = getComputedStyle(document.documentElement), cols = [1, 2, 3, 4].map((n) => css.getPropertyValue('--fall' + n).trim()), k = KINDS[kind], make = k.make(cols);
    const list = Array.from({ length: Math.min(260, Math.max(12, Math.round((W / unit) * (H / unit) * 4 / k.many))) }, () => ({ ...make(), x: Math.random(), y: rand(-30, H / unit), start: rand(0, 60), age: 0 }));
    return { kind, list, show: 0, going: false };
  }

  function step(dt) {
    clock += dt; gust = Math.max(0, gust - dt / 2.2); const wind = 3 + Math.sin(clock * .23) * 4 + gust * 95, wide = W / unit, high = H / unit;
    for (const s of sets) {
      s.show = Math.min(1, Math.max(0, s.show + (s.going ? -dt : dt) * (1000 / FADE)));
      for (const p of s.list) { p.age += dt * (1 + gust); p.y += p.fall * dt * (1 + gust * 1.6); p.x += (wind * (p.fall / 20) * dt) / wide; if (p.y > high + 8) { p.y = -30; p.x = Math.random(); } if (p.x > 1.04) p.x -= 1.08; }
    }
    sets = sets.filter((s) => !s.going || s.show > 0);
  }
  function draw() {
    g.clearRect(0, 0, W, H); g.imageSmoothingEnabled = false;
    for (const s of sets) { const k = KINDS[s.kind]; for (const p of s.list) { g.globalAlpha = s.show * (k.seen ? k.seen(p) : 1); k.draw(p, Math.round(p.x * W + Math.sin(p.age * .9 + p.start) * p.sway * unit), Math.round(p.y * unit)); } }
    g.globalAlpha = 1; drawn++;
  }
  function loop(t) {
    frame = requestAnimationFrame(loop); if (t < due - 2) return; // 60 pictures a second at most, also on faster screens
    due = Math.max(due + STEP, t - STEP); const dt = Math.min(.05, (t - last) / 1000); last = t; step(dt); draw(); if (!sets.length) sync();
  }

  // ---------- only while someone is looking ----------
  const wanted = () => sets.length > 0 && !calm.matches && !document.hidden && document.hasFocus() && !body.classList.contains('mini') && !body.classList.contains('oncall');
  function sync() {
    if (wanted()) { if (!frame) { last = due = performance.now(); frame = requestAnimationFrame(loop); } return; }
    if (frame) { cancelAnimationFrame(frame); frame = 0; }
    sets = sets.filter((s) => !s.going); for (const s of sets) s.show = 1; if (calm.matches) g.clearRect(0, 0, W, H); else if (!document.hidden) draw(); // at rest: one still picture
  }
  function size() {
    const r = window.devicePixelRatio || 1, w = Math.round(card.clientWidth * r), h = Math.round(card.clientHeight * r); if (!w || !h || (w === W && h === H)) return;
    const more = w * h > W * H * 1.25 || w * h < W * H * .75; W = canvas.width = w; H = canvas.height = h; unit = Math.max(1, Math.round(2 * r));
    if (more) sets = sets.filter((s) => !s.going).map((s) => ({ ...fill(s.kind), show: s.show })); if (!frame) sync();
  }
  new ResizeObserver(size).observe(card); size();
  window.addEventListener('focus', sync); window.addEventListener('blur', sync); document.addEventListener('visibilitychange', sync); calm.addEventListener('change', sync);
  new MutationObserver(sync).observe(body, { attributes: true, attributeFilter: ['class'] });

  const flat = {
    set(kind) { if (sets.some((s) => s.kind === kind && !s.going)) return; for (const s of sets) s.going = true; if (KINDS[kind]) sets.push(fill(kind)); if (!sets.length) g.clearRect(0, 0, W, H); sync(); },
    gust() { gust = 1; }, // a new conversation starts with a gust of wind
    state: () => ({ kind: (sets.find((s) => !s.going) || {}).kind || '', count: sets.reduce((n, s) => n + s.list.length, 0), running: !!frame, drawn }),
  };

  // ---------- which of the two draws. A bar is see-through and must open at once, so it never loads the deep scene ----------
  let want = '', live = work ? null : flat;
  window.particles = { set(kind) { want = kind; if (live) live.set(kind); }, gust() { if (live) live.gust(); }, state: () => (live || flat).state() };
  const use = (next) => { if (live && live !== next && live === flat) flat.set(''); live = next; live.set(want); };
  if (body.dataset.look) window.particles.set(LOOKS[body.dataset.look] || ''); // the theme can arrive before this file has loaded
  if (work) import('./space/scene.js').then((m) => { const deep = m.createSpace({ body, card, status: statusEl, mic: $('mic'), voice: () => (window.voiceLevel ? window.voiceLevel() : 0), music: () => (window.audioLevels ? window.audioLevels() : null), onChat: (fn) => window.api.on('chat', fn), onLost: () => use(flat), onBack: () => use(deep) }); use(deep); }).catch(() => use(flat));
})();
