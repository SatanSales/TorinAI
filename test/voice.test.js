// The natural voice says every word. The engine speaks only words in its list and leaves out the others without a message; it also leaves out a word with a
// bracket, a quotation mark or a slash next to it. A small made-up list stands for the real one here. With the real one: node test/harness/voice.js
const test = require('node:test'), assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), { EventEmitter } = require('events');
const LIST = `the ð i\nshops ʃ ˈ ɑ p s\nminute m ˈ ɪ n ə t\nopen ˈ O p ᵊ n\nticket t ˈ ɪ k ə t\ncity s ˈ ɪ ɾ i\nbox b ˈ ɑ k s\nwork w ˈ ɜ ɹ k\nneed n ˈ i d\nuse j ˈ u z\nstart s t ˈ ɑ ɹ t\ncountry k ˈ ʌ n t ɹ i\nwith w ɪ ð\ndrew d ɹ ˈ u\nmake m ˈ A k\nwater w ˈ ɔ ɾ ə ɹ\nand æ n d\nplus p l ˈ ʌ s\nequals ˈ i k w ᵊ l z\nof ʌ v\ntwo t ˈ u\nten t ˈ ɛ n\nin ɪ n\nai ˈ A ˌ I\nphone f ˈ O n\nfile f ˈ I l\n`;
const map = new Map(LIST.trim().split('\n').map((l) => [l.slice(0, l.indexOf(' ')), l.slice(l.indexOf(' ') + 1)])), find = (w) => map.get(w) || '';

test('the list of the voice is found again word by word, also where it is not in order', () => {
  const { lookup } = require('../src/sounds'), f = lookup(Buffer.from(LIST)); for (const [w, x] of map) assert.strictEqual(f(w), x, w); for (const w of ['', 'a', 'th', 'thee', 'min', 'minut', 'zzz', 'open ']) assert.strictEqual(f(w), '', w);
  const g = lookup(Buffer.from('b x\nab y\nabc z\nabcd q\nabd r\nabc2 s\nb2 t')); assert.deepStrictEqual(['b', 'ab', 'abc', 'abcd', 'abd', 'abc2', 'b2'].map(g), ['x', 'y', 'z', 'q', 'r', 's', 't']);
});
test('a missing form is made from the listed word, by the rules of the language', () => {
  const { createSounds } = require('../src/sounds'), s = createSounds(find), is = (w, x) => assert.strictEqual(s.of(w), x, w);
  is('minutes', 'm ˈ ɪ n ə t s'); is('opened', 'ˈ O p ᵊ n d'); is('opening', 'ˈ O p ᵊ n ɪ ŋ'); is('cities', 's ˈ ɪ ɾ i z'); is('boxes', 'b ˈ ɑ k s ᵻ z'); is('worked', 'w ˈ ɜ ɹ k t'); is('needed', 'n ˈ i d ᵻ d'); is('used', 'j ˈ u z d'); is('making', 'm ˈ A k ɪ ŋ');
  is('started', 's t ˈ ɑ ɹ ɾ ᵻ d'); is('ticketed', 't ˈ ɪ k ə ɾ ᵻ d'); is("country's", 'k ˈ ʌ n t ɹ i z'); is('withdrew', 'w ɪ ð d ɹ ˈ u'); is('Water', 'w ˈ ɔ ɾ ə ɹ');
});
test('abbreviations are said letter by letter, joined names part by part, and no word at all stays silent', () => {
  const { createSounds } = require('../src/sounds'), s = createSounds(find);
  assert.strictEqual(s.of('PC'), 'p ˈ i s ˈ i'); assert.strictEqual(s.of('PDFs'), 'p ˈ i d ˈ i ˈ ɛ f s'); assert.strictEqual(s.of('html'), s.of('HTML')); assert.ok(s.of('TorinAI').endsWith('ˈ A ˌ I')); assert.strictEqual(s.of('iPhone'), 'ˈ I f ˈ O n');
  const known = new Set(';:,.!?—…"()“” ̃ʣʥʦʨᵝꭧAIOQSTWYᵊabcdefhijklmnopqrstuvwxyzɑɐɒæβɔɕçɖðʤəɚɛɜɟɡɥɨɪʝɯɰŋɳɲɴøɸθœɹɾɻʁɽʂʃʈʧʊʋʌɣɤχʎʒʔˈˌːʰʲ↓→↗↘ᵻ'); // the signs the voice was made with
  for (const w of ['Tchaikovsky', 'Austerlitz', 'Lefebvre', 'Djimi', 'Giuseppe', 'Rostow', 'Nguyen', 'Xhosa', 'Kyrgyzstan', 'Llanfair', 'qi', 'zzz', 'q', 'hmm', "O'Neill", 'Wrocław', 'x'.repeat(40), 'constructor', '__proto__', 'toString']) for (const p of w.match(/[A-Za-z']+/g)) { const x = s.of(p); assert.ok(x, p); for (const c of x.replace(/ /g, '')) assert.ok(known.has(c), p + ' ' + c); assert.ok(/[AIOWYiuɑɔəɛɜɪʊʌæᵊᵻ]/.test(x), p); }
});
test('signs next to a word do not swallow it, and signs with a meaning are said', () => {
  const { words } = require('../src/say'), is = (a, b) => assert.strictEqual(words(a), b, a);
  is('Boil it (about ten minutes).', 'Boil it, about ten minutes.'); is('She said "water" and \u2018tea\u2019.', 'She said water and tea.'); is('It\u2019s the shop\u2019s door.', "It's the shop's door."); is('and/or', 'and or'); is('salt & water', 'salt and water'); is('2 + 2 = 4', 'two plus two equals four'); is('[water] {x} <b>', 'water, x, b');
  is('Dvo\u0159\u00e1k and S\u00e3o Paulo', 'Dvorak and Sao Paulo'); is('20 \u00b0C', 'twenty degrees Celsius'); is('70\u00b0F', 'seventy degrees Fahrenheit'); is('\u20ac5 and \u00a31', 'five euros and one pound'); is('It is -5 now', 'It is minus five now'); is('5 km at 30 km/h', 'five kilometers at thirty kilometers per hour'); is('1 kg, 8GB', 'one kilogram, eight gigabytes'); is('World War II', 'World War two'); is('a - b', 'a, b'); is('C:\\files\\x', 'C: files x'); is('~10', 'about ten'); is('#3', 'number three'); is('10\u201320 people', 'ten to twenty people'); is('555-1234', 'five hundred fifty five-twelve thirty four'); is('me@x.com', 'me at x dot com');
  is('1/2 cup, 1\u00bd cups, 24/7', 'one half cup, one and one half cups, twenty four seven'); is('the 1990s and the 80s', 'the nineteen nineties and the eighties'); is('$x^2 = 9$ costs $5 or $6', 'x squared equals nine costs five dollars or six dollars'); is('5 km\u00b2, 3 \u00d7 4', 'five kilometers squared, three times four');
  is('5:30 PM', 'five thirty PM'); is('$3.50', 'three dollars fifty'); is('No. (Yes.)', 'No. Yes.'); is('\ud83d\ude00', ''); is('well-known wi-fi', 'well-known wi-fi'); is('--output-filename=x', 'output-filename equals x');
});
test('the program gets the missing words of a sentence in a short list of their own, which is gone afterwards; long numbers are not cut off', async () => {
  const sum = (x) => crypto.createHash('sha256').update(x).digest('hex'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'torin-vw-')), v = path.join(dir, 'v'); fs.mkdirSync(path.join(v, 'model'), { recursive: true }); fs.writeFileSync(path.join(v, 'e.exe'), 'x'); fs.writeFileSync(path.join(v, 'model', 'lexicon-us-en.txt'), LIST);
  const got = []; const run = (exe, args, o) => { const lex = args.find((a) => a.startsWith('--kokoro-lexicon=')).split('=')[1].split(','); got.push({ text: args.at(-1), more: lex[1] ? fs.readFileSync(path.join(o.cwd, lex[1]), 'utf8') : '', name: lex[1] || '' }); const b = Buffer.alloc(24); b.write('data', 12); b.writeUInt32LE(4, 16); fs.writeFileSync(path.join(o.cwd, args.find((a) => /output-filename/.test(a)).split('=')[1]), b); const p = new EventEmitter(); setImmediate(() => p.emit('close', 0)); return p; };
  const say = require('../src/say').createSay({ dir, run, about: { folder: ['v'], exe: 'e.exe', list: 'model/lexicon-us-en.txt', files: { 'e.exe': sum('x'), 'model/lexicon-us-en.txt': sum(LIST) }, speakers: { heart: 1, puck: 2 }, args: (at) => ['--kokoro-lexicon=' + at('model/lexicon-us-en.txt')] } });
  await say.sound('Open the box in ten minutes.'); assert.strictEqual(got[0].more, 'minutes m ˈ ɪ n ə t s\n'); assert.match(got[0].name, /^torin-say-[0-9a-f]{16}\.txt$/); await say.sound('Open the water'); assert.strictEqual(got[1].name, '', 'nothing missing, no list');
  await say.sound('1,234,567 and '.repeat(20) + 'water.'); assert.ok(got[2].text.endsWith('and water.'), 'the end is still there'); assert.deepStrictEqual(fs.readdirSync(v).sort(), ['e.exe', 'model']);
});
