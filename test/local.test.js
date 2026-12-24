// Models on this PC: what the hardware script says becomes three honest suggestions, and the chosen one is asked without any key, only on this PC.
const test = require('node:test'); const assert = require('node:assert');
const http = require('http');
const { readHardware, recommend, budget } = require('../src/recommend');
const { MODELS, cardOf } = require('../src/catalog');
const { readModels, byId, question, okModel } = require('../src/providers');
const { createKeyStore } = require('../src/keystore');
const { createModels } = require('../src/models');
const { createGemini } = require('../src/gemini');

const G = 2 ** 30;
const pc = (ram, vram, name = 'NVIDIA GeForce RTX 4070', over = {}) => readHardware({ cpu: 'x', ramTotal: ram * G, ramFree: ram * 0.7 * G, ramSpeed: 5600, sticks: 2, diskFree: 500 * G, gpus: vram ? [{ name, vram: vram * G }] : [], ...over });
const picks = (h) => recommend(h).models;

test('every listed model passes the model name filter, so it shows up in Settings', () => {
  assert.deepStrictEqual(readModels({ data: MODELS.map((m) => ({ id: m.id })) }).sort(), MODELS.map((m) => m.id).sort());
  for (const m of MODELS) assert.ok(okModel(m.id) && m.bytes > 1e9 && m.repo.includes('/'), m.id);
});

test('three different suggestions, the first the fastest, the last the most capable', () => {
  for (const h of [pc(32, 12), pc(64, 24, 'NVIDIA GeForce RTX 4090'), pc(16, 8, 'NVIDIA GeForce RTX 4060'), pc(16, 0)]) {
    const l = picks(h), q = (x) => MODELS.find((m) => m.id === x.id).q, low = (x) => Number(x.speed.split(' ')[0]);
    assert.deepStrictEqual(l.map((x) => x.rank), ['Fastest', 'Best balance', 'Most capable']); assert.strictEqual(new Set(l.map((x) => x.id)).size, 3);
    assert.ok(low(l[0]) >= low(l[1]) && low(l[1]) >= low(l[2]), l.map((x) => x.speed).join()); assert.ok(q(l[2]) >= q(l[0]) && q(l[2]) >= q(l[1]));
  }
});

test('on any PC the one called fastest is the fastest shown, and none is called more capable than it is', () => {
  const q = (x) => MODELS.find((m) => m.id === x.id).q, low = (x) => Number(x.speed.split(' ')[0]), order = ['Fastest', 'Best balance', 'Most capable'];
  for (const ram of [4, 6, 8, 12, 16, 32, 64]) for (const free of [0.3, 0.6, 0.9]) for (const vram of [0, 4, 6, 8, 12, 16, 24, 48]) for (const name of ['NVIDIA GeForce RTX 5090', 'AMD Radeon RX 6600']) {
    const l = picks(pc(ram, vram, name, { ramFree: ram * free * G })); if (!l.length) continue;
    const at = `${ram} ${free} ${vram} ${name}: ${l.map((x) => x.rank + ' ' + x.id).join(', ')}`;
    assert.strictEqual(l[0].rank, 'Fastest', at); assert.ok(l.every((x) => low(x) <= low(l[0]) && q(x) >= q(l[0])), at);
    assert.deepStrictEqual(l.map((x) => order.indexOf(x.rank)), l.map((x) => order.indexOf(x.rank)).sort(), at); if (l.length === 3) assert.ok(q(l[2]) >= q(l[1]), at);
  }
});

test('nothing is suggested that does not fit what is free, and a PC without room gets no suggestion', () => {
  const h = pc(32, 12), b = budget(h);
  for (const x of picks(h)) assert.ok(x.vram <= b.vram + 0.1 && x.ram <= b.ram + 1.1, x.id);
  assert.ok(b.vram < h.gpus[0].vram, 'not all of the graphics memory is counted');
  assert.deepStrictEqual(picks(pc(4, 0)), []); assert.deepStrictEqual(picks(pc(32, 12, undefined, { diskFree: 3 * G })), []);
  assert.strictEqual(readHardware({ error: 'no' }), null);
});

test('a small built-in graphics chip is not counted, and two cards are noticed', () => {
  assert.strictEqual(cardOf('AMD Radeon(TM) Graphics').own, false); assert.strictEqual(cardOf('Intel(R) UHD Graphics 770').own, false);
  assert.ok(picks(pc(16, 8, 'Intel(R) UHD Graphics 770')).every((x) => x.vram === 0));
  const two = readHardware({ ramTotal: 32 * G, gpus: [{ name: 'NVIDIA GeForce RTX 3060', vram: 12 * G }, { name: 'NVIDIA GeForce RTX 3060', vram: 12 * G }] }); assert.ok(two.many);
});

const fakeStore = (data) => ({ get: () => data, set: (p) => Object.assign(data, p), flush: () => true });

test('no key for a model on this PC: it counts as set up once a model is chosen, and no key can be saved for it', () => {
  const data = {}, k = createKeyStore({ store: fakeStore(data), safe: null });
  assert.ok(!k.has('local') && k.get('local') === null); assert.strictEqual(k.save('something-long', 'local').ok, false);
  data.models = { local: MODELS[0].id }; assert.ok(k.has('local') && k.get('local'));
  k.remove('local'); assert.ok(!k.has('local'));
});

test('the chat goes to the program on this PC, and says so plainly when it is not there', async () => {
  const hits = [];
  const srv = http.createServer((req, res) => { let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => { hits.push({ url: req.url, body: JSON.parse(body) }); res.writeHead(hits.length > 1 ? 404 : 200, { 'content-type': 'text/event-stream' }); res.end(hits.length > 1 ? 'model not found' : 'data: ' + JSON.stringify({ choices: [{ delta: { content: 'hello' } }] }) + '\n\ndata: [DONE]\n\n'); }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const events = [], service = () => ({ id: 'local', url: '', model: 'qwen3.5:4b-q4_K_M' });
  const chat = createGemini({ getKey: () => 'this-pc-no-key', getService: service, emit: (m) => events.push(m), fetchImpl: fetch, base: 'http://127.0.0.1:' + srv.address().port, testBase: true });
  await chat.ask('hi'); assert.strictEqual(hits[0].url, '/v1/chat/completions'); assert.strictEqual(hits[0].body.reasoning_effort, 'none'); assert.strictEqual(events.at(-1).text, 'hello');
  await chat.ask('again'); assert.ok(/not on this PC yet/.test(events.at(-1).text));
  await new Promise((r) => srv.close(r));
  const gone = createGemini({ getKey: () => 'x', getService: service, emit: (m) => events.push(m), fetchImpl: () => Promise.reject(new Error('refused')) });
  await gone.ask('hi'); assert.ok(/on this PC did not answer/.test(events.at(-1).text));
});

test('a model on this PC costs nothing, and the chat is kept within its context', () => {
  const m = createModels({ store: fakeStore({}) });
  assert.strictEqual(m.cost('local', MODELS[0].id, 100, 100), 0); assert.ok(m.room('local', MODELS[0].id) < 60000);
  const q = question(byId('groq'), 'https://x', { model: 'm', system: 's', history: [] }); assert.ok(!('reasoning_effort' in q.body), 'online services are asked as before');
});

test('on this PC the model thinks for tasks, never in chat, where the answer levels do that work', () => {
  const { question, toolQuestion, byId } = require('../src/providers'), p = byId('local');
  const ask = (text) => question(p, 'http://127.0.0.1:11434/v1', { model: 'm', system: 's', history: [{ role: 'user', parts: [{ text }] }] }).body.reasoning_effort;
  assert.strictEqual(ask('give me a dinner idea'), 'none'); assert.strictEqual(ask('think hard: give me a dinner idea'), 'none');
  assert.ok(!('reasoning_effort' in toolQuestion(p, 'http://127.0.0.1:11434/v1', { model: 'm', system: 's', turns: [{ role: 'user', text: 't' }], tools: [] }).body));
});
