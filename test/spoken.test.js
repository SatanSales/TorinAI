// What can be done by saying it on a call: read by the app, repeated back, and done only after a spoken yes.
const test = require('node:test'); const assert = require('node:assert');
const { createSpoken } = require('../src/spoken'); const S = require('../src/schedule'); const { createLocalCall } = require('../src/localcall');
const NOON = new Date(2026, 11, 23, 12, 0).getTime();
function rig() { const did = [], t = { now: NOON }; const s = createSpoken({ now: () => t.now, plan: { heard: (x) => S.heard(x, t.now), run: async (op, a) => { did.push([op, a.text, a.time]); return { ok: true }; } }, start: async (g) => { did.push(['task', g]); return { ok: true }; },
  memory: { asked: (x) => { const m = /^remember (?:that )?(.+)/i.exec(x); return m ? { offer: { id: '1', text: m[1], old: null } } : null; }, run: async (op, a) => { did.push([op, a.how]); return { saved: a.how !== 'no' }; } } }); return { s, did, t, say: async (x) => ((await s.hear(x)) || {}).say }; }
test('a reminder is repeated back and saved only after a yes', async () => {
  const r = rig(); assert.strictEqual(await r.say('Remind me to call Anna at 5.'), 'Call Anna, today at 5 PM. Save it?'); assert.deepStrictEqual(r.did, []); assert.strictEqual(await r.say('Yes, please.'), 'Saved.'); assert.deepStrictEqual(r.did, [['reminder-save', 'Call Anna', new Date(2026, 11, 23, 17).getTime()]]);
  assert.strictEqual(await r.say('yes'), undefined); await r.say('remind me to call Anna at 5'); assert.strictEqual(await r.say('No.'), 'Okay, I left it.'); await r.say('remind me to call Anna at 5'); assert.strictEqual(await r.say('No, I meant 6'), 'Call Anna, today at 6 PM. Save it?'); await r.say('remind me to call Anna at 5'); r.t.now += 61000; assert.strictEqual(await r.say('yes'), undefined); assert.strictEqual(r.did.length, 1);
  assert.match(await r.say('remind me to call Anna'), /time/);
});
test('talk that only begins with yes, or is about something else, saves nothing', async () => {
  const r = rig(); await r.say('remind me to call Anna at 5'); assert.strictEqual(await r.say('Yes but first tell me how the weather usually is in Oslo'), undefined); assert.deepStrictEqual(r.did, []); assert.strictEqual(await r.say('My friend said remind me to call'), undefined);
});
test('memories, to-dos and tasks work the same way, and a wrong app can be put right', async () => {
  const r = rig(); assert.match(await r.say('Remember that my dog is called Rex'), /my dog is called Rex\. Save it\?$/); await r.say('yes'); assert.match(await r.say('add milk to my list'), /Add milk/); await r.say('yep'); assert.match(await r.say('Start a task to list every date in my notes'), /^Start a task: list every date in my notes\. Shall I\?$/); await r.say('go ahead');
  assert.deepStrictEqual(r.did, [['answer', 'save'], ['todo-add', 'Milk', undefined], ['task', 'list every date in my notes']]); assert.strictEqual(await r.s.hear('No, I meant Spotify'), null); r.s.opened(); assert.deepStrictEqual(await r.s.hear('No, I meant Spotify.'), { words: 'open Spotify' });
});
test('one failure in a call is said and the call goes on; three in a row end it', async () => {
  const sent = []; let bad = true; const c = createLocalCall({ speech: { check: async () => {}, words: async () => { if (bad) throw new Error('too long'); return 'hi'; } }, model: () => 'm', talk: async (x) => { x.onText('Hello.'); return { ok: true }; }, emit: (m) => sent.push(m) }); const WAV = Buffer.from('RIFF' + 'x'.repeat(200)).toString('base64');
  c.start(); await new Promise((r) => setTimeout(r, 20)); await c.hear(WAV); await c.hear(WAV); assert.ok(c.active()); bad = false; await c.hear(WAV); assert.ok(sent.some((m) => m.text === 'Hello.')); bad = true; await c.hear(WAV); await c.hear(WAV); assert.ok(c.active()); await c.hear(WAV); assert.ok(!c.active());
});
test('without a time nothing is saved, a yes is told so, and the time alone finishes it', async () => {
  const r = rig(); assert.match(await r.say('remind me to call Anna'), /time/); assert.match(await r.say('Yes, save it.'), /Nothing is saved yet/); assert.strictEqual(await r.say('At 5.'), 'Call Anna, today at 5 PM. Save it?'); await r.say('yes'); assert.strictEqual(r.did.length, 1);
  assert.match(await r.say('Save it.'), /nothing waiting/); assert.strictEqual(r.did.length, 1);
});
test('the model\'s claim that it saved something is never said aloud; ordinary answers are', async () => {
  const run = async (text) => { const sent = []; const c = createLocalCall({ speech: { check: async () => {} }, model: () => 'm', jobs: { forget() {} }, talk: async (x) => { x.onText(text); return { ok: true }; }, emit: (m) => sent.push(m) }); c.start(); await new Promise((r) => setTimeout(r, 15)); c.stop(); return sent.filter((m) => m.state === 'speak').map((m) => m.text).join(' '); };
  for (const t of ["I've got that reminder saved for you.", 'Your reminder is set.', "I've added it to your list.", 'I have saved that.', 'I set a reminder for five.', 'Okay, the task has been created.']) assert.match(await run(t), /^I have not saved or started anything/, t);
  for (const t of ['The sun has set.', 'You can set a timer on your phone.', 'That is a good idea.', 'The first computer was created in the forties.', 'I think Paris is lovely.']) assert.strictEqual(await run(t), t);
});
test('numbers are written out, because the voice leaves out digits', () => {
  const { spell } = require('../src/say'); for (const [a, b] of [['Today at 5 PM', 'Today at five PM'], ['5:30', 'five thirty'], ['1,250 people', 'one thousand two hundred fifty people'], ['2.5 GB, 40%', 'two point five GB, forty percent'], ['the 21st', 'the twenty first'], ['in 2026', 'in twenty twenty six']]) assert.strictEqual(spell(a), b); assert.ok(!/\d/.test(spell('0800 99999999999999 12:07 $3.50 v1.2.3')));
});
