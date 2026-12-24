const test = require('node:test'); const assert = require('node:assert');
const { createUsage, dailyLimit } = require('../src/usage');
const mem = () => { let d = { usage: null, myLimit: 0 }; return { get: () => ({ ...d }), set: (p) => { d = { ...d, ...p }; } }; };

test('requests and tokens add up, and start again at midnight Pacific', () => {
  let t = new Date('2026-12-21T20:00:00Z'); const u = createUsage({ store: mem(), now: () => t });
  u.record({ tokens: 30, model: 'm' }); u.record({ tokens: 12, model: 'm' });
  assert.deepStrictEqual([u.snapshot().requests, u.snapshot().tokens, u.snapshot().left], [2, 42, null]);
  t = new Date('2026-12-22T07:59:00Z'); assert.strictEqual(u.snapshot().requests, 2);
  t = new Date('2026-12-22T08:01:00Z'); assert.strictEqual(u.snapshot().requests, 0);
});
test('a typed limit gives a percentage; a reported one wins and is dropped when the model changes', () => {
  const s = mem(); const u = createUsage({ store: s }); s.set({ myLimit: 10 }); u.record({ tokens: 1, model: 'a' });
  assert.deepStrictEqual([u.snapshot().left, u.snapshot().from], [90, 'typed']);
  u.dayLimitHit({ limit: 20, model: 'a' }); assert.deepStrictEqual([u.snapshot().limit, u.snapshot().left, u.snapshot().spent], [20, 0, true]);
  u.record({ tokens: 1, model: 'b' }); assert.deepStrictEqual([u.snapshot().limit, u.snapshot().from, u.snapshot().spent], [10, 'typed', false]);
});
test('only a DAILY request limit is taken from a too-many-requests reply', () => {
  const body = (quotaId) => JSON.stringify({ error: { details: [{ violations: [{ quotaId, quotaValue: '20' }] }] } });
  assert.deepStrictEqual(dailyLimit(body('GenerateRequestsPerDayPerProjectPerModel-FreeTier')), { daily: true, limit: 20, pacific: true });
  assert.deepStrictEqual(dailyLimit('{"error":{"message":"Rate limit reached for model x on requests per day (RPD): Limit 1000, Used 1000."}}'), { daily: true, limit: 1000 });
  assert.deepStrictEqual(dailyLimit('{"error":{"message":"Rate limit reached on tokens per minute (TPM): Limit 6000"}}'), { daily: false, limit: 0, minute: true });
  const { resetTime } = require('../src/usage'); assert.match(resetTime(new Date('2026-12-24T12:00:00Z')), /^at \d+:\d\d [AP]M (today|tomorrow)$/);
  assert.strictEqual(dailyLimit(body('GenerateRequestsPerMinutePerProjectPerModel-FreeTier')).daily, false);
  assert.strictEqual(dailyLimit('not json').daily, false);
});

test('the model on this PC has a day of its own: only its own tokens, from midnight to midnight here, and it is kept', () => {
  const { createStore } = require('../src/store'); const fs = require('fs'), dir = fs.mkdtempSync(require('path').join(require('os').tmpdir(), 'torin-use-'));
  let t = new Date(2026, 11, 24, 0, 5); const s = mem(), u = createUsage({ store: s, now: () => t });
  u.record({ tokens: 100, model: 'm', service: 'local' }); u.record({ tokens: 900, model: 'g', service: 'gemini' }); u.record({ tokens: 7, model: 'm', service: 'local', aside: true });
  assert.deepStrictEqual(u.snapshot().here, { requests: 2, tokens: 107 }); assert.strictEqual(u.snapshot().requests, 2, 'side work does not count against an online allowance');
  t = new Date(2026, 11, 24, 23, 55); u.record({ tokens: 3, model: 'm', service: 'local' }); assert.strictEqual(u.snapshot().here.tokens, 110);
  const kept = createStore(dir); kept.set({ usage: s.get().usage }); assert.deepStrictEqual(kept.get().usage.here, { day: '2026-12-24', r: 3, t: 110 });
  t = new Date(2026, 11, 25, 0, 1); assert.deepStrictEqual(u.snapshot().here, { requests: 0, tokens: 0 });
});
test('answers that were stopped, and voice calls, count what was read and written', async () => {
  const { createGemini } = require('../src/gemini'); const used = [], bit = (t) => 'data: ' + JSON.stringify({ choices: [{ delta: { content: t } }] }) + '\n\n'; let end = false;
  const g = createGemini({ getKey: () => 'k', getService: () => ({ id: 'local', model: 'm' }), usage: { record: (x) => used.push(x) }, emit: () => {}, fetchImpl: async (_u, o) => new Response(new ReadableStream({ start(c) { const e = new TextEncoder(); for (let i = 0; i < 12; i++) c.enqueue(e.encode(bit('a '))); if (end) { c.enqueue(e.encode('data: {"choices":[],"usage":{"prompt_tokens":50,"completion_tokens":12,"total_tokens":62}}\n\n')); c.close(); } else o.signal.addEventListener('abort', () => c.error(new Error('x'))); } })) });
  const p = g.ask('hello'); await new Promise((r) => setTimeout(r, 60)); g.cancel(); await p; assert.strictEqual(used[0].tokens, 12);
  end = true; await g.ask('again'); assert.strictEqual(used[1].tokens, 62); await g.talk({ model: 'm', system: 's', history: [{ role: 'user', text: 'hi' }], signal: new AbortController().signal, onText() {} }); assert.strictEqual(used[2].tokens, 62);
});
