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
