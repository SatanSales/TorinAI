const test = require('node:test'); const assert = require('node:assert');
const { createGemini } = require('../src/gemini');
const ok = () => new Response('data: {"candidates":[{"content":{"parts":[{"text":"hi"}]}}]}\n\n', { status: 200 });
async function run(statuses) {
  const seen = []; let n = 0;
  const g = createGemini({ getKey: () => 'k', emit: (m) => seen.push(m), retryDelays: [1, 1], fetchImpl: async (_u, o) => { if (o.method === 'GET') return Response.json({ models: [] }); const s = statuses[n++] || 200; return s === 200 ? ok() : new Response('{}', { status: s }); } });
  await g.ask('hello');
  return { calls: n, last: seen[seen.length - 1] };
}
test('an overloaded server is tried again and the answer comes through', async () => {
  const r = await run([503, 500]); assert.strictEqual(r.calls, 3); assert.strictEqual(r.last.state, 'done');
});
test('after three tries it says busy; "too many requests" is never retried', async () => {
  const a = await run([503, 503, 503, 503]); assert.strictEqual(a.calls, 3); assert.strictEqual(a.last.kind, 'busy');
  const b = await run([429]); assert.strictEqual(b.calls, 1); assert.strictEqual(b.last.kind, 'quota');
});

// ---------- a new free key and an overloaded model: another model of the same service answers ----------
const LIST = ['gemini-flash-latest', 'gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-3.8-flash-tts', 'gemini-3.8-pro'];
function rig(how, { service = 'gemini', model = 'gemini-flash-latest', ids = LIST, slow = { note: 20, swap: 60 } } = {}) {
  const seen = [], asked = [];
  const g = createGemini({ getKey: () => 'k', emit: (m) => seen.push(m), getModel: () => model, getService: () => ({ id: service, model }), retryDelays: [1, 1], slow, fetchImpl: async (u, o) => {
    if (o.method === 'GET') return Response.json(service === 'gemini' ? { models: ids.map((n) => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) } : { data: ids.map((id) => ({ id })) });
    const m = service === 'gemini' ? /models\/([^:]+):/.exec(u)[1] : JSON.parse(o.body).model; asked.push(m); const h = how[m] === undefined ? 200 : how[m];
    if (h === 'silent') return new Promise((_r, no) => o.signal.addEventListener('abort', () => no(new Error('aborted')))); if (h === 'stalls') return new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(': ping\n\n')); o.signal.addEventListener('abort', () => c.error(new Error('aborted'))); } }));
    if (h !== 200) return new Response(JSON.stringify({ error: { message: h === 404 ? 'no longer available to new users' : h === 400 ? 'User location is not supported for the API use.' : 'x' } }), { status: h }); return o.body.includes('"tools"') || /:generateContent/.test(u) ? Response.json({ candidates: [{ content: { parts: [{ text: 'hi' }] } }] }) : service === 'gemini' ? ok() : new Response('data: {"choices":[{"delta":{"content":"hi"}}]}\n\n'); } });
  return { g, seen, asked, last: () => seen[seen.length - 1] };
}
test('overloaded, silent or stalled: another model answers, the person is told, and it keeps answering', async () => {
  for (const h of [503, 'silent', 'stalls', 404]) { const r = rig({ 'gemini-flash-latest': h }); await r.g.ask('hello'); assert.deepStrictEqual(r.asked, ['gemini-flash-latest', 'gemini-3.5-flash'], String(h)); assert.strictEqual(r.last().state, 'done'); assert.strictEqual(r.last().text, 'hi'); assert.ok(r.seen.some((m) => m.state === 'update' && m.block === 'wait' && /another one/.test(m.text))); assert.ok(!r.seen.some((m) => /gemini/i.test(m.text || '')), 'no names'); await r.g.ask('again'); assert.strictEqual(r.asked[2], 'gemini-3.5-flash', 'straight to the one that works'); assert.strictEqual(r.asked.length, 3); }
  const two = rig({ 'gemini-flash-latest': 503, 'gemini-3.5-flash': 503 }); await two.g.ask('hello'); assert.strictEqual(two.asked[2], 'gemini-flash-lite-latest'); assert.strictEqual(two.last().state, 'done');
});
test('when nothing answers it says so soon, and says that the key is fine', async () => {
  const all = Object.fromEntries(LIST.map((m) => [m, 'silent'])), a = rig(all), t = Date.now(); await a.g.ask('hello'); assert.ok(Date.now() - t < 3000, 'soon'); assert.strictEqual(a.last().state, 'error'); assert.match(a.last().text, /does not mean that your key is wrong/); assert.ok(a.asked.length <= 5);
  const b = rig(Object.fromEntries(LIST.map((m) => [m, 503]))); await b.g.ask('hello'); assert.strictEqual(b.last().kind, 'busy'); assert.strictEqual(new Set(b.asked).size, b.asked.length, 'each model once'); await b.g.ask('hello'); assert.strictEqual(b.last().kind, 'busy', 'and the next question is taken');
});
test('never for a used-up allowance, a wrong key, a closed country, a paid service or a person who pressed Stop', async () => {
  for (const [h, kind] of [[429, 'quota'], [401, 'key'], [400, 'model']]) { const r = rig({ 'gemini-flash-latest': h }); await r.g.ask('hello'); assert.strictEqual(r.asked.length, 1, String(h)); assert.strictEqual(r.last().kind, kind); }
  const paid = rig({ 'gpt-5': 503 }, { service: 'openai', model: 'gpt-5', ids: ['gpt-5', 'gpt-5-mini'] }); await paid.g.ask('hello'); assert.deepStrictEqual([...new Set(paid.asked)], ['gpt-5']);
  const s = rig({ 'gemini-flash-latest': 'silent' }, { slow: { note: 10, swap: 5000 } }), p = s.g.ask('hello'); await new Promise((r) => setTimeout(r, 40)); s.g.cancel(); await p; assert.strictEqual(s.last().stopped, true); assert.strictEqual(s.asked.length, 1);
});
test('a lone slow model is waited for, and other free services step over to their own models too', async () => {
  let n = 0; const seen = [], g = createGemini({ getKey: () => 'k', emit: (m) => seen.push(m), slow: { note: 5, swap: 20 }, fetchImpl: async (_u, o) => { if (o.method === 'GET') return Response.json({ models: [] }); n++; await new Promise((r) => setTimeout(r, 120)); return ok(); } }); await g.ask('hello'); assert.strictEqual(n, 1); assert.strictEqual(seen[seen.length - 1].state, 'done');
  const q = rig({ 'openai/gpt-oss-120b': 503 }, { service: 'groq', model: 'openai/gpt-oss-120b', ids: ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile'] }); await q.g.ask('hello'); assert.deepStrictEqual(q.asked, ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile']); assert.strictEqual(q.last().state, 'done');
});
test('tasks step over in the same way, measuring never does', async () => {
  const x = { system: 's', turns: [{ role: 'user', text: 'hi' }], tools: [], signal: new AbortController().signal }, a = rig({ 'gemini-flash-latest': 503 }), r = await a.g.step({ ...x, swap: true }); assert.strictEqual(r.ok, true); assert.strictEqual(a.asked[a.asked.length - 1], 'gemini-3.5-flash'); assert.strictEqual(r.requests, a.asked.length);
  const b = rig({ 'gemini-flash-latest': 503 }); assert.strictEqual((await b.g.step(x)).ok, false); assert.deepStrictEqual([...new Set(b.asked)], ['gemini-flash-latest']);
});
