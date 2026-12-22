// Saved chats, the backup key choice, voice typing and the music helper's output.
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { createChats } = require('../src/chats'); const { createGemini } = require('../src/gemini'); const { voiceService, backupFor } = require('../src/providers'); const { read, createNowPlaying } = require('../src/nowplaying');
const flip = (b) => Buffer.from(Buffer.from(b).map((c) => c ^ 0x5a)); const safe = { isEncryptionAvailable: () => true, encryptString: (s) => flip(s), decryptString: (b) => { const t = flip(b).toString(); if (t[0] !== '[') throw new Error('bad'); return t; } };
const items = [{ kind: 'user', text: 'secret plan' }, { kind: 'bot', text: 'ok' }];
test('chats survive a restart, encrypted, and can be deleted', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'torin-ch-')); const a = createChats({ dir, safe }); const id = a.newId(); a.put(id, items); a.flush();
  assert.ok(!fs.readFileSync(path.join(dir, 'chats.bin')).includes('secret')); const b = createChats({ dir, safe }); assert.deepStrictEqual(b.get(id).items, items); assert.strictEqual(b.list()[0].title, 'secret plan');
  b.remove(id); assert.strictEqual(createChats({ dir, safe }).list().length, 0);
});
test('chats that cannot be read are set aside, never written over; without encryption nothing is written', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'torin-ch-')); fs.writeFileSync(path.join(dir, 'chats.bin'), 'garbage'); const a = createChats({ dir, safe }); a.put(a.newId(), items); a.flush();
  const kept = fs.readdirSync(dir).find((f) => /unreadable/.test(f)); assert.strictEqual(fs.readFileSync(path.join(dir, kept), 'utf8'), 'garbage');
  const d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'torin-ch-')); const c = createChats({ dir: d2, safe: { isEncryptionAvailable: () => false } }); c.put(c.newId(), items); c.flush(); assert.deepStrictEqual(fs.readdirSync(d2), []);
});
test('the backup is another saved service, free ones first, and never one that just failed', () => {
  assert.strictEqual(backupFor(['gemini', 'openai', 'groq'], ['gemini']).id, 'groq'); assert.strictEqual(backupFor(['gemini', 'openai'], ['gemini']).id, 'openai'); assert.strictEqual(backupFor(['gemini'], ['gemini']), null);
  assert.strictEqual(voiceService(['mistral', 'groq'], 'mistral').id, 'groq'); assert.strictEqual(voiceService(['mistral'], 'mistral'), null);
});
test('voice typing: the recording goes to the service in its own format, and only real recordings are sent', async () => {
  const hits = []; const wav = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(400)]).toString('base64');
  const mk = (reply) => createGemini({ getKey: () => 'k', emit() {}, fetchImpl: async (url, o) => { hits.push({ url, o }); return new Response(JSON.stringify(reply)); } }); const { byId } = require('../src/providers');
  assert.deepStrictEqual(await mk({ text: ' hello ' }).transcribe(wav, byId('groq'), 'k'), { ok: true, text: 'hello' }); assert.ok(hits[0].url.endsWith('/openai/v1/audio/transcriptions') && hits[0].o.body.get('file').size > 400 && hits[0].o.headers.authorization === 'Bearer k');
  assert.strictEqual((await mk({ candidates: [{ content: { parts: [{ text: 'hi' }] } }] }).transcribe(wav, byId('gemini'), 'k')).text, 'hi');
  assert.strictEqual((await mk({}).transcribe('bm90IGEgc291bmQ=', byId('groq'), 'k')).ok, false); assert.strictEqual(hits.length, 2);
});
test('an opened chat carries on with its words', async () => {
  let sent = null; const g = createGemini({ getKey: () => 'k', emit() {}, fetchImpl: async (_u, o) => { sent = JSON.parse(o.body).contents; return new Response('data: {"candidates":[{"content":{"parts":[{"text":"a"}]}}]}\n\n'); } });
  g.load([{ kind: 'user', text: 'unanswered' }, ...items]); await g.ask('next'); assert.deepStrictEqual(sent.map((m) => m.role + ':' + m.parts[0].text), ['user:secret plan', 'model:ok', 'user:next']);
});
test('what the music helper says is cleaned', () => {
  assert.strictEqual(read('nonsense'), null); const s = read(JSON.stringify({ title: 'x'.repeat(900), playing: 'yes', pos: -4, len: 1e12, vol: 300, art: '<svg>' })); assert.strictEqual(s.title.length, 300); assert.strictEqual(s.playing, false); assert.strictEqual(s.pos, 0); assert.strictEqual(s.vol, 100); assert.ok(!('art' in s));
});
