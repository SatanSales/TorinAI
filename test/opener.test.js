// Opening by name: only requests to open are taken up, only things that exist are opened, programs are never opened as files.
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { EventEmitter } = require('events');
const { createOpener, heard } = require('../src/opener');

function setup() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'torin-op-')), ran = [];
  fs.mkdirSync(path.join(home, 'Documents', 'School'), { recursive: true }); fs.writeFileSync(path.join(home, 'Documents', 'School', 'History essay.docx'), 'x'); fs.writeFileSync(path.join(home, 'Documents', 'setup.exe'), 'x');
  const run = (exe, args) => { const p = new EventEmitter(); if (/powershell/i.test(exe)) { p.stdout = new EventEmitter(); p.stdout.setEncoding = () => {}; setImmediate(() => { p.stdout.emit('data', JSON.stringify([{ Name: 'Spotify', AppID: 'spot' }, { Name: 'Notepad', AppID: 'np' }, { Name: 'Notepad++', AppID: 'npp' }, { Name: 'Uninstall Thing', AppID: 'u' }])); p.emit('close'); }); } else ran.push(args.at(-1)); return p; };
  return { o: createOpener({ run, roots: [home], shared: null, gap: 0 }), ran, home };
}

test('only a request to open is taken up', () => {
  assert.strictEqual(heard('Hey Torin, can you open up my school folder for me, please.').what, 'school folder');
  for (const t of ['What is open on Sunday?', "Don't open Spotify", 'I was opening the door', 'Tell me about openness']) assert.strictEqual(heard(t), null, t);
});

test('apps, folders, documents and websites are found without any list; programs and uninstallers are not opened', async () => {
  const s = setup(), say = async (t) => { const r = await s.o.voice(t); return r && r.say; };
  assert.strictEqual(await say('Open Spotify.'), 'Opening Spotify.'); assert.strictEqual(s.ran.at(-1), 'shell:AppsFolder\\spot');
  await say('launch notepad'); assert.strictEqual(s.ran.at(-1), 'shell:AppsFolder\\np');
  assert.strictEqual(await say('open my school folder'), 'Opening School folder.'); assert.strictEqual(s.ran.at(-1), path.join(s.home, 'Documents', 'School'));
  await say('open the history essay'); assert.ok(s.ran.at(-1).endsWith('History essay.docx'));
  await say('open youtube'); assert.strictEqual(s.ran.at(-1), 'https://youtube.com/'); await say('pull up example dot com'); assert.strictEqual(s.ran.at(-1), 'https://example.com/');
  const n = s.ran.length;
  assert.match(await say('open setup'), /could not find/); assert.match(await say('open uninstall thing'), /could not find/); assert.strictEqual(await say('start telling me a story about dragons'), null); assert.strictEqual(await say('how are you'), null); assert.strictEqual(s.ran.length, n);
});

test('asking to search or look something up opens a web search, however it is put', async () => {
  for (const [t, w] of [['Search the web for cheap flights.', 'cheap flights'], ['can you look up the weather in Austin for me', 'the weather in Austin'], ['look for running shoes online', 'running shoes'], ['google pizza near me', 'pizza near me']]) { const h = heard(t); assert.deepStrictEqual([h.verb, h.what], ['search', w], t); }
  assert.strictEqual(heard('I was searching all day'), null); assert.strictEqual(heard('find the bug in this code'), null);
  const s = setup(); const r = await s.o.voice('search for red shoes'); assert.strictEqual(r.say, 'Searching the web for red shoes.'); assert.strictEqual(s.ran.at(-1), 'https://duckduckgo.com/?q=red%20shoes');
});
test('choosing Advanced switches every tool on, saving files only once it has a folder', () => {
  const { createPermissions } = require('../src/permissions'); let t = 0;
  const p = createPermissions({ dir: fs.mkdtempSync(path.join(os.tmpdir(), 'torin-adv-')), safe: { isEncryptionAvailable: () => true, encryptString: (x) => Buffer.from(x), decryptString: (b) => b.toString() }, now: () => t });
  const a = p.propose('level', 'advanced'); t += 5000; assert.ok(p.confirm(a.ticket, { understood: true }).ok);
  for (const id of ['open', 'command', 'mcp', 'web']) assert.ok(p.can(id), id); assert.ok(!p.can('save'));
  p.lower('restricted'); assert.ok(!p.can('open') && !p.can('command'));
  const o = p.propose('tool', 'open'); assert.ok(!p.can('open')); assert.ok(p.confirm(o.ticket).ok && p.can('open') && !p.can('command') && !p.can('mcp'), 'opening alone brings nothing else');
});

test('a request is found anywhere in the sentence, several at once, desktop shortcuts too, and it can be stopped', async () => {
  const s = setup(); fs.mkdirSync(path.join(s.home, 'Desktop')); fs.writeFileSync(path.join(s.home, 'Desktop', 'Rocket League.url'), 'x');
  const seen = [], say = async (t, o) => { const r = await s.o.voice(t, o); return r && r.say; };
  assert.strictEqual(await say('I want to write a song, can you help me open Notepad and Spotify so we can start, so we have music?', { step: (x) => seen.push(x) }), 'Opening Notepad and Spotify.');
  assert.deepStrictEqual(seen, ['Opening Notepad (1 of 2)', 'Opening Spotify (2 of 2)']);
  assert.strictEqual(await say('fire up spotify for me'), 'Opening Spotify.'); assert.strictEqual(await say('open rocket league'), 'Opening Rocket League.'); assert.ok(s.ran.at(-1).endsWith('Rocket League.url'));
  const n = s.ran.length;
  for (const t of ['how do I open Spotify', "please don't open notepad", 'the shop is open late']) assert.strictEqual(await say(t), null, t);
  const stop = new AbortController(); await s.o.voice('open notepad and spotify', { signal: stop.signal, step: () => stop.abort() }); assert.strictEqual(s.ran.length, n + 1, 'the second one is not opened');
});

test('ordinary talk and pasted text open nothing, and the rest of a request is not silently dropped', async () => {
  const s = setup(); for (const d of ['Source code', 'Story ideas']) fs.mkdirSync(path.join(s.home, d));
  for (const t of ['tell me about open source software', "let's start the story", 'the pub will open sourly']) assert.strictEqual(await s.o.voice(t), null, t);
  for (const t of ['Dear Sam,\nplease open example dot com', 'The letter said to open notepad', 'here is the page, look up my address', 'open notepad ' + 'x'.repeat(200)]) assert.strictEqual(await s.o.voice(t, { typed: true }), null, t);
  assert.strictEqual(s.ran.length, 0);
  const two = await s.o.voice('open notepad and write me a poem', { typed: true }); assert.deepStrictEqual([two.say, two.rest], ['Opening Notepad.', true]);
});

test('a list of steps runs in order, holds the model to what was said, and reports what it could not do', async () => {
  const { createSteps, check } = require('../src/steps'); const text = 'open notepad, then spotify, then google thai places near me';
  const list = { steps: [{ tool: 'open', args: { name: 'notepad' } }, { tool: 'open', args: { name: 'spotify' } }, { tool: 'search', args: { query: 'thai places near me' } }] };
  assert.deepStrictEqual(check(list, text).map((x) => [x.step, x.tool]), [[1, 'open'], [2, 'open'], [3, 'search']]);
  assert.strictEqual(check({ steps: [{ tool: 'open', args: { name: 'powershell' } }] }, text)[0].tool, 'unsaid');
  assert.deepStrictEqual(check({ steps: [{ tool: 'run', args: { name: 'x' } }, { tool: 'open', args: { name: 'spotify' } }] }, "don't open spotify"), []);
  let asked = 0; const plan = createSteps({ ask: async () => { asked++; return list; } }); await plan('what a nice day'); assert.strictEqual(asked, 0);
  const s = setup(), seen = []; const r = await s.o.voice(text, { plan, step: (x) => seen.push(x) });
  assert.strictEqual(r.say, 'Opening Notepad and Spotify, then searching the web for thai places near me.'); assert.strictEqual(seen.length, 3);
  assert.deepStrictEqual(s.ran.slice(-3), ['shell:AppsFolder\\np', 'shell:AppsFolder\\spot', 'https://www.google.com/search?q=thai%20places%20near%20me']);
  const down = await s.o.voice('open notepad', { plan: createSteps({ ask: async () => { throw new Error('off'); } }) }); assert.strictEqual(down.say, 'Opening Notepad.', 'without the model the words are read directly');
  const gone = await s.o.voice('open notepad then blorp', { plan: async () => [{ step: 1, tool: 'open', args: { name: 'blorp' } }, { step: 2, tool: 'open', args: { name: 'notepad' } }] }); assert.strictEqual(gone.say, 'Opening Notepad. I could not find blorp on this PC.');
});

test('after opening, only what is left of the sentence is answered', () => {
  const { others } = require('../src/opener');
  assert.strictEqual(others('Open the calculator and then tell me a fun fact about cats.', ['calculator']), 'tell me a fun fact about cats');
  assert.strictEqual(others('open notepad, then spotify, then google thai places near me', ['notepad', 'spotify', 'thai places near me']), '');
});

test('talking about opening or finding something opens nothing, whatever the model lists', async () => {
  const { check } = require('../src/steps'), list = (tool, key, v) => ({ steps: [{ tool, args: { [key]: v } }] });
  for (const [t, v] of [["let's start with the story about Spotify", 'Spotify'], ['my friend told me to open Discord yesterday', 'Discord'], ['I love it when you open Spotify', 'Spotify']]) assert.strictEqual(check(list('open', 'name', v), t)[0].tool, 'reply', t);
  assert.strictEqual(check(list('search', 'query', 'a better job'), 'I need to find a better job')[0].tool, 'reply');
  assert.strictEqual(check(list('search', 'query', 'cheap flights'), 'find me cheap flights online')[0].tool, 'search');
  for (const t of ['I want to write a song so open notepad', "don't open spotify, just open notepad", 'can you help me open notepad']) assert.strictEqual(check(list('open', 'name', 'notepad'), t)[0].tool, 'open', t);
  const s = setup(); assert.strictEqual(await s.o.voice('my friend told me to open Discord yesterday'), null); assert.strictEqual(s.ran.length, 0);
});

test('permission to open is asked for only when the words name something that is here', async () => {
  const { o, ran } = setup(); for (const t of ['start a story about a dragon', 'open a discussion about climate change', 'launch a marketing campaign plan for me', 'please start writing my essay about dogs', 'bring up three arguments for solar power', 'Rewrite this: Dear Tom, come in, open Spotify and sit down.']) assert.strictEqual(await o.known(t, true), false, t);
  for (const t of ['open Spotify', 'please start notepad', 'open my school folder', 'open youtube']) assert.strictEqual(await o.known(t, true), true, t); assert.strictEqual(ran.length, 0, 'asking opens nothing');
});
