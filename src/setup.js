// "Set up TorinAI": gets what a free assistant on this PC needs, after the person has seen the size and pressed the button. Only the four files
// named in SETUP (catalog.js) are fetched, from fixed addresses, and a file that does not have its known fingerprint is never unpacked or used.
// The model is fetched by the model program itself, which checks it. That program is the one thing the person installs: TorinAI installs nothing.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { SETUP, CONTEXT, RUNTIME, byModel } = require('./catalog');
const LOCAL = 'http://127.0.0.1:11434', TAR = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');

function createSetup({ dir, speech, voice, reply = async () => true, emit = () => {}, parts = SETUP, fetchImpl = fetch, run = spawn, free = async () => Infinity }) {
  let going = null;
  const ask = async (at, body, signal) => fetchImpl(LOCAL + at, { ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}), signal: signal || AbortSignal.timeout(4000) });
  const models = async () => { try { const r = await ask('/api/tags'); return r.ok ? ((await r.json()).models || []).map((m) => String(m.name)) : null; } catch { return null; } };
  // a part is there when the program that uses it accepts every one of its files
  const have = { speech: async () => { try { await speech.check(); return true; } catch { return false; } }, voice: async () => { try { await voice.check(); return true; } catch { return false; } } };
  async function look(id) {
    const m = byModel(id), l = await models(), need = []; if (!m) return { error: 'No model fits this PC.' };
    if (!l || !l.includes(m.id)) need.push({ what: 'model', bytes: m.bytes });
    for (const k of ['speech', 'voice']) if (!(await have[k]())) need.push({ what: k, bytes: parts.filter((p) => p.for === k).reduce((n, p) => n + p.bytes, 0) });
    return { ok: true, program: !!l, runtime: RUNTIME.name, id: m.id, name: m.name, need, bytes: need.reduce((n, x) => n + x.bytes, 0) };
  }
  // one file: to a new name, counted and fingerprinted on the way
  async function get(p, to, signal, more) {
    const r = await fetchImpl(p.url, { signal, redirect: 'follow' }); if (!r.ok || !r.body || (r.url && !r.url.startsWith('https://'))) throw new Error('The download did not start. Check your connection and try again.');
    const h = crypto.createHash('sha256'), f = await fs.promises.open(to, 'wx'); let n = 0;
    try { for await (const b of r.body) { n += b.length; if (n > p.bytes) break; h.update(b); await f.write(b); more(b.length); } } finally { await f.close(); }
    if (n !== p.bytes || h.digest('hex') !== p.sum) throw new Error('A download was not the file it should be, so it was not used. Try again later.');
  }
  const unpack = (p, file, to, signal) => new Promise((done, fail) => { const c = run(TAR, ['-xf', file, '-C', to, ...(p.strip ? ['--strip-components=1'] : []), ...(p.only ? [p.only] : [])], { windowsHide: true, stdio: 'ignore', signal }); c.on('error', () => fail(new Error('A download could not be unpacked.'))); c.on('close', (code) => (code ? fail(new Error('A download could not be unpacked.')) : done())); });
  async function fetchPart(k, signal, more) {
    const room = path.join(dir, 'new-' + crypto.randomBytes(6).toString('hex')); fs.mkdirSync(room, { recursive: true });
    try {
      for (const p of parts.filter((x) => x.for === k)) {
        const file = path.join(room, p.file), to = path.join(room, 'out', p.to); await get(p, file, signal, more); fs.mkdirSync(to, { recursive: true });
        if (p.unpack) await unpack(p, file, to, signal); else fs.renameSync(file, path.join(to, p.file));
      }
      // into place only when everything is there; what was there before is set aside, not deleted
      for (const n of fs.readdirSync(path.join(room, 'out'))) { const at = path.join(dir, n); if (fs.existsSync(at)) fs.renameSync(at, at + '.old-' + Date.now()); fs.renameSync(path.join(room, 'out', n), at); }
    } finally { fs.rmSync(room, { recursive: true, force: true }); }
  }
  async function pull(id, signal, more) {
    const r = await ask('/api/pull', { model: id, stream: true }, signal); if (!r.ok || !r.body) throw new Error('The model program did not start the download.');
    const seen = new Map(), read = new TextDecoder(); let rest = '', ok = false;
    const line = (s) => { if (!s.trim()) return; const x = JSON.parse(s); if (x.error) throw new Error('The model could not be downloaded. Check your connection and free space, then try again.'); if (x.status === 'success') ok = true; if (x.digest && x.completed > (seen.get(x.digest) || 0)) { more(x.completed - (seen.get(x.digest) || 0)); seen.set(x.digest, x.completed); } };
    for await (const b of r.body) { const l = (rest + read.decode(b, { stream: true })).split('\n'); rest = l.pop(); l.forEach(line); } line(rest);
    if (!ok) throw new Error('The model download broke off. Press the button again to go on where it stopped.');
    // without this long chats are cut off without a word
    const c = await ask('/api/create', { model: id, from: id, parameters: { num_ctx: CONTEXT }, stream: false }, signal); if (!c.ok) throw new Error('The model is here, but its settings could not be saved. Try again.');
  }
  return {
    look, active: () => !!going, stop() { if (going) going.abort(); },
    async start(id) {
      if (going) return { error: 'It is already running.' }; const ctl = going = new AbortController(), { signal } = ctl; let done = 0, last = 0;
      try {
        const p = await look(id); if (p.error) return p; if (!p.program) return { error: 'The model program is not running yet. Install it first.', program: false };
        if (await free() < p.bytes * 1.3 + 2e9) return { error: 'There is not enough free space on this drive.' };
        const more = (n) => { done += n; if (Date.now() - last > 250) { last = Date.now(); emit({ text: 'Downloading', done, total: p.bytes }); } };
        emit({ text: 'Downloading', done, total: p.bytes });
        // the small parts come first and are really run once, so that a PC they do not work on finds out before the big download
        for (const x of p.need) if (x.what !== 'model') { await fetchPart(x.what, signal, more); if (signal.aborted) throw new Error('Stopped.'); }
        await speech.check(); await speech.test(signal); if (!(await voice.sound('Ready.', signal))) throw new Error('The voice did not work.');
        if (p.need.some((x) => x.what === 'model')) await pull(p.id, signal, more); if (signal.aborted) throw new Error('Stopped.');
        emit({ text: 'Testing', done: p.bytes, total: p.bytes }); if (!(await reply(p.id, signal))) throw new Error('The model did not answer.');
        return { ok: true, id: p.id };
      } catch (e) { return signal.aborted ? { stopped: true, error: 'Stopped. Finished parts are kept.' } : { ...(e.runtime ? { runtime: true } : {}), error: /^(The|A|There) /.test(e.message) ? e.message : 'The download broke off. Check your connection and try again.' }; } finally { going = null; }
    },
  };
}
module.exports = { createSetup };
