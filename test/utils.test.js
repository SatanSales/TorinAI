// The utility system: each one keeps its own data, settings and permissions, and nothing runs that is not needed.
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { createUtils } = require('../src/utils');
const flip = (b) => Buffer.from(Buffer.from(b).map((c) => c ^ 0x5a)); const safe = { isEncryptionAvailable: () => true, encryptString: (s) => flip(s), decryptString: (b) => flip(b).toString() };
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'torin-ut-'));
test('nothing personal is allowed until the person says so, and it can be taken back', () => {
  const d = dir(), u = createUtils({ dir: d, safe }); for (const [a, b] of [['audio', 'media'], ['shot', 'screen'], ['voice', 'microphone']]) assert.strictEqual(u.can(a, b), false);
  u.set('shot', { allow: { screen: true, microphone: true } }); assert.strictEqual(u.can('shot', 'screen'), true); assert.strictEqual(u.can('shot', 'microphone'), false, 'only what it declared'); assert.strictEqual(u.can('voice', 'microphone'), false, 'one answer is for one utility');
  u.set('files', { allow: { screen: true } }); assert.strictEqual(u.can('files', 'screen'), false); u.set('shot', { on: false }); assert.strictEqual(u.can('shot', 'screen'), false, 'switched off means no'); u.set('shot', { on: true, allow: { screen: false } }); assert.strictEqual(u.can('shot', 'screen'), false);
  u.set('voice', { allow: { microphone: 'yes' } }); assert.strictEqual(u.can('voice', 'microphone'), false); u.stop();
});
test('each keeps its own data and settings, encrypted, across a restart', () => {
  const d = dir(), u = createUtils({ dir: d, safe }); u.set('windows', { data: [{ text: 'secret note' }], settings: { size: 'large' } }); u.set('files', { data: [{ text: 'x' }], pinned: false }); u.stop();
  assert.ok(!fs.readFileSync(path.join(d, 'utilities.bin')).includes('secret')); const v = createUtils({ dir: d, safe }).all(); assert.strictEqual(v.windows.data[0].text, 'secret note'); assert.deepStrictEqual(v.windows.settings, { size: 'large' }); assert.deepStrictEqual(v.files.settings, {}); assert.strictEqual(v.files.pinned, false); assert.strictEqual(v.clip.data, null);
  const w = createUtils({ dir: d, safe }); w.set('windows', { reset: true }); assert.strictEqual(w.all().windows.data, null); assert.strictEqual(w.all().files.data.length, 1); w.stop();
});
test('unknown utilities, odd settings and huge data are refused', () => {
  const u = createUtils({ dir: dir(), safe }); for (const id of ['nope', '__proto__', 'constructor', null]) assert.strictEqual(u.set(id, { on: true }), null); u.set('windows', { settings: { ok: 1, 'bad key': 1, obj: {}, long: 'x'.repeat(400) } }); assert.deepStrictEqual(u.all().windows.settings, { ok: 1 }); assert.strictEqual(u.set('windows', { data: 'x'.repeat(3100000) }), null); u.stop();
});
test('what a removed utility had saved is kept in the file, but is not shown', () => {
  const d = dir(), { createVault } = require('../src/vault'), v = createVault({ dir: d, name: 'utilities', safe, now: Date.now }); v.flush(() => ({ notes: { data: [{ text: 'old note' }] }, windows: { data: [1] } }));
  const u = createUtils({ dir: d, safe }); assert.ok(!u.all().notes); assert.strictEqual(u.set('notes', { on: true }), null); u.set('windows', { data: [2] }); u.stop(); const r = createVault({ dir: d, name: 'utilities', safe, now: Date.now }).read(); assert.strictEqual(r.notes.data[0].text, 'old note'); assert.deepStrictEqual(r.windows.data, [2]);
});
