// Faster writing: made only from the known model and the known download, reached only with its key, and never in the way when it fails.
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const crypto = require('crypto'); const { EventEmitter } = require('events');
const { createFast } = require('../src/fast'); const { FAST } = require('../src/catalog');
const sum = (b) => crypto.createHash('sha256').update(b).digest('hex'), MODEL = Buffer.from('HEADxxBODY'), EXTRA = Buffer.from('MORE'), WHOLE = Buffer.from('HEAD!BODYMORE'), ASK = { model: 'm:1', messages: [] };
function rig({ extra = EXTRA, status = 206, model = MODEL, health = true, answer = 200, on = true, dies = false, free = 1e12 } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'torin-fast-')), dir = path.join(root, 'fast'), models = path.join(root, 'models'), program = path.join(root, 'program'), eyes = Buffer.from('eyes'), runs = [], sent = [], binned = [];
  fs.mkdirSync(path.join(models, 'blobs'), { recursive: true }); fs.mkdirSync(path.join(program, 'cuda_v13'), { recursive: true });
  fs.writeFileSync(path.join(models, 'blobs', 'sha256-' + sum(MODEL)), model); fs.writeFileSync(path.join(models, 'blobs', 'sha256-' + sum(eyes)), eyes); fs.writeFileSync(path.join(program, 'llama-server.exe'), 'x'); fs.writeFileSync(path.join(program, 'cuda_v13', 'ggml-cuda.dll'), 'x');
  const recipe = { ...FAST, id: 'm:1', bytes: WHOLE.length, sum: sum(WHOLE), model: { sum: sum(MODEL), bytes: MODEL.length }, eyes: { sum: sum(eyes), bytes: eyes.length }, extra: { url: 'https://example.com/big', at: 100, bytes: EXTRA.length, sum: sum(EXTRA) }, steps: [[0, 4], '21', [6, 10]] };
  const state = { on, health, answer }, web = async (u, o = {}) => { sent.push({ u, o }); if (u.includes('example.com')) return new Response(extra, { status }); if (u.endsWith('/health')) { if (!state.health) throw new Error('no'); return new Response('ok'); } if (u === FAST.from) return new Response('usual'); if (state.answer === 'broken') throw new Error('gone'); return Response.json({ choices: [{ message: { content: 'ready' } }] }, { status: state.answer }); };
  const f = createFast({ dir, recipe, places: { program, models }, on: () => state.on, trash: async (x) => { binned.push(x); fs.rmSync(x); }, free: async () => free, patience: 500, fetchImpl: web, run: (exe, args, opt) => { const c = new EventEmitter(); c.kill = () => { c.killed = true; c.emit('exit'); }; runs.push({ exe, args, opt, c }); if (dies) setImmediate(() => c.emit('exit', 1)); return c; } });
  const ask = (body = ASK, more = {}) => f.route(FAST.from, { method: 'POST', headers: { authorization: 'Bearer none' }, body: JSON.stringify(body), ...more }, web);
  return { f, dir, runs, sent, state, binned, ask, last: () => sent[sent.length - 1], files: () => (fs.existsSync(dir) ? fs.readdirSync(dir) : []) };
}
test('it is put together from the model and one ranged download, checked, tested, then used with a key on this PC only', async () => {
  const r = rig(); assert.deepStrictEqual(r.f.look(), { can: true, on: true, made: false, bytes: 4, disk: 13 }); assert.deepStrictEqual(await r.f.start(), { ok: true });
  assert.strictEqual(r.sent[0].o.headers.range, 'bytes=100-103'); assert.ok(fs.readFileSync(path.join(r.dir, FAST.file)).equals(WHOLE)); assert.deepStrictEqual(r.files(), [FAST.file], 'nothing half done stays');
  const { args, opt } = r.runs[0], key = opt.env.LLAMA_API_KEY; assert.ok(/^[a-f0-9]{48}$/.test(key) && !args.includes(key) && args[args.indexOf('--host') + 1] === '127.0.0.1' && args.includes('--no-slots') && args.includes('--no-webui') && args.includes('--offline') && !opt.shell);
  await r.ask(); assert.match(r.last().u, /^http:\/\/127\.0\.0\.1:\d{5}\/v1\/chat\/completions$/); assert.strictEqual(r.last().o.headers.authorization, 'Bearer ' + key); await r.ask(); assert.strictEqual(r.runs.length, 1, 'started once');
  r.sent.length = 0; await r.f.start(); assert.ok(!r.sent.some((s) => /example/.test(s.u)), 'what is there is not fetched again');
  r.f.stop(); assert.ok(r.runs[0].c.killed); await r.ask(); assert.strictEqual(r.runs.length, 2, 'and it comes back when it is needed');
});
test('other models, other addresses and the switch off leave everything as it was', async () => {
  const r = rig(); await r.f.start(); await r.ask({ ...ASK, model: 'm:2' }); assert.strictEqual(r.last().u, FAST.from); await r.f.route('https://example.org/v1/chat/completions', { body: JSON.stringify(ASK) }, async (u) => assert.strictEqual(u, 'https://example.org/v1/chat/completions'));
  r.state.on = false; await r.ask(); assert.strictEqual(r.last().u, FAST.from); assert.strictEqual(r.last().o.headers.authorization, 'Bearer none', 'its key goes nowhere else');
});
test('when it refuses, breaks or does not start, the usual way answers, and it is left alone for a while', async () => {
  const a = rig(); await a.f.start(); a.state.answer = 500; assert.strictEqual(await (await a.ask()).text(), 'usual');
  const b = rig(); await b.f.start(); b.state.answer = 'broken'; assert.strictEqual(await (await b.ask()).text(), 'usual'); assert.ok(b.runs[0].c.killed); await b.ask(); assert.strictEqual(b.runs.length, 1);
  const c = rig(); await c.f.start(); c.f.stop(); c.state.health = false; assert.strictEqual(await (await c.ask()).text(), 'usual'); assert.ok(c.runs[1].c.killed); await c.ask(); assert.strictEqual(c.runs.length, 2);
  const d = rig(); await d.f.start(); fs.rmSync(path.join(d.dir, FAST.file)); d.f.stop(); assert.strictEqual(await (await d.ask()).text(), 'usual');
  const e = rig(); await e.f.start(); const ctl = new AbortController(); ctl.abort(); await assert.rejects(e.f.route(FAST.from, { body: JSON.stringify(ASK), signal: ctl.signal }, async (_u, o) => { o.signal.throwIfAborted(); }), 'a stopped question stays stopped');
});
test('a changed model, a wrong or refused download, a full drive and a card that cannot do it change nothing', async () => {
  for (const [o, why] of [[{ extra: Buffer.from('MORX') }, /not the file it should be/], [{ extra: Buffer.from('MORE!') }, /not the file it should be/], [{ status: 200 }, /did not start/], [{ model: Buffer.from('HEADxxBODX') }, /not the one this was made for/], [{ free: 1e9 }, /free space/]]) { const r = rig(o); assert.match((await r.f.start()).error, why); assert.deepStrictEqual(r.files(), []); assert.strictEqual(r.runs.length, 0); }
  const r = rig({ dies: true, health: false }); assert.match((await r.f.start()).error, /test did not work/); const m = rig({ model: Buffer.from('short') }); assert.strictEqual(m.f.look().can, false); assert.match((await m.f.start()).error, /not found/);
});
test('off: the program ends and the file goes to the Recycle Bin', async () => { const r = rig(); await r.f.start(); assert.deepStrictEqual(await r.f.remove(), { ok: true }); assert.ok(r.runs[0].c.killed); assert.deepStrictEqual(r.binned, [path.join(r.dir, FAST.file)]); });
test('the real recipe adds up and comes from fixed places', () => {
  const n = FAST.steps.reduce((t, s) => t + (typeof s === 'string' ? s.length / 2 : s[1] - s[0]), 0) + FAST.extra.bytes; assert.strictEqual(n, FAST.bytes); assert.ok(/^https:\/\/huggingface\.co\/unsloth\/[\w.-]+\/resolve\/[a-f0-9]{40}\//.test(FAST.extra.url)); for (const s of [FAST.sum, FAST.model.sum, FAST.eyes.sum, FAST.extra.sum]) assert.match(s, /^[a-f0-9]{64}$/);
});
