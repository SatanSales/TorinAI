// The real voice of this PC, if it is set up: does it leave words out? The engine itself reports skipped words, and the speech recognition of TorinAI writes
// down what it hears. node test/harness/voice.js [speech folder]
const fs = require('fs'), os = require('os'), path = require('path'), { spawn, spawnSync } = require('child_process');
const { createSay, words } = require('../../src/say'), { createSpeech } = require('../../src/speech'), { VOICE } = require('../../src/catalog');
const dir = process.argv[2] || path.join(process.env.APPDATA, 'TorinAI', 'speech');
const LINES = [['You have three questions and two reminders.', 'questions reminders'], ['Take it out after twenty minutes.', 'minutes'], ['He repaired the bikes and cleaned the garage.', 'repaired'], ['She asked whether the tickets were refunded.', 'tickets refunded'], ['The shops are closed on Sundays.', 'sundays'], ['Boil the potatoes (about ten minutes) and drain them.', 'about minutes drain'],
  ['He said "yesterday" and left.', 'yesterday left'], ['Choose bread and/or butter.', 'bread butter'], ['Salt & pepper + water.', 'salt and pepper plus water'], ['It is 20 \u00b0C outside.', 'degrees celsius'], ['Open the PDF on your PC.', 'pdf pc'], ['Vermeer painted it in Delft.', 'painted'], ['TorinAI has opened the calculator.', 'opened calculator'], ['He withdrew the money on the 3rd.', 'withdrew third|3rd']];
const HARD = ['Tchaikovsky, Lefebvre & Djimi met at the Caf\u00e9 (Rio de Janeiro) \u2014 "wow"!', 'C:\\Users\\x\\file.pdf is 3.5MB; see torin@example.com, #3 or [1].', "Rock'n'roll in the '90s, the shops' doors, 'tis O'Neill's.", '1. **Boil** the `water` _slowly_ ~10 min @ 90%\u2026', 'WW2 & World War II: 1939\u20131945 = 6 years', 'He\u2019s 1/2 there <maybe> {ok} a|b a^b x*y $5 \u20ac5 -5 +5'];
// 24 000 to 16 000 samples a second, which the recognition wants
const wav = (d) => { const n = Math.floor(d.length / 3), o = Buffer.alloc(44 + n * 2); o.write('RIFF'); o.writeUInt32LE(36 + n * 2, 4); o.write('WAVEfmt ', 8); o.writeUInt32LE(16, 16); o.writeUInt16LE(1, 20); o.writeUInt16LE(1, 22); o.writeUInt32LE(16000, 24); o.writeUInt32LE(32000, 28); o.writeUInt16LE(2, 32); o.writeUInt16LE(16, 34); o.write('data', 36); o.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) { const x = i * 1.5, a = Math.floor(x), s = d.readInt16LE(a * 2), t = d.readInt16LE(Math.min(d.length / 2 - 1, a + 1) * 2); o.writeInt16LE(Math.round(s + (t - s) * (x - a)), 44 + i * 2); } return o; };
module.exports = { wav, LINES, HARD };
if (require.main === module) (async () => {
  const skipped = []; let bad = 0;
  const say = createSay({ dir, run: (exe, args, o) => { const p = spawn(exe, args, { ...o, stdio: ['ignore', 'ignore', 'pipe'] }); p.stderr.setEncoding('utf8'); p.stderr.on('data', (d) => skipped.push(...(d.match(/OOV word skipped: .*/g) || []))); return p; } }), ear = createSpeech({ dir });
  if (!say.ready() || !ear.ready()) return console.log('NOT RUN: the voice or the speech recognition is not set up on this PC.');
  for (const [t, want] of LINES) { const h = await ear.words(wav(await say.sound(t))), low = h.toLowerCase().replace(/[^a-z0-9 |]/g, ' '), miss = want.split(' ').filter((w) => !w.split('|').some((x) => low.includes(x))); if (miss.length) bad++; console.log(miss.length ? 'BAD' : 'ok ', t, '->', h, miss.length ? '| not heard: ' + miss : ''); }
  for (const t of HARD) { await say.sound(t); console.log('    ', words(t)); }
  console.log(LINES.length - bad + ' of ' + LINES.length + ' heard right; words the engine left out in ' + (LINES.length + HARD.length) + ' sentences: ' + skipped.length, skipped.slice(0, 20).join(' / ')); process.exit(bad || skipped.length ? 1 : 0);
})();
