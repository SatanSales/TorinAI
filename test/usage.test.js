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
