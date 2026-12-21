// The chat engine against a fake Gemini server on this PC (no real Google, no real key).
const test = require('node:test'); const assert = require('node:assert');
const http = require('http');
const { createGemini, cleanImages, sniff, DEFAULT_MODEL } = require('../src/gemini');

const KEY = 'AIzaSyTESTTESTTESTTESTTESTTESTTESTTESTx0';
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 1)]);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40, 2)]);

function fakeGoogle(handler) {
  const hits = [];
  const srv = http.createServer((req, res) => {
    let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => { const h = { method: req.method, url: req.url, headers: req.headers, body }; hits.push(h); handler(h, res); });
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ srv, hits, base: 'http://127.0.0.1:' + srv.address().port, close: () => new Promise((x) => srv.close(x)) })));
}
const sse = (res, chunks, extra = {}) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); for (const c of chunks) res.write('data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: c }] }, ...extra }] }) + '\r\n\r\n'); res.end(); };
const mk = (g, over = {}) => { const events = []; const api = createGemini({ getKey: () => KEY, emit: (m) => events.push(m), fetchImpl: fetch, base: g.base, testBase: true, ...over }); return { api, events }; };
const last = (ev) => ev[ev.length - 1];

test('a message goes to the model address with the key in a header, never in the web address, and no tools are offered', async () => {
  const g = await fakeGoogle((h, res) => sse(res, ['Hel', 'lo ', 'there']));
  const { api, events } = mk(g); await api.ask('hi there');
  const h = g.hits[0]; await g.close();
  assert.strictEqual(h.method, 'POST'); assert.ok(h.url.startsWith(`/v1beta/models/${DEFAULT_MODEL}:streamGenerateContent?alt=sse`));
  assert.strictEqual(h.headers['x-goog-api-key'], KEY); assert.ok(!h.url.includes('AIza') && !h.url.includes('key='));
  const b = JSON.parse(h.body); assert.ok(!('tools' in b) && !('toolConfig' in b));
  assert.deepStrictEqual(b.contents, [{ role: 'user', parts: [{ text: 'hi there' }] }]);
  assert.ok(/cannot open files, run programs/.test(b.systemInstruction.parts[0].text));
  assert.ok(!h.body.includes(KEY), 'the key is not in the body either');
  const texts = events.filter((e) => e.state === 'answer').map((e) => e.text);
  assert.deepStrictEqual(texts, ['Hel', 'Hello ', 'Hello there']); assert.strictEqual(last(events).state, 'done'); assert.strictEqual(last(events).text, 'Hello there');
});

test('a follow-up carries the conversation; New chat forgets it', async () => {
  let n = 0; const g = await fakeGoogle((h, res) => sse(res, ['answer ' + ++n]));
  const { api } = mk(g); await api.ask('first'); await api.ask('second');
  const b2 = JSON.parse(g.hits[1].body);
  assert.deepStrictEqual(b2.contents.map((c) => [c.role, c.parts[0].text]), [['user', 'first'], ['model', 'answer 1'], ['user', 'second']]);
  api.newChat(); await api.ask('third'); const b3 = JSON.parse(g.hits[2].body); await g.close();
  assert.strictEqual(b3.contents.length, 1);
});

test('pictures: checked by their first bytes, sent as inline data, older ones are dropped from the history', async () => {
  assert.strictEqual(sniff(PNG), 'image/png'); assert.strictEqual(sniff(JPG), 'image/jpeg'); assert.strictEqual(sniff(Buffer.from('<svg onload=alert(1)>')), null);
  assert.strictEqual(sniff(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(8)])), 'image/webp'); assert.strictEqual(sniff(Buffer.from('GIF89a......')), 'image/gif');
  let n = 0; const g = await fakeGoogle((h, res) => sse(res, ['seen ' + ++n]));
  const { api, events } = mk(g);
  await api.ask('what is this', [{ data: PNG.toString('base64'), mime: 'text/html' }]); // the claimed type is ignored
  const p = JSON.parse(g.hits[0].body).contents[0].parts; assert.strictEqual(p[0].inlineData.mimeType, 'image/png'); assert.strictEqual(p[1].text, 'what is this');
  await api.ask('and this', [{ data: JPG.toString('base64') }]); await api.ask('plain 3'); await api.ask('plain 4');
  const old = JSON.parse(g.hits[3].body).contents.filter((c) => c.role === 'user').flatMap((c) => c.parts);
  await g.close();
  assert.ok(!old.some((x) => x.inlineData && x === old[0]), 'the oldest picture is no longer sent');
  assert.strictEqual(old[0].text, '[a picture was shown here]');
  assert.ok(events.filter((e) => e.state === 'done').length === 4);
});

test('bad pictures are refused before anything is sent', () => {
  const big = Buffer.concat([PNG, Buffer.alloc(6 * 1024 * 1024)]).toString('base64');
  assert.throws(() => cleanImages([{ data: Buffer.from('not a picture at all, just text....').toString('base64') }]), /PNG, JPEG, WebP and GIF/);
  assert.throws(() => cleanImages([{ data: big }]), /too big/);
  assert.throws(() => cleanImages(Array(5).fill({ data: PNG.toString('base64') })), /up to 4/);
  assert.throws(() => cleanImages([{ data: 'data:image/png;base64,AAAA' }]), /could not be read/);
  assert.throws(() => cleanImages([{ data: '../../etc/passwd' }]), /could not be read/);
  assert.strictEqual(cleanImages(null).length, 0);
});

test('Google errors become short plain messages that never contain the key', async () => {
  const cases = [
    [400, { error: { message: 'API key not valid. Please pass a valid API key.' } }, 'key'], [403, { error: { message: 'denied' } }, 'key'], [429, { error: { message: 'quota' } }, 'quota'],
    [503, { error: { message: 'overloaded ' + KEY } }, 'busy'], [404, { error: { message: 'no model' } }, 'model'], [400, { error: { message: 'bad input ' + KEY } }, 'bad'],
  ];
  for (const [status, body, kind] of cases) {
    const g = await fakeGoogle((h, res) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); });
    const { api, events } = mk(g); await api.ask('x'); await g.close();
    const e = last(events); assert.strictEqual(e.state, 'error'); assert.strictEqual(e.kind, kind, `status ${status}`); assert.ok(!e.text.includes(KEY) && !e.text.includes('AIza'), 'no key in the message');
    assert.strictEqual(api.historyLength(), 0, 'a failed message does not stay in the history');
  }
});

test('a blocked or empty answer, and an unreachable Google, are explained', async () => {
  let g = await fakeGoogle((h, res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.end('data: ' + JSON.stringify({ promptFeedback: { blockReason: 'SAFETY' } }) + '\n\n'); });
  let r = mk(g); await r.api.ask('x'); await g.close(); assert.strictEqual(last(r.events).kind, 'blocked');
  g = await fakeGoogle((h, res) => res.destroy()); r = mk(g); await r.api.ask('x'); await g.close();
  assert.strictEqual(last(r.events).kind, 'network'); assert.ok(!/AIza/.test(last(r.events).text));
});

test('no key: nothing is sent and the screen is told to ask for one', async () => {
  const g = await fakeGoogle((h, res) => sse(res, ['no']));
  const events = []; const api = createGemini({ getKey: () => null, emit: (m) => events.push(m), fetchImpl: fetch, base: g.base, testBase: true });
  await api.ask('hello'); await g.close();
  assert.strictEqual(g.hits.length, 0); assert.strictEqual(last(events).state, 'no-key');
});

test('Stop ends the answer and keeps the part already received', async () => {
  const g = await fakeGoogle((h, res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write('data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: 'part one' }] } }] }) + '\n\n'); /* never ends */ });
  const { api, events } = mk(g); const p = api.ask('long'); await new Promise((r) => setTimeout(r, 300)); api.cancel(); await p; await g.close(); g.srv.closeAllConnections?.();
  const e = last(events); assert.strictEqual(e.state, 'done'); assert.strictEqual(e.stopped, true); assert.strictEqual(e.text, 'part one');
});

test('thinking parts are not shown, and only one message at a time', async () => {
  const g = await fakeGoogle((h, res) => { res.writeHead(200); res.end('data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: 'secret reasoning', thought: true }, { text: 'Final.' }] }, finishReason: 'STOP' }] }) + '\n\n'); });
  const { api, events } = mk(g); const a = api.ask('one'); await api.ask('two'); await a; await g.close();
  assert.strictEqual(events.find((e) => e.state === 'done').text, 'Final.'); assert.ok(events.some((e) => e.state === 'error' && /Wait for the current/.test(e.text)));
});

test('only the Google address can be used; a redirect to anywhere else is refused', async () => {
  assert.throws(() => createGemini({ getKey: () => KEY, emit() {}, base: 'https://evil.example' }), /refused/);
  assert.throws(() => createGemini({ getKey: () => KEY, emit() {}, base: 'https://generativelanguage.googleapis.com.evil.example' }), /refused/);
  assert.throws(() => createGemini({ getKey: () => KEY, emit() {}, base: 'http://127.0.0.1:1' }), /refused/, 'plain http only with the test switch');
  assert.throws(() => createGemini({ getKey: () => KEY, emit() {}, base: 'http://10.0.0.5', testBase: true }), /refused/, 'the test switch allows only this PC');
  assert.doesNotThrow(() => createGemini({ getKey: () => KEY, emit() {}, base: 'https://generativelanguage.googleapis.com' }));
  const other = await fakeGoogle((h, res) => { res.writeHead(200); res.end('x'); });
  const g = await fakeGoogle((h, res) => { res.writeHead(302, { location: other.base + '/steal' }); res.end(); });
  const { api, events } = mk(g); await api.ask('x'); await g.close(); await other.close();
  assert.strictEqual(other.hits.length, 0, 'the key was not sent on to another address'); assert.strictEqual(last(events).state, 'error');
});

test('checking a key uses a harmless list call and reports plainly', async () => {
  let status = 200; const g = await fakeGoogle((h, res) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(status === 200 ? '{"models":[]}' : '{"error":{"message":"API key not valid"}}'); });
  const { api } = mk(g);
  assert.deepStrictEqual(await api.checkKey(KEY), { ok: true });
  assert.strictEqual(g.hits[0].url, '/v1beta/models?pageSize=1'); assert.strictEqual(g.hits[0].headers['x-goog-api-key'], KEY);
  status = 400; const bad = await api.checkKey(KEY); assert.strictEqual(bad.ok, false); assert.ok(!bad.error.includes(KEY));
  status = 429; assert.strictEqual((await api.checkKey(KEY)).ok, true, 'quota used up is not a bad key');
  await g.close(); const off = await api.checkKey(KEY); assert.strictEqual(off.ok, true); assert.strictEqual(off.unverified, true);
});
