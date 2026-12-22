// Keys from different services: recognising them, asking in each service's own format, and keeping them apart. A fake server, made-up keys.
const test = require('node:test'); const assert = require('node:assert'); const http = require('http');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { detect, cleanUrl, readModels, pickModel, byId, PROVIDERS } = require('../src/providers');
const { createGemini } = require('../src/gemini'); const { createStore } = require('../src/store'); const { createKeyStore } = require('../src/keystore');
const x = (n) => 'x1'.repeat(n);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 1)]).toString('base64');
async function server(handler) {
  const hits = []; const s = http.createServer((q, r) => { let b = ''; q.on('data', (c) => (b += c)); q.on('end', () => { const h = { url: q.url, headers: q.headers, body: b ? JSON.parse(b) : null }; hits.push(h); handler(h, r); }); });
  await new Promise((r) => s.listen(0, '127.0.0.1', r)); return { hits, base: 'http://127.0.0.1:' + s.address().port, close: () => { s.closeAllConnections(); s.close(); } };
}
const bot = (base, id, model, over = {}) => { const seen = [], used = []; const g = createGemini({ getKey: () => 'made-up-' + id, getService: () => ({ id, model, url: over.url }), emit: (m) => seen.push(m), usage: { record: (u) => used.push(u), dayLimitHit() {} }, fetchImpl: fetch, base, testBase: true, retryDelays: [] }); return { g, seen, used, last: () => seen[seen.length - 1] }; };

test('keys are recognised by the way they start; look-alikes are asked about, never guessed', () => {
  const cases = { groq: 'gsk_' + x(20), openrouter: 'sk-or-v1-' + x(20), nvidia: 'nvapi-' + x(20), openai: 'sk-proj-' + x(20), anthropic: 'sk-ant-api03-' + x(20), xai: 'xai-' + x(20), deepseek: 'sk-' + 'a1'.repeat(16), cerebras: 'csk-' + x(20), perplexity: 'pplx-' + x(20), fireworks: 'fw_' + x(10), huggingface: 'hf_' + x(17), together: 'tgp_v1_' + x(20), gemini: 'AQ.' + x(20) };
  for (const [id, k] of Object.entries(cases)) assert.strictEqual(detect(k), id, id);
  for (const k of ['sk-' + x(24), x(16), 'hello']) assert.strictEqual(detect(k), null, k);
});
test('the common format: right address, bearer header, pictures, token count, thinking left out', async () => {
  const s = await server((h, r) => { r.writeHead(200, { 'content-type': 'text/event-stream' }); for (const d of [{ choices: [{ delta: { content: '<think>hmm</think>He' } }] }, { choices: [{ delta: { content: 'llo' }, finish_reason: 'stop' }] }, { choices: [], usage: { total_tokens: 42 } }]) r.write('data: ' + JSON.stringify(d) + '\n\n'); r.end('data: [DONE]\n\n'); });
  const b = bot(s.base, 'groq', 'openai/gpt-oss-120b'); await b.g.ask('look', [{ data: PNG }]); await b.g.ask('more'); s.close();
  const h = s.hits[0]; assert.strictEqual(h.url, '/openai/v1/chat/completions'); assert.strictEqual(h.headers.authorization, 'Bearer made-up-groq'); assert.ok(!('tools' in h.body));
  assert.deepStrictEqual(h.body.messages[1].content.map((c) => c.type), ['image_url', 'text']); assert.strictEqual(b.last().text, 'Hello'); assert.strictEqual(b.used[0].tokens, 42);
  assert.deepStrictEqual(s.hits[1].body.messages.map((m) => m.role), ['system', 'user', 'assistant', 'user']);
});
test('the messages format: its own headers, words and token count', async () => {
  const s = await server((h, r) => { r.writeHead(200, { 'content-type': 'text/event-stream' }); for (const d of [{ type: 'message_start', message: { usage: { input_tokens: 10 } } }, { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hi' } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } }]) r.write('event: ' + d.type + '\ndata: ' + JSON.stringify(d) + '\n\n'); r.end(); });
  const b = bot(s.base, 'anthropic', 'some-model'); await b.g.ask('hey', [{ data: PNG }]); s.close(); const h = s.hits[0];
  assert.strictEqual(h.url, '/v1/messages'); assert.strictEqual(h.headers['x-api-key'], 'made-up-anthropic'); assert.ok(h.headers['anthropic-version'] && h.body.system && h.body.max_tokens);
  assert.strictEqual(h.body.messages[0].content[0].source.media_type, 'image/png'); assert.strictEqual(b.last().text, 'Hi'); assert.strictEqual(b.used[0].tokens, 15);
});
test('a service that refuses the extras is asked again plainly; no credit and no-pictures are explained', async () => {
  let n = 0; let s = await server((h, r) => { if (h.body.stream_options) { n++; r.writeHead(422); return r.end('{"detail":"Extra inputs are not permitted: stream_options"}'); } r.writeHead(200); r.end('data: {"choices":[{"delta":{"content":"ok"}}]}\n\n'); });
  let b = bot(s.base, 'mistral', 'm-x'); await b.g.ask('q'); s.close(); assert.strictEqual(n, 1); assert.strictEqual(b.last().text, 'ok');
  s = await server((h, r) => { r.writeHead(429); r.end('{"error":{"code":"insufficient_quota"}}'); }); b = bot(s.base, 'openai', 'm-x'); await b.g.ask('q'); s.close(); assert.strictEqual(b.last().kind, 'credit');
  s = await server((h, r) => { r.writeHead(404); r.end('{"error":{"message":"No endpoints found that support image input"}}'); }); b = bot(s.base, 'openrouter', 'm-x'); await b.g.ask('q', [{ data: PNG }]); s.close(); assert.match(b.last().text, /cannot read pictures/);
});
test('checking keys: wrong is refused, and a service with an open model list is asked a real question', async () => {
  const s = await server((h, r) => { if (h.url.endsWith('/models')) { r.writeHead(200); return r.end('{"data":[{"id":"nvidia/nemotron-3-super"},{"id":"nvidia/embed-qa"}]}'); } r.writeHead(h.headers.authorization === 'Bearer good-key-1' ? 200 : 403); r.end('{}'); });
  const { g } = bot(s.base, 'nvidia', 'm'); assert.strictEqual((await g.checkKey('bad-key-11', 'nvidia')).ok, false); assert.deepStrictEqual(await g.checkKey('good-key-1', 'nvidia'), { ok: true });
  assert.deepStrictEqual(await g.listModels('good-key-1', 'nvidia'), ['nvidia/nemotron-3-super']); s.close();
});
test('models: only chat ones, a sensible first choice', () => {
  const ids = readModels({ data: [{ id: 'whisper-1' }, { id: 'gpt-4.1-mini', created: 1 }, { id: 'gpt-5-mini', created: 2 }, { id: 'text-embedding-3' }, { id: 'gpt-5', created: 3 }, { id: '../x' }] });
  assert.deepStrictEqual(ids, ['gpt-5', 'gpt-5-mini', 'gpt-4.1-mini']); assert.strictEqual(pickModel(byId('openai'), ids), 'gpt-5-mini'); assert.strictEqual(pickModel(byId('openrouter'), []), 'openrouter/free');
});
test('typed addresses: https, or this PC; nothing sneaky', () => {
  assert.strictEqual(cleanUrl('https://ai.example.com/v1/chat/completions'), 'https://ai.example.com/v1'); assert.strictEqual(cleanUrl('http://localhost:1234/v1/'), 'http://localhost:1234/v1');
  for (const bad of ['http://example.com/v1', 'ftp://x', 'javascript:alert(1)', 'https://user:pw@example.com', 'https://example.com/?a=1', 'nonsense']) assert.strictEqual(cleanUrl(bad), '', bad);
});
test('keys are kept apart, encrypted, and the first version\'s key still works', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'torin-pk-')); const flip = (b) => Buffer.from(Buffer.from(b).map((c) => c ^ 0x5a));
  const safe = { isEncryptionAvailable: () => true, encryptString: (s) => flip(s), decryptString: (b) => flip(b).toString() };
  const old = 'AQ.' + 'o'.repeat(40); fs.writeFileSync(path.join(d, 'settings.json'), JSON.stringify({ keyEnc: flip(old).toString('base64'), model: 'gemini-flash-latest' }));
  const ks = createKeyStore({ store: createStore(d), safe }); assert.strictEqual(ks.get('gemini'), old); const other = 'gsk_' + x(20); assert.strictEqual(ks.save(other, 'groq').ok, true);
  const again = createKeyStore({ store: createStore(d), safe }); assert.strictEqual(again.get('groq'), other); assert.strictEqual(again.get('gemini'), old);
  assert.ok(!fs.readFileSync(path.join(d, 'settings.json'), 'utf8').includes(other)); again.remove('groq'); assert.strictEqual(again.has('groq'), false); assert.strictEqual(again.has('gemini'), true);
  assert.ok(PROVIDERS.length >= 16);
});
