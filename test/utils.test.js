// The utility system: each one keeps its own data, settings and permissions, and nothing runs that is not needed.
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { createUtils } = require('../src/utils');
const flip = (b) => Buffer.from(Buffer.from(b).map((c) => c ^ 0x5a)); const safe = { isEncryptionAvailable: () => true, encryptString: (s) => flip(s), decryptString: (b) => flip(b).toString() };
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'torin-ut-'));
test('nothing personal is allowed until the person says so, and it can be taken back', () => {
  const d = dir(), u = createUtils({ dir: d, safe }); for (const [a, b] of [['audio', 'media'], ['shot', 'screen'], ['voice', 'microphone']]) assert.strictEqual(u.can(a, b), false);
  u.set('shot', { allow: { screen: true, microphone: true } }); assert.strictEqual(u.can('shot', 'screen'), true); assert.strictEqual(u.can('shot', 'microphone'), false, 'only what it declared'); assert.strictEqual(u.can('voice', 'microphone'), false, 'one answer is for one utility');
  u.set('notes', { allow: { screen: true } }); assert.strictEqual(u.can('notes', 'screen'), false); u.set('shot', { on: false }); assert.strictEqual(u.can('shot', 'screen'), false, 'switched off means no'); u.set('shot', { on: true, allow: { screen: false } }); assert.strictEqual(u.can('shot', 'screen'), false);
  u.set('voice', { allow: { microphone: 'yes' } }); assert.strictEqual(u.can('voice', 'microphone'), false); u.stop();
});
test('each keeps its own data and settings, encrypted, across a restart', () => {
  const d = dir(), u = createUtils({ dir: d, safe }); u.set('notes', { data: [{ text: 'secret note' }], settings: { size: 'large' } }); u.set('todo', { data: [{ text: 'x' }], pinned: false }); u.stop();
  assert.ok(!fs.readFileSync(path.join(d, 'utilities.bin')).includes('secret')); const v = createUtils({ dir: d, safe }).all(); assert.strictEqual(v.notes.data[0].text, 'secret note'); assert.deepStrictEqual(v.notes.settings, { size: 'large' }); assert.deepStrictEqual(v.todo.settings, {}); assert.strictEqual(v.todo.pinned, false); assert.strictEqual(v.chart.data, null);
  const w = createUtils({ dir: d, safe }); w.set('notes', { reset: true }); assert.strictEqual(w.all().notes.data, null); assert.strictEqual(w.all().todo.data.length, 1); w.stop();
});
test('unknown utilities, odd settings and huge data are refused', () => {
  const u = createUtils({ dir: dir(), safe }); for (const id of ['nope', '__proto__', 'constructor', null]) assert.strictEqual(u.set(id, { on: true }), null); u.set('notes', { settings: { ok: 1, 'bad key': 1, obj: {}, long: 'x'.repeat(400) } }); assert.deepStrictEqual(u.all().notes.settings, { ok: 1 }); assert.strictEqual(u.set('notes', { data: 'x'.repeat(3100000) }), null); u.stop();
});
test('a timer rings once, is remembered over a restart, and can be stopped', async () => {
  const d = dir(), rang = [], u = createUtils({ dir: d, safe, onAlarm: (id, t) => rang.push(id + ':' + t) }); u.set('timer', { alarm: { at: Date.now() + 60, text: 'Tea' } }); await new Promise((r) => setTimeout(r, 160)); assert.deepStrictEqual(rang, ['timer:Tea']); assert.strictEqual(u.all().timer.alarm, null);
  u.set('timer', { alarm: { at: Date.now() + 40, text: 'No' } }); u.set('timer', { alarm: null }); await new Promise((r) => setTimeout(r, 90)); assert.strictEqual(rang.length, 1); u.set('timer', { alarm: { at: Date.now() + 5000, text: 'Later' } }); u.stop();
  const v = createUtils({ dir: d, safe }); assert.strictEqual(v.all().timer.alarm.text, 'Later'); v.stop();
});
test('the calculator works sums out itself', () => {
  global.window = {}; global.utility = () => {}; require('../ui/utils/calc.js'); const s = global.window.workOut;
  for (const [q, a] of [['12 × 8', 96], ['2+3*4', 14], ['(2+3)*4', 20], ['-2^2', -4], ['2^-1', .5], ['50%*80', 40], ['1,200/4', 300], ['√16+1', 5], ['0.1+0.2', .1 + .2], ['2(3)', 6]]) assert.strictEqual(s(q), a, q); for (const q of ['', '2+', 'alert(1)', '(2', '1..2', '2 apples']) assert.ok(Number.isNaN(s(q)), q); assert.strictEqual(Number.isFinite(s('1/0')), false);
});
