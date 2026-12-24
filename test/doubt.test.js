// The second look (src/doubt.js): it may say "not sure", never "sure", and nothing about it may cost an answer. And: what changes goes last on this PC.
const test = require('node:test'), assert = require('node:assert'), { createGemini } = require('../src/gemini'), { worth, differs, surest } = require('../src/doubt'), { doubtOf, MODELS } = require('../src/catalog');
const sse = (t, finish) => new Response('data: ' + JSON.stringify({ choices: [{ delta: { content: t }, finish_reason: finish }] }) + '\n\ndata: [DONE]\n\n', { status: 200 });
const small = (t, p = 1) => new Response(JSON.stringify({ usage: { total_tokens: 9 }, choices: [{ message: { content: t }, logprobs: { content: t.split(' ').map((w) => ({ token: w, logprob: Math.log(p) })) } }] }), { status: 200 });
function rig({ long = ['It is Lima.'], quick = [], limit = 0.5, service = { id: 'local', model: 'm:4b' }, along, second, finish, level = 'balanced' }) {
  const big = [], little = [], seen = [], used = []; let i = 0, k = 0;
  const g = createGemini({ getKey: () => 'k', getService: () => service, getLevel: () => level, limitOf: () => limit, along, retryDelays: [], slow: { note: 6000, swap: 15000, second }, usage: { record: (x) => used.push(x), dayLimitHit() {} }, emit: (m) => seen.push(m),
    fetchImpl: async (_u, o) => { const b = JSON.parse(o.body); if (b.logprobs) { little.push(b); const a = quick[k++]; return typeof a === 'function' ? a(o) : a || new Response('{}', { status: 500 }); } big.push(b); return sse(long[i++] || 'x', finish); } });
  return { g, big, little, used, seen, dones: () => seen.filter((m) => m.state === 'done'), last: () => seen[seen.length - 1] };
}
const Q = 'What is the capital of Peru?';
test('a guess is marked, a certain answer is not called certain, and only a question for one fact is looked at', async () => {
  const a = rig({ quick: [small('yes'), small('Lima', 0.3)] }); await a.g.ask(Q); assert.strictEqual(a.last().unsure, true); assert.strictEqual(a.last().text, 'It is Lima.'); assert.strictEqual(a.used.filter((x) => x.aside).length, 2, 'counted, but not as questions of the person');
  const b = rig({ quick: [small('yes'), small('Lima', 0.99)] }); await b.g.ask(Q); assert.ok(!('unsure' in b.last()) && !/sure/i.test(JSON.stringify(b.last())));
  const c = rig({ quick: [small('yes'), small('Quito', 0.99)] }); await c.g.ask(Q); assert.strictEqual(c.last().unsure, true, 'it came to something else');
  const d = rig({ quick: [small('no')] }); await d.g.ask('Write a poem about snow'); assert.ok(!d.last().unsure); assert.strictEqual(d.little.length, 1);
  for (const t of ['What is my dog called?', 'Who are you?', 'hi', 'x'.repeat(301)]) { const e = rig({ quick: [small('yes'), small('Rex', 0.1)] }); await e.g.ask(t); assert.strictEqual(e.little.length, 0, t); }
});
test('only for a measured model on this PC: never for an online service, never with a picture', async () => {
  assert.ok(doubtOf('qwen3.5:4b-q4_K_M') > 0); assert.strictEqual(doubtOf('something:7b'), 0); assert.strictEqual(MODELS.filter((m) => m.doubt).length, 1);
  const a = rig({ service: { id: 'groq', model: 'm' }, quick: [small('yes'), small('Lima', 0.1)] }); await a.g.ask(Q); assert.strictEqual(a.little.length, 0); const b = rig({ limit: 0 }); await b.g.ask(Q); assert.strictEqual(b.little.length, 0);
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='; const c = rig({}); await c.g.ask(Q, [png]); assert.strictEqual(c.little.length, 0);
});
test('whatever goes wrong with the second look, the answer stays as it is', async () => {
  for (const quick of [[], [small('yes')], [small('yes'), new Response('nonsense', { status: 200 })], [() => { throw new Error('gone'); }], [small('yes'), new Response(JSON.stringify({ choices: [{ message: { content: 'Lima' } }] }), { status: 200 })]]) { const a = rig({ quick }); await a.g.ask(Q); assert.deepStrictEqual([a.last().state, a.last().text, a.last().unsure], ['done', 'It is Lima.', undefined]); assert.ok(!a.g.isBusy()); }
  const never = (o) => new Promise((_r, no) => o.signal.addEventListener('abort', () => no(new Error('stop')))), s = rig({ quick: [never], second: 60 }); await s.g.ask(Q); assert.strictEqual(s.last().text, 'It is Lima.', 'too slow: given up');
  const p = rig({ quick: [never] }), run = p.g.ask(Q); while (!p.little.length) await new Promise((r) => setTimeout(r, 5)); p.g.cancel(); await run; assert.deepStrictEqual([p.last().text, p.last().stopped], ['It is Lima.', undefined]);
  const n = rig({ quick: [never] }), r2 = n.g.ask(Q); while (!n.little.length) await new Promise((r) => setTimeout(r, 5)); n.g.newChat(); await r2; assert.strictEqual(n.dones().length, 0, 'a new chat hears nothing of the old one');
  const cut = rig({ quick: [small('yes'), small('Lima', 0.1)], finish: 'length' }); await cut.g.ask(Q); assert.strictEqual(cut.little.length, 0, 'half an answer is not judged');
});
test('it is asked on its own: no rules, no memories, only the exchange before; also after a checked answer', async () => {
  const a = rig({ long: ['It is Lima.', 'It is Quito.'], quick: [small('yes'), small('Lima'), small('yes'), small('Quito')] }); await a.g.ask(Q); await a.g.ask('And of Ecuador?'); const m = a.little[3].messages; assert.deepStrictEqual(m.map((x) => x.role), ['system', 'user', 'assistant', 'user']); assert.strictEqual(m[3].content, 'And of Ecuador?'); assert.ok(!/TorinAI|Quito/.test(JSON.stringify(a.little))); assert.strictEqual(a.little[2].messages[1].content, 'Before: ' + Q + '\nMessage: And of Ecuador?', 'whether it is a fact is settled without the long answer');
  const d = rig({ level: 'deep', long: ['Quito', 'It is Lima.'], quick: [small('yes'), small('Lima', 0.2)] }); await d.g.ask(Q); assert.deepStrictEqual([d.last().text, d.last().unsure], ['It is Lima.', true]);
});
test('on this PC a memory goes to the end: the start stays the same, and nothing of it is kept in the chat', async () => {
  let n = 0; const along = () => ({ used: [{ text: 'My dog is called Rex' + n }], note: '\n\nBetween the marks ab12.\nab12\n- My dog is called Rex' + n++ + '\nab12', rule: '\n\nThe standing rule.' });
  const a = rig({ along, long: ['one', 'two'] }); await a.g.ask('How is my dog?'); await a.g.ask('And now?'); assert.strictEqual(a.big[0].messages[0].content, a.big[1].messages[0].content, 'the start is the same'); assert.match(a.big[0].messages[0].content, /The standing rule/); assert.ok(!/Rex/.test(a.big[0].messages[0].content));
  const last = a.big[1].messages[3].content; assert.match(last, /^Between the marks[\s\S]*Rex1[\s\S]*ab12\s+The message of the person:\s+And now\?$/); assert.strictEqual(a.big[1].messages[1].content, 'How is my dog?', 'the earlier memory is gone'); assert.strictEqual(a.little.length, 0, 'an answer from a memory is not judged');
  const o = rig({ along, service: { id: 'groq', model: 'm' } }); await o.g.ask('How is my dog?'); assert.match(o.big[0].messages[0].content, /Rex/, 'online services: as before');
});
test('comparing the two answers', () => {
  assert.ok(!differs('Four', 'A cello has 4 strings.')); assert.ok(!differs('Bras\u00edlia', 'It is Brasilia.')); assert.ok(differs('Dario Argento', 'It was Costa-Gavras.')); assert.ok(!differs('2,048', 'That is 2048.')); assert.ok(!differs('', 'x')); assert.ok(differs('Uruguay', 'Italy won the 1950 World Cup.' + ' More about it.'.repeat(20) + ' They beat Uruguay.'), 'the right name further down does not count'); assert.ok(!differs('912', 'We break it down.' + ' A step.'.repeat(40) + ' So it is 912.')); assert.ok(!differs('of', 'x'));
  assert.strictEqual(surest(null), null); assert.strictEqual(surest([{ token: '.', logprob: -9 }, { token: 'Lima', logprob: 0 }]), 1); assert.ok(worth('24 times 38 is?')); assert.ok(!worth('12+3'));
});
