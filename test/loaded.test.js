// The voice that stays loaded, in a process of its own (loaded.js, speaker.js). A made-up process here; the real one: electron.exe test/harness/loaded.js <out.json>
const test = require('node:test'), assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), { EventEmitter } = require('events');
const { createLoaded } = require('../src/loaded'); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// how: what the process does with a message; made: every process that was started
function world(how = {}) {
  const made = []; const fork = () => { const p = new EventEmitter(); p.got = []; p.dead = false; p.kill = () => { if (p.dead) return; p.dead = true; setImmediate(() => p.emit('exit', 0)); };
    p.postMessage = (m) => { p.got.push(m); setTimeout(() => { if (p.dead) return; const act = how.act ? how.act(m, p, made.length) : ''; if (act === 'crash') { p.dead = true; p.emit('exit', 5); } else if (act !== 'silent') p.emit('message', m.open ? { ready: true } : act === 'error' ? { id: m.id, error: 'x' } : { id: m.id, data: Buffer.from(m.parts.join('|')) }); }, how.ms || 1); }; made.push(p); return p; };
  return { made, fork };
}
test('it is loaded once, speaks in order, and goes after a quiet time', async () => {
  const w = world(), l = createLoaded({ launch: w.fork, quiet: 60 }); const r = await Promise.all([l.say(['one'], 3), l.say(['two'], 18), l.say(['three'], 3)]);
  assert.deepStrictEqual(r.map(String), ['one', 'two', 'three']); assert.strictEqual(w.made.length, 1); assert.deepStrictEqual(w.made[0].got.map((m) => (m.open ? 'open' : m.parts[0] + m.sid)), ['open', 'one3', 'two18', 'three3']);
  await wait(30); assert.ok(!w.made[0].dead); await l.say(['four'], 3); await wait(40); assert.ok(!w.made[0].dead, 'speaking starts the time again'); await wait(60); assert.ok(w.made[0].dead, 'the memory is given back'); assert.strictEqual(String(await l.say(['five'], 3)), 'five'); assert.strictEqual(w.made.length, 2); l.stop();
});
test('a stop is there at once, the sentence is thrown away, and the next one is not mixed up with it', async () => {
  const w = world({ ms: 40 }), l = createLoaded({ launch: w.fork }); await l.warm(); const c = new AbortController(), t = Date.now(), a = l.say(['old'], 3, c.signal); setTimeout(() => c.abort(), 5); await assert.rejects(a, /Stopped/); assert.ok(Date.now() - t < 35, 'at once'); assert.strictEqual(String(await l.say(['new'], 3)), 'new');
  const d = new AbortController(); d.abort(); await assert.rejects(l.say(['x'], 3, d.signal), /Stopped/); assert.ok(!w.made[0].got.some((m) => m.parts && m.parts[0] === 'x'), 'not even asked'); l.stop();
});
test('a crash, an error or no answer ends only that sentence; after two in a row it is not tried again until the next start', async () => {
  for (const kind of ['crash', 'silent', 'error']) {
    let n = 0; const w = world({ act: (m) => (m.open ? '' : ++n === 1 ? kind : '') }), l = createLoaded({ launch: w.fork, patience: 40 }); await assert.rejects(l.say(['a'], 3)); assert.strictEqual(String(await l.say(['b'], 3)), 'b', kind); l.stop();
    const v = world({ act: () => kind }), k = createLoaded({ launch: v.fork, patience: 30 }); if (kind !== 'error') { for (let i = 0; i < 2; i++) await assert.rejects(k.say(['a'], 3)); const made = v.made.length; await assert.rejects(k.say(['a'], 3), /not available/); assert.strictEqual(v.made.length, made, kind); }
  }
  const x = createLoaded({ launch: () => { throw new Error('refused'); } }); await assert.rejects(x.say(['a'], 3)); await x.warm(); x.stop();
});
test('the engine that comes with TorinAI is the known one', { skip: !process.env.CI && !fs.existsSync(path.join(__dirname, '..', 'node_modules', 'sherpa-onnx-win-x64')) && 'the package is not installed' }, () => {
  const { VOICE } = require('../src/catalog'), at = path.join(__dirname, '..', 'node_modules', 'sherpa-onnx-win-x64'); for (const [n, want] of Object.entries(VOICE.loaded)) assert.strictEqual(crypto.createHash('sha256').update(fs.readFileSync(path.join(at, n))).digest('hex'), want, n);
  assert.strictEqual(VOICE.loaded['onnxruntime.dll'], VOICE.files['bin/onnxruntime.dll'], 'the same engine as the separate program');
});
test('say: the loaded voice gets the sounds; when it fails today\'s program says the sentence; changed files are not loaded', async () => {
  const sum = (x) => crypto.createHash('sha256').update(x).digest('hex'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'torin-ld-')), v = path.join(dir, 'v'), pkg = path.join(dir, 'pkg'); fs.mkdirSync(path.join(v, 'model'), { recursive: true }); fs.mkdirSync(pkg); fs.writeFileSync(path.join(v, 'e.exe'), 'x'); fs.writeFileSync(path.join(pkg, 'a.node'), 'n'); const LIST = 'open ˈ O p ᵊ n\nthe ð i\nbox b ˈ ɑ k s\n'; fs.writeFileSync(path.join(v, 'model', 'lexicon-us-en.txt'), LIST);
  let ran = 0, fail = false; const asked = [], run = (exe, args, o) => { ran++; const b = Buffer.alloc(24); b.write('data', 12); b.writeUInt32LE(4, 16); fs.writeFileSync(path.join(o.cwd, args.find((a) => /output-filename/.test(a)).split('=')[1]), b); const p = new EventEmitter(); setImmediate(() => p.emit('close', 0)); return p; };
  const loaded = { warm: async () => { asked.push('warm'); }, stop() {}, say: async (parts, sid, signal) => { asked.push([parts, sid]); if (signal && signal.aborted) throw new Error('Stopped.'); if (fail) throw new Error('crash'); return Buffer.from('loaded'); } };
  const about = { folder: ['v'], exe: 'e.exe', list: 'model/lexicon-us-en.txt', files: { 'e.exe': sum('x'), 'model/lexicon-us-en.txt': sum(LIST) }, loaded: { 'a.node': sum('n') }, speakers: { heart: 3, puck: 18 }, args: (at) => ['--kokoro-lexicon=' + at('model/lexicon-us-en.txt')] }, make = () => require('../src/say').createSay({ dir, run, about, loaded, place: () => pkg });
  let s = make(); s.warm(); await wait(60); assert.deepStrictEqual(asked.splice(0), ['warm']); assert.strictEqual(String(await s.sound('Opened the box, open-box!', null, 'puck')), 'loaded'); assert.deepStrictEqual(asked.splice(0), [[['ˈOpᵊnd ði bˈɑks, ˈOpᵊn bˈɑks!'], 18]]); assert.strictEqual(ran, 0);
  fail = true; assert.strictEqual((await s.sound('Open.')).length, 4); assert.strictEqual(ran, 1, 'the program took over'); const c = new AbortController(); c.abort(); await assert.rejects(s.sound('Open.', c.signal), /Stopped/); assert.strictEqual(ran, 1, 'a stop is not a failure');
  fail = false; asked.length = 0; fs.writeFileSync(path.join(pkg, 'a.node'), 'changed'); s = make(); await s.sound('Open.'); assert.deepStrictEqual([asked.length, ran], [0, 2], 'changed: never loaded'); s = require('../src/say').createSay({ dir, run, about, loaded, place: () => { throw new Error('not there'); } }); await s.sound('Open.'); assert.deepStrictEqual([asked.length, ran], [0, 3]);
  const long = require('../src/sounds').createSounds((w) => (w === 'open' ? 'ˈ O p ᵊ n' : '')).speech('open '.repeat(300) + 'open.'); assert.ok(long.length > 3 && long.every((x) => x.length <= 400)); assert.strictEqual(long.join(' ').split('ˈOpᵊn').length, 302, 'nothing lost in the cutting');
});
