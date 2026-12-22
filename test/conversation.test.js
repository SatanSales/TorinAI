const test = require('node:test'); const assert = require('node:assert');
const { createGemini } = require('../src/gemini');
const chunk = (t) => 'data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] }) + '\n\n';
const ok = (t) => new Response(chunk(t), { status: 200 });
test('an error in a long conversation does not break it, and the failed question is dropped', async () => {
  let fail = false, last = null; const seen = [];
  const g = createGemini({ getKey: () => 'k', emit: (m) => seen.push(m), fetchImpl: async (_u, o) => { last = JSON.parse(o.body).contents; return fail ? new Response('{}', { status: 403 }) : ok('a'); } });
  for (let i = 0; i < 25; i++) await g.ask('q' + i);
  fail = true; await g.ask('broken'); fail = false; await g.ask('next');
  assert.strictEqual(seen[seen.length - 1].state, 'done'); assert.ok(!JSON.stringify(last).includes('broken'));
  assert.ok(last.every((m, i) => m.role === (i % 2 ? 'model' : 'user'))); assert.strictEqual(g.isBusy(), false);
});
test('New conversation while an answer is running: the old one stays silent and the next question works', async () => {
  const seen = []; let last = null;
  const g = createGemini({ getKey: () => 'k', emit: (m) => seen.push(m), fetchImpl: async (_u, o) => {
    last = JSON.parse(o.body).contents;
    if (!/slow/.test(o.body)) return ok('new answer');
    return new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(chunk('old'))); o.signal.addEventListener('abort', () => c.error(new Error('aborted'))); } }), { status: 200 });
  } });
  const first = g.ask('slow'); await new Promise((r) => setTimeout(r, 30));
  g.newChat(); const from = seen.length; const second = g.ask('again'); await Promise.all([first, second]);
  const after = seen.slice(from); assert.ok(!after.some((m) => m.text === 'old')); assert.strictEqual(after[after.length - 1].text, 'new answer');
  assert.strictEqual(last.length, 1); assert.strictEqual(g.historyLength(), 2);
});
