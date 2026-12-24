// Turns what the person said on a call into words, on this PC. One fixed program with fixed arguments, the sound goes in through its input, the
// words come back through its output, and nothing is written to the disk. It is not signed, so its files are checked against known fingerprints
// before it is started. It comes from setup.js, after the person's yes.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { SPEECH } = require('./catalog');

// the program ends with this number when Windows cannot find a file it needs: Microsoft's Visual C++ runtime, which a fresh Windows may not have
const NO_RUNTIME = 0xC0000135, NEEDS = 'The speech program needs a free part of Windows that is missing here: the Microsoft Visual C++ runtime.';
const missing = (code) => code === NO_RUNTIME || code === NO_RUNTIME - 2 ** 32;

function createSpeech({ dir, about = SPEECH, run = spawn }) {
  const exe = () => path.join(dir, ...about.folder, about.exe), model = () => path.join(dir, about.model);
  let checked = false;
  const print = (f) => new Promise((res, rej) => { const h = crypto.createHash('sha256'), s = fs.createReadStream(f); s.on('data', (d) => h.update(d)); s.on('error', rej); s.on('end', () => res(h.digest('hex'))); });
  async function check() {
    if (checked) return;
    for (const [name, want] of [...Object.entries(about.files).map(([n, v]) => [path.join(dir, ...about.folder, n), v]), [model(), about.modelSum]])
      if (await print(name).catch(() => '') !== want) throw new Error('The speech files on this PC are missing or were changed, so they are not used.');
    checked = true;
  }
  const self = {
    ready: () => fs.existsSync(exe()) && fs.existsSync(model()),
    check,
    // a second of silence: does the program really run on this PC?
    async test(signal) { await self.words(silence(), signal); return true; },
    async words(wav, signal) {
      await check();
      return new Promise((resolve, reject) => {
        if (signal && signal.aborted) return reject(new Error('Stopped.'));
        let out = '', over = false;
        // the program cannot read a path with letters like é, so it starts in its own folder and gets only the short name
        const p = run(exe(), ['-m', about.model, '-np', '-nt', '-otxt', '-t', '6', '-f', '-'], { cwd: dir, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
        const done = (err) => { if (over) return; over = true; clearTimeout(late); if (signal) signal.removeEventListener('abort', stop); if (err) return reject(Object.assign(new Error(err), err === NEEDS ? { runtime: true } : {})); resolve(clean(out)); };
        const stop = () => { try { p.kill(); } catch {} done('Stopped.'); };
        const late = setTimeout(() => { try { p.kill(); } catch {} done('Writing down what you said took too long.'); }, 30000);
        if (signal) signal.addEventListener('abort', stop, { once: true });
        p.stdout.setEncoding('utf8'); p.stdout.on('data', (d) => { if (out.length < 4000) out += d; });
        p.on('error', () => done('Windows could not start the speech program.')); p.on('close', (code) => done(missing(code) ? NEEDS : code ? 'The speech program could not read that.' : ''));
        p.stdin.on('error', () => {}); p.stdin.end(wav);
      });
    },
  };
  return self;
}
function silence(rate = 16000) { const n = rate * 2, b = Buffer.alloc(44 + n); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n, 40); return b; }
// for silence and noise the program writes notes like [BLANK_AUDIO] or (music); those are not something the person said
const clean = (s) => { const t = String(s).replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, ' ').replace(/\s+/g, ' ').trim(); return /[\p{L}\p{N}]/u.test(t) ? t : ''; };
module.exports = { createSpeech, clean };
