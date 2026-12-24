// One-button setup: only the named files, only with their known fingerprints, put in place only when whole.
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const crypto = require('crypto');
const { createSetup } = require('../src/setup'); const { MODELS, SETUP } = require('../src/catalog');
const ID = MODELS[0].id, DATA = Buffer.from('speech model'), sum = (b) => crypto.createHash('sha256').update(b).digest('hex');
function rig({ data = DATA, models = [], program = true, free, test = async () => true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'torin-set-')), urls = [], here = () => fs.existsSync(path.join(dir, 'a.bin')), l = [...models];
  const s = createSetup({ dir, free: free && (async () => free), parts: [{ for: 'speech', file: 'a.bin', bytes: DATA.length, sum: sum(DATA), url: 'https://example.com/a.bin', to: '' }], speech: { check: async () => { if (!here()) throw new Error('x'); }, test }, voice: { check: async () => {}, sound: async () => Buffer.from('x') },
    fetchImpl: async (u, o) => { urls.push(u.replace(/.*11434/, '') + (o.body ? ' ' + o.body : '')); if (u.includes('11434') && !program) throw new Error('no'); if (u.endsWith('/tags')) return Response.json({ models: l.map((name) => ({ name })) }); if (u.endsWith('/pull')) { l.push(ID); return new Response('{"status":"x","digest":"d","completed":5}\n{"status":"success"}\n'); } if (u.endsWith('/create')) return Response.json({}); return new Response(data); } });
  return { s, dir, urls, here };
}
test('it says what is missing and how big it is, gets it, sets the context and tests it', async () => {
  const r = rig(), p = await r.s.look(ID); assert.deepStrictEqual(p.need.map((x) => x.what), ['model', 'speech']); assert.strictEqual(p.bytes, MODELS[0].bytes + DATA.length); assert.ok(!r.here());
  assert.deepStrictEqual(await r.s.start(ID), { ok: true, id: ID }); assert.ok(r.here()); assert.ok(r.urls.some((u) => u.startsWith('/api/create') && u.includes('"num_ctx":16384'))); assert.deepStrictEqual(fs.readdirSync(r.dir), ['a.bin'], 'nothing half done stays');
  r.urls.length = 0; await r.s.start(ID); assert.ok(!r.urls.some((u) => /example|pull/.test(u)), 'what is there is not fetched again');
});
test('a changed or longer file, a missing program and a full drive all stop it before anything is used', async () => {
  for (const data of [Buffer.from('speech modeX'), Buffer.from('speech model and more')]) { const r = rig({ data, models: [ID] }); assert.match((await r.s.start(ID)).error, /not the file it should be/); assert.deepStrictEqual(fs.readdirSync(r.dir), []); }
  const n = rig({ program: false }); assert.strictEqual((await n.s.start(ID)).program, false); assert.ok(!n.urls.some((u) => /example/.test(u))); assert.match((await rig({ free: 1e9 }).s.start(ID)).error, /free space/); assert.ok((await rig().s.start('some/other')).error);
  for (const p of SETUP) assert.ok(/^https:\/\/(github\.com|huggingface\.co)\//.test(p.url) && /^[a-f0-9]{64}$/.test(p.sum) && p.bytes > 0);
});
test('a PC without the Visual C++ runtime finds out before the big download, and is told where to get it', async () => {
  const r = rig({ test: async () => { throw Object.assign(new Error('The speech program needs a part.'), { runtime: true }); } }), a = await r.s.start(ID); assert.strictEqual(a.runtime, true); assert.ok(!r.urls.some((u) => /pull/.test(u))); assert.ok(r.here(), 'what was downloaded is kept');
  assert.match(require('../src/catalog').linkOf('local|windows'), /^https:\/\/aka\.ms\/vs\//);
});
