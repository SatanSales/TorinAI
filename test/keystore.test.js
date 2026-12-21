const test = require('node:test'); const assert = require('node:assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { createStore } = require('../src/store'); const { createKeyStore } = require('../src/keystore');
const KEY = 'AIzaSyTESTTESTTESTTESTTESTTESTTESTTESTx0';
// a stand-in for Windows' protection: scrambles the text so we can prove what is written is not the key
const fakeSafe = (avail = true) => ({ isEncryptionAvailable: () => avail, encryptString: (s) => Buffer.from(Buffer.from(s).reverse().map((b) => b ^ 0x5a)), decryptString: (b) => Buffer.from(Buffer.from(b).map((x) => x ^ 0x5a)).reverse().toString() });
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'torin-ks-'));

test('the key is saved encrypted and the settings file never contains it', () => {
  const d = dir(); const store = createStore(d); const ks = createKeyStore({ store, safe: fakeSafe() });
  assert.strictEqual(ks.has(), false); assert.deepStrictEqual(ks.save(KEY), { ok: true, saved: 'encrypted' });
  const raw = fs.readFileSync(path.join(d, 'settings.json'), 'utf8'); assert.ok(!raw.includes(KEY) && !raw.includes('AIza') && !raw.includes(Buffer.from(KEY).toString('base64')));
  assert.strictEqual(ks.get(), KEY); assert.strictEqual(ks.has(), true);
  const again = createKeyStore({ store: createStore(d), safe: fakeSafe() }); assert.strictEqual(again.get(), KEY, 'still there after a restart');
});
test('removing the key removes it from the file too', () => {
  const d = dir(); const store = createStore(d); const ks = createKeyStore({ store, safe: fakeSafe() }); ks.save(KEY); ks.remove();
  assert.strictEqual(ks.has(), false); assert.strictEqual(JSON.parse(fs.readFileSync(path.join(d, 'settings.json'), 'utf8')).keyEnc, '');
});
test('without Windows encryption the key is kept only until the app closes, never written', () => {
  const d = dir(); const store = createStore(d); const ks = createKeyStore({ store, safe: fakeSafe(false) });
  assert.deepStrictEqual(ks.save(KEY), { ok: true, saved: 'session' }); assert.strictEqual(ks.get(), KEY);
  assert.ok(!fs.readFileSync(path.join(d, 'settings.json'), 'utf8').includes('AIza')); assert.strictEqual(createKeyStore({ store: createStore(d), safe: fakeSafe(false) }).has(), false);
});
test('the newer AQ. keys are accepted, saved encrypted and read back', () => {
  const d = dir(); const ks = createKeyStore({ store: createStore(d), safe: fakeSafe() }); const k = 'AQ.Ab8RN6' + 'TESTtest_-'.repeat(4);
  assert.strictEqual(ks.save(k).ok, true); assert.strictEqual(ks.get(), k); assert.ok(!fs.readFileSync(path.join(d, 'settings.json'), 'utf8').includes('AQ.'));
  for (const bad of ['AQ.', 'AQ.short', 'AQ.has spaces in it and is long enough to pass']) assert.strictEqual(ks.save(bad).ok, false, bad);
});
test('things that are not keys are refused; a damaged saved value gives no key instead of an error', () => {
  const d = dir(); const ks = createKeyStore({ store: createStore(d), safe: fakeSafe() });
  for (const bad of ['', 'hello', 'AIza', 'sk-1234567890123456789012345678901234567890', KEY + ' extra', KEY.replace('AIza', 'BIza'), '<script>']) assert.strictEqual(ks.save(bad).ok, false, bad);
  fs.writeFileSync(path.join(d, 'settings.json'), JSON.stringify({ keyEnc: 'AAAA' })); assert.strictEqual(createKeyStore({ store: createStore(d), safe: fakeSafe() }).get(), null);
  fs.writeFileSync(path.join(d, 'settings.json'), JSON.stringify({ keyEnc: '<not base64!>', model: '../../x', theme: 'evil' })); const s = createStore(d).get();
  assert.strictEqual(s.keyEnc, ''); assert.strictEqual(s.model, 'gemini-flash-latest'); assert.strictEqual(s.theme, 'desk');
});
