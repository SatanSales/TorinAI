// The utilities when something is wrong: files that are gone, locked, damaged or huge, a busy clipboard, helpers that cannot start, windows that vanish.
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const Module = require('module');
const { textPdf } = require('./harness/samples'); const pdf = require('../src/pdf'); const { createFiles } = require('../src/files'); const { createClips } = require('../src/clips'); const { createLayouts } = require('../src/layouts'); const { createNowPlaying } = require('../src/nowplaying');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'torin-hd-'));
const make = (over = {}) => { let next = []; const f = createFiles({ choose: async () => next, chooseFolder: async () => null, helper: { ask: async () => ({}), stop() {} }, picture: {}, showInFolder() {}, ...over }); return { f, pick: async (kind, l) => { next = l; return (await f.run('pick', { kind })).files; } }; };
const locked = () => Buffer.from(textPdf([['x']]).toString('latin1').replace(/trailer\s*<</, 'trailer\n<</Encrypt <</Filter /Standard /V 1 /R 2>> '), 'latin1');

test('one file that is gone, locked or damaged is named, and the good ones still open', async () => {
  const d = tmp(), w = (n, b) => { fs.writeFileSync(path.join(d, n), b); return path.join(d, n); }; const l = await make().pick('pdf', [w('good.pdf', textPdf([['a'], ['b']])), path.join(d, 'gone.pdf'), w('locked.pdf', locked()), w('empty.pdf', ''), w('cut.pdf', textPdf([['a']]).subarray(0, 90))]);
  assert.strictEqual(l[0].pages, 2); assert.match(l[1].error, /in use, moved/); assert.match(l[2].error, /password/); assert.match(l[3].error, /damaged/); assert.match(l[4].error, /damaged/); assert.ok(!JSON.stringify(l).includes(d.replace(/\\/g, '\\\\')), 'no paths');
});
test('a file over the limit says so, without being read', async () => {
  const p = path.join(tmp(), 'huge.pdf'), h = fs.openSync(p, 'w'); fs.ftruncateSync(h, 301 * 1024 * 1024); fs.closeSync(h); const [x] = await make().pick('pdf', [p]); assert.match(x.error, /too big \(300 MB/); fs.unlinkSync(p);
});
test('a file deleted after it was chosen gives a message, not a crash', async () => {
  const p = path.join(tmp(), 'a.pdf'); fs.writeFileSync(p, textPdf([['a']])); const { f, pick } = make(), [x] = await pick('any', [p]); fs.unlinkSync(p); for (const op of ['bytes', 'squeeze', 'words', 'hidden', 'inspect']) assert.match((await f.run(op, { id: x.id })).error, /in use, moved/, op);
  assert.match((await f.run('join', { pages: [[x.id, 0, 0]] })).error, /in use, moved/);
});
test('shrinking a PDF lets the rest of TorinAI go on in between', async () => {
  const W = 40, d = pdf.open(pdf.fromPictures(Array.from({ length: 12 }, () => ({ jpeg: Buffer.alloc(30000, 1), w: W, h: W })))); let ticks = 0; const t = setInterval(() => ticks++, 1);
  const out = await pdf.squeeze(d, () => { const e = Date.now() + 25; while (Date.now() < e); return { jpeg: Buffer.alloc(900, 2), w: W, h: W }; }); clearInterval(t); assert.ok(ticks > 4, 'ticks ' + ticks); assert.strictEqual(pdf.open(out).pages, 12);
});
test('a clipboard that another program holds gives a plain message', async () => {
  const c = createClips({ dir: tmp(), safe: { isEncryptionAvailable: () => false }, picture: {}, on: () => true, setting: () => undefined, board: { look: async () => { throw new Error('busy'); }, html: async () => '', put: async () => { throw new Error('OpenClipboard failed 0x800401D0'); } } });
  await c.tick(); await c.run('add', { text: 'hello' }); const [x] = (await c.run('list')).items; assert.match((await c.run('copy', { id: x.id })).error, /Another program/); for (const op of ['copy', 'get', 'pin']) assert.match((await c.run(op, { id: 'gone' })).error, /gone/); c.stop();
});
test('an empty layout, a vanished window and a helper that fails are all reported', async () => {
  const A = { id: 'A', main: true, x: 0, y: 0, w: 1920, t: 1040 }, W = { app: 'notepad', title: 'n', state: 'normal', x: 9, y: 9, w: 500, t: 400, screen: 'A' }; let fail = false; const l = createLayouts({ me: 1, helper: { stop() {}, ask: async (q) => (fail ? { error: 'That took too long.' } : q.op === 'place' ? { done: [false] } : { screens: [A], windows: [{ h: 5, pid: 2, ...W }] }) } });
  assert.match((await l.run('apply', {})).error, /empty/); assert.deepStrictEqual(await l.run('apply', { windows: [W], screens: [A] }), { moved: 0, missing: [], stuck: ['notepad'] }); assert.deepStrictEqual((await l.run('apply', { windows: [], screens: [] })).moved, 0); fail = true; for (const op of ['look', 'back']) assert.match((await l.run(op)).error, /too long/); assert.strictEqual((await l.run('back')).moved, 0);
});
test('a Windows helper that cannot start answers every question instead of hanging', async () => {
  const cp = require('child_process'), real = cp.spawn, file = require.resolve('../src/helper'); delete require.cache[file]; cp.spawn = () => { throw new Error('blocked'); };
  try { const h = require('../src/helper').createHelper('paper'); for (const r of await Promise.all([h.ask({ op: 'page' }), h.ask({ op: 'read' })])) assert.match(r.error, /could not run/); assert.match((await h.ask({})).error, /could not run/); h.stop(); } finally { cp.spawn = real; delete require.cache[file]; }
});
test('the music helper gives up after three quick falls, and the panel is told', async () => {
  const E = require('events'), seen = []; let n = 0; const m = createNowPlaying({ onState: (s) => seen.push(s), start: () => { n++; throw new Error('blocked'); } }); m.on(); assert.deepStrictEqual(seen, [{ off: true }]); m.off(); m.on(); assert.strictEqual(n, 2, 'showing the panel again tries again'); m.off(); assert.ok(E);
});
test('no code hides behind a comment on the same line', () => {
  const root = path.join(__dirname, '..'), bad = []; const walk = (d) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const p = d + '/' + e.name; if (p === 'ui/vendor') continue; if (e.isDirectory()) walk(p); else if (/\.(js|ps1)$/.test(e.name)) fs.readFileSync(path.join(root, p), 'utf8').split('\n').forEach((l, i) => { if (/(^|[^:'"`\/])\/\/ .*\b(if|return|await|for|while)\b ?.*[;{}]\s*$/.test(l) || /(^|[^:'"`\/])\/\/ .*\w\.\w+(\.\w+)*(\(.*\)| = .+);\s*$/.test(l)) bad.push(p + ':' + (i + 1)); }); } };
  for (const d of ['src', 'ui', 'native']) walk(d); assert.deepStrictEqual(bad, []);
});

test('the four pixel themes: every colour name is defined for each, every picture is there, and each can be chosen', () => {
  const rd = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8'), pal = rd('ui/palette.css'), used = new Set(), names = (s) => new Set([...s.matchAll(/--k-([0-9a-f]+):/g)].map((m) => m[1]));
  for (const f of ['ui/theme.css', 'ui/chat.css', 'ui/polish.css', 'ui/desk.js']) for (const m of rd(f).matchAll(/var\(--k-([0-9a-f]+)\)/g)) used.add(m[1]);
  const [first, second] = pal.split(':root:is([data-theme="gilded"]'), autumn = names(first), others = names(second);
  assert.ok(used.size > 100); assert.deepStrictEqual([...used].filter((n) => !autumn.has(n) || !others.has(n)), []);
  for (const m of autumn) assert.ok(pal.includes(`--k-${m}: #${m};`), m);
  for (const m of pal.matchAll(/url\('\.\.\/(assets\/[\w.-]+)'\)/g)) assert.ok(fs.existsSync(path.join(__dirname, '..', m[1])), m[1]);
  const { createStore } = require('../src/store'), d = fs.mkdtempSync(path.join(require('os').tmpdir(), 'torin-')), s = createStore(d);
  for (const t of ['desk', 'gilded', 'winter', 'emerald']) { s.set({ theme: t }); assert.strictEqual(s.get().theme, t); assert.ok(rd('ui/bar.html').includes(`<option value="${t}">`)); }
});
