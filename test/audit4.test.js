// The bugs found on 2026-12-24 by reading the code for lost data, odd input and huge input.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { wish } = require('../src/recall'), { heard } = require('../src/schedule'), { createVault } = require('../src/vault'), { createEngine } = require('../src/engine');
const box = (up) => ({ isEncryptionAvailable: () => up.on, encryptString: (s) => Buffer.from('E' + s), decryptString: (b) => { if (!up.on) throw new Error('not now'); if (b[0] !== 69) throw new Error('damaged'); return b.toString().slice(1); } }), dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'torin-a4-'));

test('an answer with thousands of blank lines does not freeze the app, and the wish at its end is still found', () => {
  const t = Date.now(); assert.strictEqual(wish('a' + '\n'.repeat(60000) + 'b').wish, ''); assert.strictEqual(wish('[['.repeat(20000)).wish, ''); assert.ok(Date.now() - t < 500, 'too slow: ' + (Date.now() - t));
  assert.deepStrictEqual(wish('Nice.\n\n[[remember: I live in Oslo]]\n'), { text: 'Nice.', wish: 'I live in Oslo' }); assert.strictEqual(wish('Nice.\n[[remember: I li').text, 'Nice.');
});
test('saved things stay when Windows encryption is not ready for a moment; a damaged file is still set aside', () => {
  const up = { on: true }, d = dir(), make = () => createVault({ dir: d, name: 'chats', safe: box(up) }); make().flush(() => ['mine']);
  up.on = false; const v = make(); assert.strictEqual(v.read(), null); up.on = true; assert.strictEqual(v.flush(() => []), false, 'an empty list must not be written over it'); assert.deepStrictEqual(make().read(), ['mine']);
  fs.writeFileSync(path.join(d, 'chats.bin'), 'xx'); assert.strictEqual(make().read(), null); assert.ok(fs.readdirSync(d).some((f) => f.startsWith('chats-unreadable')));
});
test('one old or damaged task does not hide the others', () => {
  const good = { id: 'a', goal: 'g', at: 1, state: 'done', note: '', plan: [], docs: [], tools: [], steps: [], turns: [], used: { requests: 0 }, read: [], result: 'x', secret: [] };
  const d = dir(), safe = box({ on: true }); createVault({ dir: d, name: 'tasks', safe }).flush(() => [{ ...good, tools: ['gone'] }, { ...good, id: 'b', steps: [null], docs: [null] }, { ...good, id: 'c', report: {} }, { ...good, id: 'd' }]);
  assert.deepStrictEqual(createEngine({ dir: d, safe, turn: async () => ({}), broker: {}, perms: { can: () => true, enabled: () => [] }, audit: { add() {} }, tools: {} }).list().map((t) => t.id), ['a', 'b', 'c', 'd']);
});
test('ways to say a time that were wrong or not understood', () => {
  const now = new Date(2026, 11, 24, 10).getTime(), at = (s, from = now) => { const r = heard('remind me ' + s, from); return r && [r.text, new Date(r.time).getMonth() + 1, new Date(r.time).getDate(), new Date(r.time).getHours(), new Date(r.time).getMinutes()].join(' '); };
  assert.strictEqual(at('tonight at 12 to sleep'), 'Sleep 12 25 0 0'); assert.strictEqual(at('tonight at 1 to stop'), 'Stop 12 25 1 0'); assert.strictEqual(at('tonight at 8 to eat'), 'Eat 12 24 20 0'); assert.strictEqual(at('tomorrow at 12 to eat'), 'Eat 12 25 12 0');
  assert.strictEqual(at('in an hour and a half to eat'), 'Eat 12 24 11 30'); assert.strictEqual(at('in 1 hour and 30 minutes to eat'), 'Eat 12 24 11 30'); assert.strictEqual(at('in 1.5 hours to eat'), 'Eat 12 24 11 30'); assert.strictEqual(at('in six hours to eat'), 'Eat 12 24 16 0'); assert.strictEqual(at('in forty-five minutes to eat'), 'Eat 12 24 10 45'); assert.strictEqual(at('in 20 minutes to eat'), 'Eat 12 24 10 20');
  assert.strictEqual(at('at half past 5 to eat'), 'Eat 12 24 17 30'); assert.strictEqual(at('at quarter to 1 to eat'), 'Eat 12 24 12 45'); assert.strictEqual(at('on the 5th to pay'), 'Pay 1 5 9 0'); assert.strictEqual(at('in 2 months to renew', new Date(2026, 11, 31, 10).getTime()), 'Renew 2 28 9 0');
});
