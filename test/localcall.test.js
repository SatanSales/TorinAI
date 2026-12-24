// A voice call on this PC: what is said is written down here, answered sentence by sentence, can be interrupted, and goes to no other service.
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { createLocalCall, cut } = require('../src/localcall');
const { createSpeech, clean } = require('../src/speech');
const { createGemini } = require('../src/gemini');

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const WAV = Buffer.from('RIFF' + 'x'.repeat(200)).toString('base64');
function setup({ words = 'hello there', reply = ['Hi. ', 'How are', ' you?'], ok = true } = {}) {
  const sent = [], asked = [];
  const call = createLocalCall({ speech: { check: async () => {}, words: async () => words }, model: () => 'm',
    talk: async (x) => { asked.push(x.history.map((h) => h.role + ':' + h.text)); if (!ok) return { ok: false, text: 'no answer' }; reply.forEach(x.onText); return { ok: true }; }, emit: (m) => sent.push(m) });
  return { call, sent, asked, states: () => sent.map((m) => m.state + (m.text ? ' ' + m.text : '')) };
}

test('sentences are spoken as soon as they are whole, and the call remembers what was said', async () => {
  assert.deepStrictEqual(cut('One. Two is 2.5 long! And thr'), { parts: ['One.', 'Two is 2.5 long!'], rest: 'And thr' });
  const t = setup(); assert.ok(t.call.start().ok); await tick(); assert.ok(t.call.start().error);
  assert.deepStrictEqual(t.states(), ['begin', 'live', 'speak Hi.', 'speak How are you?', 'turn']);
  await t.call.hear(WAV); assert.ok(t.states().includes('heard hello there'));
  assert.ok(t.asked[1].includes('model:Hi. How are you?') && t.asked[1].at(-1) === 'user:hello there', JSON.stringify(t.asked[1]));
  t.call.stop(); assert.strictEqual(t.sent.at(-1).state, 'end'); assert.ok(!t.call.active());
});

test('silence is not sent to the model, noise notes are dropped, a broken recording is ignored, and a dead model ends the call', async () => {
  assert.strictEqual(clean(' [BLANK_AUDIO] (music) '), ''); assert.strictEqual(clean('Open (laughs) it'), 'Open it');
  const t = setup({ words: '' }); t.call.start(); await tick(); await t.call.hear(WAV); await t.call.hear('not a recording'); assert.strictEqual(t.asked.length, 1); assert.strictEqual(t.sent.at(-1).state, 'unheard'); t.call.stop();
  const d = setup({ ok: false }); d.call.start(); await tick(); assert.deepStrictEqual(d.states(), ['begin', 'live', 'end no answer']);
});

test('pressing to talk stops the answer that is on its way', async () => {
  const sent = []; let go, signal;
  const call = createLocalCall({ speech: { check: async () => {}, words: async () => 'x' }, model: () => 'm', talk: (x) => { signal = x.signal; return new Promise((r) => { go = () => { x.onText('Too late. '); r({ ok: true }); }; }); }, emit: (m) => sent.push(m) });
  call.start(); await tick(); call.hush(); assert.ok(signal.aborted); go(); await tick(); assert.ok(!sent.some((m) => m.state === 'speak')); call.stop();
});

test('the reply of a call is asked only of the model on this PC, whatever service is chosen for the chat', async () => {
  const urls = []; let body;
  const chat = createGemini({ getKey: () => 'a-cloud-key', emit: () => {}, getService: () => ({ id: 'gemini' }), fetchImpl: async (url, o) => { urls.push(url); body = o; return new Response('data: {"choices":[{"delta":{"content":"Yes."}}]}\n\ndata: [DONE]\n\n'); } });
  let said = ''; const r = await chat.talk({ model: 'm', system: 's', history: [{ role: 'user', text: 'hi' }], signal: new AbortController().signal, onText: (t) => { said += t; } });
  assert.ok(r.ok); assert.strictEqual(said, 'Yes.'); assert.deepStrictEqual(urls, ['http://127.0.0.1:11434/v1/chat/completions']); assert.ok(!JSON.stringify(body.headers).includes('a-cloud-key'));
});

test('the speech program is not started when its files are not the known ones', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'torin-sp-')); let ran = 0;
  const s = createSpeech({ dir, run: () => { ran++; } }); assert.ok(!s.ready());
  fs.mkdirSync(path.join(dir, 'whisper', 'Release'), { recursive: true }); fs.writeFileSync(path.join(dir, 'whisper', 'Release', 'whisper-cli.exe'), 'something else'); fs.writeFileSync(path.join(dir, 'ggml-base.en-q5_1.bin'), 'x');
  assert.ok(s.ready()); await assert.rejects(s.words(Buffer.from('RIFF')), /missing or were changed/); assert.strictEqual(ran, 0);
});

test('with the natural voice the sentences are voiced in order; if it fails the words still arrive for the screen to read', async () => {
  const sent = []; let n = 0;
  const call = createLocalCall({ speech: { check: async () => {}, words: async () => 'x' }, model: () => 'm', emit: (m) => sent.push(m),
    voice: { ready: () => true, sound: async (t) => { await tick(n++ ? 1 : 30); if (t === 'Three.') throw new Error('no'); return Buffer.from(t); } },
    talk: async (x) => { ['One. ', 'Two. ', 'Three.'].forEach(x.onText); return { ok: true }; } });
  call.start(); await tick(120); call.stop();
  const said = sent.filter((m) => m.state === 'speak').map((m) => m.text + (m.data ? '+' : '-'));
  assert.deepStrictEqual(said, ['One.+', 'Two.+', 'Three.-']); assert.ok(sent.findIndex((m) => m.state === 'turn') > sent.findIndex((m) => m.text === 'Three.'));
});

test('the voice program gets only plain words, and is not started when its files are not the known ones', async () => {
  const { createSay, plain, samples } = require('../src/say'); let ran = 0;
  assert.strictEqual(plain('--output-filename=x \u201cHi\u201d \u2014 it\u2019s me \ud83d\ude00'), 'output-filename=x "Hi" , it\'s me');
  const w = Buffer.alloc(48); w.write('RIFF', 0); w.write('WAVE', 8); w.write('fmt ', 12); w.writeUInt32LE(16, 16); w.write('data', 36); w.writeUInt32LE(4, 40); w.write('abcd', 44); assert.strictEqual(samples(w).toString(), 'abcd');
  const s = createSay({ dir: fs.mkdtempSync(path.join(os.tmpdir(), 'torin-vo-')), run: () => { ran++; } }); assert.ok(!s.ready()); await assert.rejects(s.sound('hello'), /missing or were changed/); assert.strictEqual(ran, 0);
});

test('the first piece of an answer may end at a comma, a short one does not', () => {
  const { opening } = require('../src/localcall');
  assert.deepStrictEqual(opening('I cannot browse your files, but I can'), { part: 'I cannot browse your files,', rest: 'but I can' }); assert.strictEqual(opening('Well, then we'), null); assert.strictEqual(opening('No commas here at all'), null);
});

test('the speech and voice programs get only short names, so a user name with accents does not matter; a missing Windows part is named', async () => {
  const { EventEmitter } = require('events'), crypto = require('crypto'), dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'torin-é-')), 'José 日本'), sum = crypto.createHash('sha256').update('x').digest('hex'), ran = []; fs.mkdirSync(path.join(dir, 'v'), { recursive: true }); for (const f of ['e.exe', 'm.bin', 'v/e.exe']) fs.writeFileSync(path.join(dir, f), 'x'); let code = 0;
  const run = (exe, args, o) => { ran.push({ args, cwd: o.cwd }); const p = new EventEmitter(); p.stdout = new EventEmitter(); p.stdout.setEncoding = () => {}; p.stdin = new EventEmitter(); p.stdin.end = () => {}; const w = args.find((a) => /output-filename/.test(a)); if (w) { const b = Buffer.alloc(24); b.write('data', 12); b.writeUInt32LE(4, 16); fs.writeFileSync(path.join(o.cwd, w.split('=')[1]), b); } setImmediate(() => p.emit('close', code)); return p; };
  const s = createSpeech({ dir, run, about: { folder: [], exe: 'e.exe', files: { 'e.exe': sum }, model: 'm.bin', modelSum: sum } }); assert.ok(await s.test());
  const v = require('../src/say').createSay({ dir, run, about: { folder: ['v'], exe: 'e.exe', files: { 'e.exe': sum }, speakers: { heart: 1, puck: 2 }, args: (at) => ['--m=' + at('model/m')] } }); assert.strictEqual((await v.sound('hi')).length, 4);
  for (const r of ran) { assert.ok(!/[^\x20-\x7e]/.test(r.args.join(' ')), r.args.join(' ')); assert.ok(r.cwd.startsWith(dir)); } assert.deepStrictEqual(fs.readdirSync(path.join(dir, 'v')), ['e.exe'], 'the sound file is gone');
  code = 0xC0000135; await assert.rejects(s.test(), (e) => e.runtime === true && /Visual C\+\+/.test(e.message));
});
