const test = require('node:test'); const assert = require('node:assert');
const { createGemini } = require('../src/gemini');
async function run(model, refuses) {
  const sent = [], seen = [];
  const g = createGemini({ model, getKey: () => 'k', emit: (m) => seen.push(m), fetchImpl: async (_u, o) => {
    const c = JSON.parse(o.body).generationConfig.thinkingConfig; sent.push(c);
    if (c && refuses) return new Response('{"error":{"message":"Thinking level is not supported"}}', { status: 400 });
    return new Response('data: {"candidates":[{"content":{"parts":[{"text":"hi"}]}}]}\n\n', { status: 200 });
  } });
  await g.ask('hello');
  return { sent, last: seen[seen.length - 1] };
}
test('light thinking is asked for, except on lite models', async () => {
  assert.deepStrictEqual((await run('gemini-flash-latest')).sent, [{ thinkingLevel: 'low' }]);
  assert.deepStrictEqual((await run('gemini-flash-lite-latest')).sent, [undefined]);
});
test('a model that refuses the setting still answers', async () => {
  const r = await run('gemini-flash-latest', true); assert.strictEqual(r.sent.length, 2); assert.strictEqual(r.last.state, 'done');
});

// progress updates of the messages format: asked for with the beta, shown apart from the answer, and never kept in the conversation
const sse = (list) => list.map((d) => 'data: ' + JSON.stringify(d) + '\n\n').join('');
const delta = (index, delta) => ({ type: 'content_block_delta', index, delta });
async function claude(model, refuses) {
  const sent = [], seen = [];
  const g = createGemini({ getKey: () => 'k', getService: () => ({ id: 'anthropic', model }), emit: (m) => seen.push(m), fetchImpl: async (_u, o) => {
    const b = JSON.parse(o.body); sent.push({ thinking: b.thinking, beta: o.headers['anthropic-beta'], messages: b.messages });
    if (b.thinking && refuses) return new Response('{"type":"error","error":{"message":"thinking.display: unexpected value"}}', { status: 400 });
    return new Response(sse([delta(0, { type: 'thinking_delta', thinking: '' }), delta(0, { type: 'signature_delta', signature: 'x' }), delta(1, { type: 'thinking_delta', thinking: 'Checking ' }), delta(1, { type: 'thinking_delta', thinking: 'the date.' }), delta(1, { type: 'signature_delta', signature: 'y' }), delta(2, { type: 'text_delta', text: 'Monday' })]), { status: 200 });
  } });
  await g.ask('hello'); await g.ask('more'); return { sent, seen };
}
test('progress updates: asked for with the beta and shown apart from the answer; empty reasoning shows nothing', async () => {
  const { sent, seen } = await claude('claude-opus-5-6');
  assert.deepStrictEqual(sent[0].thinking, { type: 'adaptive', display: 'updates' }); assert.strictEqual(sent[0].beta, 'thinking-display-updates-2026-08-18');
  const first = seen.filter((m) => m.id === 1); assert.deepStrictEqual(first.filter((m) => m.state === 'update').map((m) => [m.block, m.text]), [[1, 'Checking '], [1, 'Checking the date.']]);
  assert.strictEqual(first[first.length - 1].text, 'Monday'); assert.ok(!JSON.stringify(sent[1].messages).includes('Checking'));
});
test('progress updates are not asked of models without them, and a refusal is asked again plainly', async () => {
  for (const m of ['claude-haiku-5-5', 'claude-haiku-4-5', 'claude-opus-4-8', 'claude-sonnet-5']) { const { sent } = await claude(m); assert.ok(sent.length === 2 && !sent[0].thinking && !sent[0].beta, m); }
  for (const m of ['claude-fable-5-2', 'claude-sonnet-5-5', 'claude-sonnet-5-6']) assert.ok((await claude(m)).sent[0].thinking, m);
  const { sent, seen } = await claude('claude-opus-5-6', true); assert.deepStrictEqual([!!sent[0].thinking, sent[1].thinking, sent[1].beta], [true, undefined, undefined]); assert.strictEqual(seen[seen.length - 1].state, 'done');
});
