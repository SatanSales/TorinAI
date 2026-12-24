// The first minutes with TorinAI when things go wrong: no connection, a silent server, a broken answer, an unreadable key, a damaged settings file.
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { createGemini, describeFailure } = require('../src/gemini'); const { createStore } = require('../src/store'); const { createKeyStore } = require('../src/keystore'); const { tidyKey } = require('../src/providers');
const line = (t) => 'data: ' + JSON.stringify({ choices: [{ delta: { content: t } }] }) + '\n\n', enc = new TextEncoder();
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'torin-fr-'));
const flip = (b) => Buffer.from(Buffer.from(b).map((c) => c ^ 0x5a));
const safe = { isEncryptionAvailable: () => true, encryptString: (s) => flip('mine:' + s), decryptString: (b) => { const t = flip(b).toString(); if (!t.startsWith('mine:')) throw new Error('not yours'); return t.slice(5); } };
const bot = (fetchImpl, over = {}) => { const seen = []; const g = createGemini({ getKey: () => 'made-up-key', getService: () => ({ id: 'groq', model: 'm-x', ...over.service }), emit: (m) => seen.push(m), retryDelays: [], fetchImpl, ...over }); return { g, seen, last: () => seen[seen.length - 1] }; };
// an answer that starts and then goes wrong: how = 'drop' (connection lost) or 'silent' (nothing more ever comes)
const half = (how) => async (_u, o) => new Response(new ReadableStream({ start(c) { c.enqueue(enc.encode(line('The first half'))); if (how === 'drop') setTimeout(() => c.error(new Error('gone')), 20); o.signal.addEventListener('abort', () => { try { c.error(new Error('aborted')); } catch {} }); } }), { status: 200 });

test('a connection lost halfway keeps the words that already came, says so, and the chat can go on', async () => {
  const b = bot(half('drop')); await b.g.ask('q'); const l = b.last();
  assert.strictEqual(l.state, 'done'); assert.strictEqual(l.text, 'The first half'); assert.strictEqual(l.lost, true); assert.strictEqual(b.g.isBusy(), false); assert.strictEqual(b.g.historyLength(), 2);
});
test('an error in the middle of an answer is not passed off as a complete answer', async () => {
  const b = bot(async () => new Response(line('Half') + 'data: {"error":{"message":"overloaded"}}\n\n')); await b.g.ask('q'); assert.strictEqual(b.last().text, 'Half'); assert.strictEqual(b.last().lost, true);
});
test('a server that goes silent does not leave "Thinking" on the screen for ever', async () => {
  let b = bot((_u, o) => new Promise((_r, no) => o.signal.addEventListener('abort', () => no(new Error('aborted')))), { quiet: 60 }); await b.g.ask('q');
  assert.strictEqual(b.last().kind, 'network'); assert.match(b.last().text, /did not answer in time/); assert.strictEqual(b.g.isBusy(), false); assert.strictEqual(b.g.historyLength(), 0);
  b = bot(half('silent'), { quiet: 60 }); await b.g.ask('q'); assert.strictEqual(b.last().lost, true); assert.ok(!b.last().stopped);
});
test('a slow answer that keeps moving is never cut off', async () => {
  const b = bot(async () => new Response(new ReadableStream({ async start(c) { for (let i = 0; i < 8; i++) { await new Promise((r) => setTimeout(r, 40)); c.enqueue(enc.encode(line(i + ' '))); } c.close(); } })), { quiet: 150 }); await b.g.ask('q');
  assert.strictEqual(b.last().text, '0 1 2 3 4 5 6 7 '); assert.ok(!b.last().lost);
});
test('a key saved without a connection has no model yet: the first message finds one', async () => {
  const picked = [], asked = []; const b = bot(async (u, o) => { if (o.method === 'GET') return new Response('{"data":[{"id":"whisper-1"},{"id":"openai/gpt-oss-120b"}]}'); asked.push(JSON.parse(o.body).model); return new Response(line('hi')); }, { service: { model: '' }, onModel: (id, m) => picked.push([id, m]) });
  await b.g.ask('q'); assert.strictEqual(b.last().text, 'hi'); assert.deepStrictEqual(asked, ['openai/gpt-oss-120b']); assert.deepStrictEqual(picked, [['groq', 'openai/gpt-oss-120b']]);
  const none = bot(async () => new Response('{"data":[]}'), { service: { model: '' } }); await none.g.ask('q'); assert.strictEqual(none.last().kind, 'model'); assert.strictEqual(none.g.isBusy(), false);
  const off = bot(async () => { throw new Error('offline'); }, { service: { model: '' } }); await off.g.ask('q'); assert.strictEqual(off.last().kind, 'network'); assert.strictEqual(off.g.isBusy(), false);
});
test('Stop works while a model is being looked for', async () => {
  const b = bot((_u, o) => new Promise((_r, no) => o.signal.addEventListener('abort', () => no(new Error('aborted')))), { service: { model: '' } }); const p = b.g.ask('q'); setTimeout(() => b.g.cancel(), 20); await p;
  assert.strictEqual(b.last().state, 'done'); assert.strictEqual(b.last().stopped, true); assert.strictEqual(b.g.isBusy(), false);
});
test('a long chat that outgrows a key is asked again with only the newest words', async () => {
  const sizes = []; const b = bot(async (_u, o) => { const m = JSON.parse(o.body).messages; sizes.push(m.length); return m.length > 5 ? new Response('{"error":{"message":"Request too large for model: tokens per minute (TPM): Limit 8000"}}', { status: 413 }) : new Response(line('ok')); });
  for (let i = 0; i < 6; i++) await b.g.ask('q' + i); assert.ok(b.seen.every((m) => m.state !== 'error')); assert.deepStrictEqual(sizes, [2, 4, 6, 2, 4, 6, 2, 4]);
  const one = bot(async () => new Response('{"error":{"message":"maximum context length is 8192 tokens"}}', { status: 400 })); await one.g.ask('q'); assert.strictEqual(one.last().kind, 'long'); assert.strictEqual(one.g.historyLength(), 0);
});
test('failures are explained by their real cause', () => {
  const say = (s, msg) => describeFailure(s, JSON.stringify({ error: { message: msg } })).kind;
  assert.strictEqual(say(400, 'User location is not supported for the API use.'), 'model'); assert.strictEqual(say(403, 'Country, region, or territory not supported'), 'model');
  assert.strictEqual(say(400, 'The model `x` has been decommissioned and is no longer supported.'), 'model'); assert.strictEqual(say(400, 'Model Not Exist'), 'model');
  assert.strictEqual(say(429, 'Quota exceeded for metric: free_tier_requests, limit: 0, model: x'), 'model'); assert.strictEqual(say(429, 'Quota exceeded, limit: 20, model: x'), 'quota');
  assert.strictEqual(say(400, 'API key expired. Please renew the API key.'), 'key'); assert.strictEqual(say(400, 'Invalid value at contents'), 'bad'); assert.strictEqual(say(529, 'Overloaded'), 'busy');
});
test('a typed address where nothing answers says so, instead of blaming the internet', async () => {
  const no = async () => { throw new Error('refused'); }; const b = bot(no, { service: { id: 'custom', url: 'http://localhost:1/v1', model: 'm-x' } }); await b.g.ask('q'); assert.match(b.last().text, /address/); assert.match((await b.g.checkKey('k', 'custom', 'http://localhost:1/v1')).error, /address/);
});
test('a key Windows can no longer unlock counts as no key, and is reported', () => {
  const d = tmp(), s = createStore(d); let k = createKeyStore({ store: s, safe }); k.save('gsk_' + 'a1'.repeat(20), 'groq'); assert.strictEqual(k.has('groq'), true); assert.deepStrictEqual(k.locked(), []);
  s.set({ keyring: { groq: Buffer.from('from another account').toString('base64') } }); k = createKeyStore({ store: s, safe });
  assert.strictEqual(k.has('groq'), false); assert.strictEqual(k.get('groq'), null); assert.deepStrictEqual(k.locked(), ['groq']); k.save('gsk_' + 'b2'.repeat(20), 'groq'); assert.strictEqual(k.has('groq'), true); assert.deepStrictEqual(k.locked(), []);
});
test('settings: a damaged file is set aside and the last good copy is used, so keys are not lost', () => {
  const d = tmp(), f = path.join(d, 'settings.json'); let s = createStore(d); s.set({ keyEnc: 'QUJD', theme: 'dark' }); s.flush(); s.set({ theme: 'light' }); s.flush();
  fs.writeFileSync(f, '{"theme":"li'); s = createStore(d); assert.strictEqual(s.get().keyEnc, 'QUJD'); assert.ok(fs.readdirSync(d).some((n) => /unreadable/.test(n))); assert.ok(!fs.existsSync(f + '.new'));
  fs.writeFileSync(f, ''); s = createStore(d); assert.strictEqual(s.get().keyEnc, 'QUJD');
  fs.writeFileSync(f, 'null'); assert.strictEqual(createStore(d).get().keyEnc, 'QUJD');
});
test('settings: when nothing can be written, the key is kept for this session and TorinAI says so', () => {
  const d = path.join(tmp(), 'x'); fs.writeFileSync(d, 'a file where the folder should be'); const k = createKeyStore({ store: createStore(d), safe });
  assert.deepStrictEqual(k.save('gsk_' + 'a1'.repeat(20), 'groq'), { ok: true, saved: 'session' }); assert.strictEqual(k.has('groq'), true); assert.ok(k.get('groq'));
});
test('a pasted key loses quotes, "Bearer" and invisible letters, and nothing else', () => {
  for (const p of ['"gsk_abc123"', "'gsk_abc123'", ' gsk_abc123\r\n', 'Bearer gsk_abc123', '"Bearer gsk_abc123"', '\u200bgsk_abc123\ufeff', 'GROQ_API_KEY=gsk_abc123', 'export X_KEY="gsk_abc123"']) assert.strictEqual(tidyKey(p), 'gsk_abc123', p);
  for (const p of ['sk-or-v1-a=b', 'gsk_abc 123', 'abc=']) assert.strictEqual(tidyKey(p), p);
});
test('Stop ends an answer at once, also when the connection does not notice it', async () => {
  const b = bot(async () => new Response(new ReadableStream({ start(c) { c.enqueue(enc.encode(line('The first half'))); } }))); const p = b.g.ask('q'); await new Promise((r) => setTimeout(r, 50)); b.g.cancel(); await p;
  assert.strictEqual(b.last().stopped, true); assert.strictEqual(b.last().text, 'The first half'); assert.strictEqual(b.g.isBusy(), false);
});
