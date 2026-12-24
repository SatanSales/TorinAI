// The answer levels: what each one really sends, for services with a setting of their own and for every other model.
const test = require('node:test'); const assert = require('node:assert');
const { createGemini } = require('../src/gemini'); const { createModels } = require('../src/models'); const { effortOf, byId } = require('../src/providers'); const L = require('../src/levels');
const oai = (t) => new Response('data: ' + JSON.stringify({ choices: [{ delta: { content: t } }] }) + '\n\ndata: [DONE]\n\n', { status: 200 }), gem = (t) => new Response('data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] }) + '\n\n', { status: 200 });
function rig({ level, service = { id: 'local', model: 'some-model:4b' }, answers = [], reply }) {
  const sent = [], seen = [], used = []; let known = null, now = level; const facts = createModels({ store: { get: () => ({ known }), set: (p) => { known = p.known; } } });
  const g = createGemini({ getKey: () => 'k', facts, usage: { record: (x) => used.push(x), dayLimitHit() {} }, getLevel: () => now, getService: () => service, retryDelays: [], emit: (m) => seen.push(m), fetchImpl: async (_u, o) => { const b = JSON.parse(o.body); sent.push(b); if (reply) return reply(b, sent.length, o); const a = answers[sent.length - 1]; return a === undefined ? new Response('{}', { status: 500 }) : oai(a); } });
  return { g, sent, seen, used, set: (l) => { now = l; }, last: () => seen[seen.length - 1], sys: (i) => sent[i].messages[0].content, q: (i) => sent[i].messages[sent[i].messages.length - 1].content };
}
test('any model: fast asks once and briefly, balanced once and in steps, never with built-in thinking on this PC', async () => {
  const a = rig({ level: 'fast', answers: ['4'] }); await a.g.ask('2+2?'); assert.strictEqual(a.sent.length, 1); assert.match(a.sys(0), /directly and briefly/); assert.strictEqual(a.sent[0].reasoning_effort, 'none'); assert.strictEqual(a.last().level.id, 'fast');
  const b = rig({ level: 'balanced', answers: ['4'] }); await b.g.ask('2+2?'); assert.strictEqual(b.sent.length, 1); assert.match(b.sys(0), /careful steps/);
});
test('deep: the first answer is checked in a second request, and only the checked one is shown and kept', async () => {
  const r = rig({ level: 'deep', answers: ['wrong 5', 'right 4', 'next', 'next checked'] }); await r.g.ask('what is 2+2?'); assert.strictEqual(r.sent.length, 2); assert.match(r.q(1), /Question: what is 2\+2\?[\s\S]*wrong 5/);
  assert.ok(!r.seen.some((m) => m.state === 'answer' && /wrong/.test(m.text))); assert.deepStrictEqual([r.last().text, r.last().level.id, r.last().level.how], ['right 4', 'deep', 'checked a second way']); assert.strictEqual(r.used.length, 2, 'every request is counted');
  await r.g.ask('and 3+3?'); const h = JSON.stringify(r.sent[2].messages); assert.ok(/right 4/.test(h) && !/wrong 5/.test(h) && !/An answer to check/.test(h), 'the chat keeps the question and the answer, not the work');
});
test('max: two equal results end it; different ones get a third try; the mark is never shown', async () => {
  const a = rig({ level: 'max', answers: ['It is four.\nANSWER: 4', 'Four.\n**ANSWER:** 4.'] }); await a.g.ask('2+2?'); assert.strictEqual(a.sent.length, 2); assert.deepStrictEqual([a.last().text, a.last().level.how], ['It is four.', 'two attempts agreed']);
  const b = rig({ level: 'max', answers: ['x\nANSWER: 4', 'y\nANSWER: 5', 'z\nANSWER: 5'] }); await b.g.ask('2+2?'); assert.strictEqual(b.sent.length, 3); assert.strictEqual(b.last().text, 'y');
  const c = rig({ level: 'max', answers: ['x\nANSWER: 4', 'y\nANSWER: 5', 'z\nANSWER: 6', 'four'] }); await c.g.ask('2+2?'); assert.strictEqual(c.sent.length, 4); assert.ok(!/ANSWER:/.test(c.q(3))); assert.deepStrictEqual([c.last().text, c.last().level.how], ['four', '3 attempts compared']);
  const d = rig({ level: 'max', answers: ['poem one\nANSWER: open', 'poem two\nANSWER: open', 'best poem'] }); await d.g.ask('write a poem about rain'); assert.strictEqual(d.sent.length, 3); assert.strictEqual(d.last().text, 'best poem');
});
test('a greeting is not checked, and "think hard" in a message asks for deep', async () => {
  const a = rig({ level: 'max', answers: ['Hello!'] }); await a.g.ask('hi there!'); assert.strictEqual(a.sent.length, 1); assert.strictEqual(a.last().level.how, 'nothing to check');
  const b = rig({ level: 'fast', answers: ['a', 'b'] }); await b.g.ask('think hard: which is best?'); assert.strictEqual(b.sent.length, 2); assert.strictEqual(b.last().level.id, 'deep');
  for (const t of ['thanks so much!', 'ok', 'Good morning']) assert.ok(L.simple(t), t); for (const t of ['hi, what is 2+2?', 'why?', 'Photosynthesis', '7*8']) assert.ok(!L.simple(t), t);
});
test('a check that fails, is refused or is stopped never loses the answer that was there', async () => {
  const a = rig({ level: 'deep', answers: ['first answer'] }); await a.g.ask('why?'); assert.deepStrictEqual([a.last().state, a.last().text, a.last().level.how], ['done', 'first answer', 'could not be checked']);
  const b = rig({ level: 'deep', reply: (_b, n, o) => (n === 1 ? oai('first answer') : new Promise((_r, no) => o.signal.addEventListener('abort', () => no(new Error('x'))))) }); const p = b.g.ask('why?'); await new Promise((r) => setTimeout(r, 60)); b.g.cancel(); await p; assert.strictEqual(b.last().text, 'first answer'); assert.match(b.last().level.how, /stopped/); assert.ok(!b.g.isBusy());
  const c = rig({ level: 'deep', answers: [] }); await c.g.ask('why?'); assert.strictEqual(c.last().state, 'error');
  const d = rig({ level: 'deep', reply: () => new Promise(() => {}) }); const w = d.g.ask('why?'); await new Promise((r) => setTimeout(r, 40)); d.g.cancel(); await w; assert.ok(d.last().stopped && !d.g.isBusy());
  const e = rig({ level: 'deep', answers: ['x'.repeat(30000), 'no'] }); await e.g.ask('long?'); assert.strictEqual(e.sent.length, 1); assert.strictEqual(e.last().level.how, 'too long to check');
});
test('services with a setting of their own get it, in one request, and each level differs', async () => {
  for (const [service, of] of [[{ id: 'gemini', model: '' }, (b) => b.generationConfig.thinkingConfig.thinkingLevel + b.systemInstruction.parts[0].text.slice(-60)], [{ id: 'anthropic', model: 'claude-opus-5-6' }, (b) => b.output_config.effort], [{ id: 'groq', model: 'openai/gpt-oss-120b' }, (b) => b.reasoning_effort + b.messages[0].content.slice(-60)], [{ id: 'openrouter', model: 'openai/gpt-oss-20b:free' }, (b) => b.reasoning.effort + b.messages[0].content.slice(-60)]]) {
    const got = []; for (const level of L.LEVELS) { const r = rig({ level, service, reply: () => (service.id === 'gemini' ? gem('ok') : service.id === 'anthropic' ? new Response('data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"ok"}}\n\n') : oai('ok')) }); await r.g.ask('why?'); assert.strictEqual(r.sent.length, 1, service.id + level); assert.strictEqual(r.last().state, 'done'); got.push(of(r.sent[0])); assert.deepStrictEqual(r.g.way(), { own: true, local: false }); }
    assert.strictEqual(new Set(got).size, 4, service.id + ': ' + got);
  }
  assert.strictEqual(effortOf(byId('anthropic'), 'claude-haiku-4-5', 'max'), null); assert.strictEqual(effortOf(byId('mistral'), 'mistral-small-latest', 'max'), null); assert.strictEqual(effortOf(byId('local'), 'qwen3.5:4b-q4_K_M', 'max'), null);
});
test('a service that refuses its setting is remembered, and the level still counts', async () => {
  const r = rig({ level: 'deep', service: { id: 'gemini', model: '' }, reply: (b, n) => (b.generationConfig.thinkingConfig ? new Response('{"error":{"message":"Thinking level is not supported"}}', { status: 400 }) : gem('answer ' + n)) });
  await r.g.ask('why?'); assert.strictEqual(r.sent.length, 3, 'refused, answered, checked'); assert.strictEqual(r.last().level.how, 'checked a second way'); assert.strictEqual(r.g.way().own, false);
  await r.g.ask('and why?'); assert.strictEqual(r.sent.length, 5, 'not asked for again'); r.set('balanced'); await r.g.ask('so?'); assert.strictEqual(r.sent.length, 6);
});
