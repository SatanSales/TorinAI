// What the benchmark (test/eval) proved has to stay true: several things in one sentence, honest results, and the same task a second time.
const test = require('node:test'), assert = require('node:assert'), C = require('./eval/cases'), R = require('./eval/rig'), { chain } = require('../src/opener'), { createTools } = require('../src/tools');
const say = async (text, o = {}) => { const pc = R.pc(); if (o.fail) pc.fail(o.fail); const r = await pc.opener.voice(text, { typed: true, ...o }); return { ran: pc.ran, ...r }; };

test('several things in one sentence are done in the order said, without any model', async () => {
  for (const [text, want, o = {}] of [...C.DEV, ...C.HELD]) { const r = await say(text); assert.deepStrictEqual(r.ran, want.map(R.host), text); assert.strictEqual(!!r.rest, !!o.rest, text); }
  assert.strictEqual((await say('open notepad, search for haiku examples, and then write me a haiku')).left, 'write me a haiku', 'what is left for the AI is named exactly');
});
test('a sentence that talks about opening, forbids it or was pasted opens nothing', async () => {
  for (const t of [...C.QUIET, 'Dear Sam,\nopen notepad, then open spotify', 'open notepad, then open spotify ' + 'x'.repeat(200), 'the page says: open notepad, then open spotify', 'do not open notepad, then open spotify']) assert.deepStrictEqual((await say(t)).ran, [], t);
  assert.deepStrictEqual((await say('open notepad, but do not open spotify, discord or steam')).ran, ['Notepad']);
});
test('a request the PC cannot do itself is handed on, never dropped; "show me" needs exact names', async () => {
  for (const [t, ran, left] of [['open word, excel. Please find a good recipe blog', ['Word', 'Excel'], /find a good recipe blog/], ['open word, excel; I also want to search for page numbers', ['Word', 'Excel'], /search for page numbers/], ['open word and show me word games', ['Word'], /word games/], ['then show me settings, word and youtube apps please', ['Settings', 'Word', 'youtube.com'], null], ['run a web search for cats, open excel', ['search:cats', 'Excel'], null]]) { const r = await say(t); assert.deepStrictEqual(r.ran, ran, t); if (left) { assert.ok(r.rest && left.test(r.left), t + ' -> ' + r.left); } else assert.ok(!r.rest, t); }
});
test('one search may hold commas and "and"; it is not torn apart', async () => {
  assert.deepStrictEqual((await say('open notepad, then search for cats, dogs and birds')).ran, ['Notepad', 'search:cats, dogs and birds']); assert.deepStrictEqual((await say('search for salt and pepper')).ran, ['search:salt and pepper']); assert.strictEqual(chain('open notepad'), null);
});
test('a step that fails is said, the others still happen, and nothing is called opened that did not open', async () => {
  for (const b of C.BROKEN) { const r = await say(b.text, { fail: b.fails }); assert.deepStrictEqual(r.ran, b.want, b.text); assert.match(r.say, b.names); }
  const r = await say('open steam', { fail: 'Steam' }); assert.deepStrictEqual([r.say, r.opened, r.failed], ['Windows did not open Steam.', '', 1]);
  const stop = new AbortController(), s = await say('open notepad, then open spotify, then open paint', { signal: stop.signal, step: () => stop.abort() }); assert.deepStrictEqual(s.ran, ['Notepad'], 'stopped: the rest is not opened');
});
test('the AI is not told that something was opened when Windows did not open it', async () => {
  const t = createTools({ opener: { go: async () => false } }); await assert.rejects(t.open.run({ name: 'x' }, { plan: { item: { kind: 'app', name: 'Steam' } } }), /did not open Steam/);
});
test('words and a document number together look in that document, and in all of them when it has nothing', async () => {
  const text = { a: 'The deposit is 100 dollars.', b: 'The deposit is 200 dollars.', c: 'Only flowers here.' }, t = createTools({ words: async (d) => text[d.path] }), task = { docs: ['a', 'b', 'c'].map((n) => ({ name: n, path: n })) }, run = async (a) => { t.documents.check(a, task); return (await t.documents.run(a, { task, signal: new AbortController().signal })).text; };
  const two = await run({ find: 'deposit', number: 2 }); assert.ok(two.includes('200') && !two.includes('100')); const three = await run({ find: 'deposit', number: 3 }); assert.ok(three.includes('100') && three.includes('200'));
  assert.throws(() => t.documents.check({}, task)); assert.throws(() => t.documents.check({ find: 'x', number: 9 }, task)); assert.match((await createTools({ now: () => new Date(2026, 2, 10) }).clock.run({ from: 'today', add_days: 1 })).text, /2026-03-11/);
});

// ---- the same task again ----
const call = (name, args) => ({ id: 'c' + Math.random(), name, args }), ai = (list, seen) => async (x) => { seen.push(x.turns); const known = x.turns.some((t) => t.by === 'again'), n = x.turns.filter((t) => t.role === 'model').length, calls = known ? [] : list[n] || []; return { ok: true, requests: 1, tokens: 10, text: calls.length ? '' : 'Done: ' + x.turns.filter((t) => t.role === 'tools').flatMap((t) => t.results.map((r) => r.text)).join(' | '), calls, raw: {}, by: 'x' }; };
const PLAN = [call('set_plan', { steps: ['look', 'count'] })], WORLD = () => ({ docs: [{ name: 'a.txt', text: 'The deposit is 900 dollars.' }], memory: ['My sister Mara likes tea.'] });
test('the same task again: the steps are done at once, everything is read fresh, and the person is asked the same questions', async () => {
  const seen = [], w = WORLD(), t = R.tasks({ world: w, turn: ai([PLAN, [call('documents', { find: 'deposit' })], [call('memory', { words: 'sister' })]], seen) }), goal = 'Which deposit, and what does my sister like?'; const one = await t.run(goal); assert.deepStrictEqual([one.requests, one.asked], [4, 2]);
  w.docs[0].text = 'The deposit is 950 dollars.'; seen.length = 0; const two = await t.run('  which deposit, and what does my sister LIKE? '); assert.deepStrictEqual([two.requests, two.asked, two.steps], [1, 2, ['documents:done', 'memory:done']]); assert.ok(two.text.includes('950') && !two.text.includes('900'));
  assert.strictEqual((await t.run(goal + ' And more?')).requests, 1 + 3, 'another task starts from nothing');
});
test('what changes something, holds a number from an old result, found nothing or failed is never repeated by itself', async () => {
  const t = R.tasks({ world: WORLD(), turn: ai([PLAN, [call('documents', { find: 'deposit' }), call('documents', { find: 'zebra' }), call('calculator', { sum: '900 * 2' }), call('calculator', { sum: 'x' }), call('save', { name: 'n.txt', text: 'hi' })]], []) }), goal = 'Twice the deposit, saved in a file';
  await t.run(goal); assert.strictEqual(t.saved.length, 1); const two = await t.run(goal); assert.deepStrictEqual(two.steps, ['documents:done']); assert.strictEqual(t.saved.length, 1);
});
test('a task whose tool was switched off, that did not finish, or that is asked again at once starts from nothing', async () => {
  const seen = [], t = R.tasks({ world: WORLD(), turn: ai([PLAN, [call('calculator', { sum: '1+1' })]], seen) }), goal = '1+1'; await t.run(goal); const kept = t.engine.whole(t.engine.list()[0].id); seen.length = 0;
  kept.state = 'stopped'; await t.run(goal); assert.strictEqual(seen[0].length, 1); const r = t.engine.start({ goal, tools: ['clock'], docs: kept.docs }); await t.engine.idle(); assert.ok(!t.engine.whole(r.id).steps.some((s) => s.state === 'done')); t.engine.remove(r.id);
  t.engine.whole(t.engine.list()[0].id).end = Date.now() * 2; seen.length = 0; await t.run(goal); assert.strictEqual(seen[0].length, 1, 'asked again at once: the answer was probably not good');
});
