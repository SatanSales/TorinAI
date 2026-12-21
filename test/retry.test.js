const test = require('node:test'); const assert = require('node:assert');
const { createGemini } = require('../src/gemini');
const ok = () => new Response('data: {"candidates":[{"content":{"parts":[{"text":"hi"}]}}]}\n\n', { status: 200 });
async function run(statuses) {
  const seen = []; let n = 0;
  const g = createGemini({ getKey: () => 'k', emit: (m) => seen.push(m), retryDelays: [1, 1], fetchImpl: async () => { const s = statuses[n++] || 200; return s === 200 ? ok() : new Response('{}', { status: s }); } });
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
