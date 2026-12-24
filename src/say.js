// Reads one sentence of a call in a natural voice, on this PC. One fixed program with fixed arguments; the sentence is one argument and no shell is
// involved. The program can only write a file: it goes next to the voice, is read, and is removed at once.
// The program cannot read a path with letters like é, so it starts in the folder of the voice and gets only short names. Its files are not signed, so they
// are checked against known fingerprints before it is started. They come from setup.js, after the person's yes.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { VOICE } = require('./catalog');
const { createSounds, lookup, signs, tidy } = require('./sounds');

// the voice leaves out digits without a word, so numbers are written out for it: "5:30 PM" becomes "five thirty PM"
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = ' ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
function count(n) {
  if (n < 20) return ONES[n]; if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''); if (n < 1000) return ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + count(n % 100) : '');
  for (const [size, name] of [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']]) if (n >= size) return count(Math.floor(n / size)) + ' ' + name + (n % size ? ' ' + count(n % size) : ''); return '';
}
const digits = (s) => [...s].map((x) => ONES[x]).join(' '), whole = (s) => (s.length > 12 || (s.length > 1 && s[0] === '0') ? digits(s) : count(Number(s)));
const ORD = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' }, nth = (s) => whole(s).replace(/[a-z]+$/, (w) => ORD[w] || (w.endsWith('y') ? w.slice(0, -1) + 'ieth' : w + 'th'));
const spell = (s) => s.replace(/\b\d{1,3}(?:,\d{3})+\b(?!\.\d)/g, (a) => whole(a.replace(/,/g, '')))
  .replace(/\b(\d{1,2}):(\d\d)\b/g, (_, h, m) => count(Number(h)) + (m === '00' ? '' : ' ' + (m[0] === '0' ? 'oh ' + ONES[m[1]] : count(Number(m)))))
  .replace(/\$(\d+)(?:\.(\d\d))?(?![\d.]*\d)/g, (_, a, b) => whole(a) + (a === '1' ? ' dollar' : ' dollars') + (b && b !== '00' ? ' ' + count(Number(b)) : ''))
  .replace(/\b(1\d|20)?(\d0)'?s\b/g, (_, a, b) => (a ? count(Number(a)) + ' ' : '') + (b === '00' ? 'hundreds' : count(Number(b)).replace(/y$/, 'ie') + 's'))
  .replace(/\b(1[1-9]|20)(\d\d)\b(?![.%]\d)/g, (_, a, b) => (a === '20' && b[0] === '0' ? 'two thousand' + (b === '00' ? '' : ' ' + ONES[b[1]]) : count(Number(a)) + ' ' + (b === '00' ? 'hundred' : b[0] === '0' ? 'oh ' + ONES[b[1]] : count(Number(b)))))
  .replace(/\b(\d+)(?:st|nd|rd|th)\b/gi, (_, a) => nth(a)).replace(/(\d+)\.(\d+)/g, (_, a, b) => whole(a) + ' point ' + digits(b)).replace(/(\d+) ?%/g, (_, a) => whole(a) + ' percent')
  .replace(/\d+/g, (a, at, all) => (/[A-Za-z]/.test(all[at - 1] || '') ? ' ' : '') + whole(a) + (/[A-Za-z]/.test(all[at + a.length] || '') ? ' ' : ''));

// only plain letters reach the program, and nothing that looks like a setting of it
const plain = (s) => String(s).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, ', ').replace(/\u2026/g, '...').replace(/[^\x20-\x7e]/g, ' ').replace(/[*_#`]/g, '').replace(/\s+/g, ' ').replace(/^[\s-]+/, '').trim();
// a sentence as the program gets it. Numbers written out make it longer, so only what comes in is limited
const words = (text) => plain(tidy(spell(plain(signs(String(text).slice(0, 400))))));

// loaded: the voice that stays loaded (loaded.js); place: the folder with its engine, which comes with TorinAI
function createSay({ dir, about = VOICE, run = spawn, loaded = null, place = () => path.dirname(require.resolve('sherpa-onnx-win-x64')) }) {
  const home = path.join(dir, ...about.folder), at = (n) => path.join(home, ...n.split('/'));
  let checked = false, sounds = null, genuine = null;
  // the word list of the voice, read once
  const known = () => (sounds = sounds || createSounds(lookup(fs.readFileSync(at(about.list)))));
  const print = (f) => new Promise((res, rej) => { const h = crypto.createHash('sha256'), s = fs.createReadStream(f); s.on('data', (d) => h.update(d)); s.on('error', rej); s.on('end', () => res(h.digest('hex'))); });
  async function check() {
    if (checked) return;
    for (const [n, want] of Object.entries(about.files)) if (await print(at(n)).catch(() => '') !== want) throw new Error('The voice files on this PC are missing or were changed.');
    checked = true;
  }
  // the engine that would be loaded into a process of ours: only if it is the known one
  const real = () => (genuine = genuine || (async () => { try { const at = place(); for (const [n, want] of Object.entries(about.loaded)) if (await print(path.join(at, n)) !== want) return false; return true; } catch { return false; } })());
  return {
    check,
    // a call begins: load it now, so that the first sentence does not have to wait
    warm() { if (loaded) check().then(real).then((ok) => { if (ok) { known(); return loaded.warm(); } }).catch(() => {}); },
    stop() { if (loaded) loaded.stop(); },
    ready: () => Object.keys(about.files).every((n) => fs.existsSync(at(n))),
    // gives back the sound as plain samples, 24 000 a second, or nothing if there is nothing to say
    async sound(text, signal, who = 'heart') {
      await check();
      const line = words(text); if (!/[A-Za-z0-9]/.test(line)) return null; const speaker = about.speakers[who === 'puck' ? 'puck' : 'heart'];
      if (loaded && await real()) try { return await loaded.say(known().speech(line), speaker, signal); } catch (e) { if (signal && signal.aborted) throw e; }
      const id = 'torin-say-' + crypto.randomBytes(8).toString('hex'), name = id + '.wav', extra = id + '.txt', more = about.list ? [...known().missing(line)] : [];
      try {
        if (more.length) fs.writeFileSync(path.join(home, extra), more.map(([w, p]) => w + ' ' + p + '\n').join(''), { flag: 'wx' });
        await new Promise((resolve, reject) => {
          if (signal && signal.aborted) return reject(new Error('Stopped.'));
          let over = false;
          const p = run(at(about.exe), [...about.args((n) => (n === about.list && more.length ? n + ',' + extra : n), speaker), '--output-filename=' + name, line], { cwd: home, windowsHide: true, stdio: 'ignore' });
          const done = (err) => { if (over) return; over = true; clearTimeout(late); if (signal) signal.removeEventListener('abort', stop); if (err) reject(new Error(err)); else resolve(); };
          const stop = () => { try { p.kill(); } catch {} done('Stopped.'); };
          const late = setTimeout(() => { try { p.kill(); } catch {} done('The voice took too long.'); }, 60000);
          if (signal) signal.addEventListener('abort', stop, { once: true });
          p.on('error', () => done('Windows could not start the voice program.')); p.on('close', (code) => done(code ? 'The voice program could not say that.' : ''));
        });
        return samples(fs.readFileSync(path.join(home, name)));
      } finally { for (const f of [name, extra]) try { fs.unlinkSync(path.join(home, f)); } catch {} }
    },
  };
}
// the part of a wave file that holds the sound
function samples(wav) {
  for (let i = 12; i + 8 <= wav.length;) { const n = wav.readUInt32LE(i + 4); if (wav.toString('latin1', i, i + 4) === 'data') return wav.subarray(i + 8, i + 8 + n); i += 8 + n + (n & 1); }
  throw new Error('The voice program could not say that.');
}
module.exports = { createSay, plain, samples, spell, words };
