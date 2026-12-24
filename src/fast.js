// Faster writing for the one model named in FAST (catalog.js). The model gets a small extra part that guesses the next words, and a program that is
// already here with the model program runs it. Everything else stays as it was: whenever this does not work, the question goes to the model program.
// The finished file is put together from the person's own model, a few fixed bytes and one download, and is used only with its known fingerprint.
// The program listens only on this PC, on a port picked at random, and answers only with a key made for this run. Idle, it gives its memory back.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { FAST, CONTEXT } = require('./catalog');
const { authOf } = require('./providers');
const REST = 10 * 60000;

function createFast({ dir, on = () => false, trash = async () => {}, emit = () => {}, places = FAST.places(process.env), recipe = FAST, run = spawn, fetchImpl = fetch, free, patience = 45000 }) {
  let child = null, ready = null, key = '', rest = 0, making = null;
  const made = path.join(dir, recipe.file), blob = (sum) => path.join(places.models, 'blobs', 'sha256-' + sum), exe = path.join(places.program, recipe.exe), card = path.join(places.program, 'cuda_v13');
  const size = (f) => { try { return fs.statSync(f).size; } catch { return -1; } };
  const parts = () => size(blob(recipe.model.sum)) === recipe.model.bytes && size(blob(recipe.eyes.sum)) === recipe.eyes.bytes && size(exe) > 0 && size(path.join(card, 'ggml-cuda.dll')) > 0;
  const whole = () => size(made) === recipe.bytes;

  // ---------- running it ----------
  function down() { const c = child; child = null; ready = null; if (c) try { c.kill(); } catch {} }
  async function begin() {
    if (!parts() || !whole()) return '';
    const port = 20000 + crypto.randomInt(29000), home = 'http://127.0.0.1:' + port, end = Date.now() + patience; key = crypto.randomBytes(24).toString('hex');
    const c = child = run(exe, ['-m', made, '--mmproj', blob(recipe.eyes.sum), '--device', 'CUDA0', '-ngl', '99', '-c', String(CONTEXT), '-np', '1', '--host', '127.0.0.1', '--port', String(port), '--no-webui', '--no-slots', '--offline', '--sleep-idle-seconds', '300', ...recipe.args],
      { windowsHide: true, stdio: 'ignore', env: { ...process.env, [recipe.keyName]: key, GGML_BACKEND_PATH: path.join(card, 'ggml-cuda.dll'), PATH: card + ';' + places.program + ';' + (process.env.PATH || '') } });
    const gone = () => { if (child === c) { child = null; ready = null; } }; c.on('error', gone); c.on('exit', gone);
    while (child === c && Date.now() < end) { try { if ((await fetchImpl(home + '/health', { signal: AbortSignal.timeout(2000) })).ok && child === c) return home; } catch {} await new Promise((r) => setTimeout(r, 150)); }
    return '';
  }
  // the address once it answers, or nothing; after a failure it is left alone for a while
  function up() {
    if (Date.now() < rest) return Promise.resolve('');
    if (!ready) { const mine = ready = begin().catch(() => '').then((home) => { if (!home) { rest = Date.now() + REST; if (!ready || ready === mine) down(); } return home; }); }
    return ready;
  }
  const signed = (init) => ({ ...init, headers: { ...init.headers, ...authOf({}, key) } });
  // stands between the chat and the model program: takes only questions for this one model, and hands back every one it cannot answer
  async function route(url, init, go) {
    let model = ''; if (on() && url === recipe.from) try { model = JSON.parse(init.body).model; } catch {}
    if (model !== recipe.id) return go(url, init);
    const home = await up();
    if (home && !(init.signal && init.signal.aborted)) try { const r = await go(home + '/v1/chat/completions', signed(init)); if (r.ok) return r; await r.text().catch(() => ''); } catch (e) { if (init.signal && init.signal.aborted) throw e; down(); rest = Date.now() + REST; }
    return go(url, init);
  }

  // ---------- making it ----------
  async function extra(signal) {
    const p = recipe.extra, r = await fetchImpl(p.url, { signal, redirect: 'follow', headers: { range: `bytes=${p.at}-${p.at + p.bytes - 1}` } });
    if (r.status !== 206 || !r.body || (r.url && !r.url.startsWith('https://'))) throw new Error('The download did not start. Check your connection and try again.');
    const all = []; let n = 0; for await (const b of r.body) { n += b.length; if (n > p.bytes) break; all.push(b); emit({ fast: true, text: 'Downloading', done: n, total: p.bytes }); }
    const b = Buffer.concat(all); if (b.length !== p.bytes || crypto.createHash('sha256').update(b).digest('hex') !== p.sum) throw new Error('The download was not the file it should be, so it was not used. Try again later.');
    return b;
  }
  async function build(signal) {
    fs.mkdirSync(dir, { recursive: true });
    const room = free ? await free() : await fs.promises.statfs(dir).then((s) => s.bavail * s.bsize); if (room < recipe.bytes + 2e9) throw new Error('There is not enough free space on this drive.');
    const more = await extra(signal), temp = made + '.' + crypto.randomBytes(6).toString('hex') + '.new', h = crypto.createHash('sha256'); emit({ fast: true, text: 'Preparing' });
    const from = await fs.promises.open(blob(recipe.model.sum), 'r');
    try {
      const to = await fs.promises.open(temp, 'wx'), put = async (b) => { h.update(b); await to.write(b); };
      try {
        for (const s of recipe.steps) {
          if (typeof s === 'string') { await put(Buffer.from(s, 'hex')); continue; }
          for (let [at, end] = s; at < end;) { if (signal.aborted) throw new Error('Stopped.'); const { bytesRead, buffer } = await from.read(Buffer.allocUnsafe(Math.min(end - at, 1 << 24)), 0, Math.min(end - at, 1 << 24), at); if (!bytesRead) throw new Error('The model on this PC could not be read.'); await put(buffer.subarray(0, bytesRead)); at += bytesRead; }
        }
        await put(more);
      } finally { await to.close(); }
      if (h.digest('hex') !== recipe.sum) throw new Error('The model on this PC is not the one this was made for, so nothing was changed.');
      fs.renameSync(temp, made);
    } finally { await from.close(); fs.rmSync(temp, { force: true }); }
  }
  return {
    route, stop: () => { if (making) making.abort(); down(); }, cancel: () => { if (making) making.abort(); },
    look: () => ({ can: parts(), on: on(), made: whole(), bytes: recipe.extra.bytes, disk: recipe.bytes }),
    // makes the file if needed and asks one question; only then may it be switched on
    async start() {
      if (making) return { error: 'It is already running.' }; const ctl = making = new AbortController();
      try {
        if (!parts()) throw new Error('The model or its program was not found on this PC.'); if (!whole()) await build(ctl.signal);
        emit({ fast: true, text: 'Testing' }); rest = 0; const home = await up(); if (ctl.signal.aborted) throw new Error('Stopped.');
        const r = home && await fetchImpl(home + '/v1/chat/completions', signed({ method: 'POST', signal: AbortSignal.any([ctl.signal, AbortSignal.timeout(30000)]), headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: recipe.id, reasoning_effort: 'none', max_tokens: 20, messages: [{ role: 'user', content: 'Say ready.' }] }) }));
        if (!r || !r.ok || !(await r.json()).choices[0].message.content) throw new Error('The test did not work on this PC, so nothing was changed.');
        return { ok: true };
      } catch (e) { down(); return ctl.signal.aborted ? { stopped: true, error: 'Stopped. Nothing was changed.' } : { error: /^(The|There) /.test(e.message) ? e.message : 'That did not work, so nothing was changed. Check your connection and try again.' }; } finally { making = null; }
    },
    // off: the program ends and its file goes to the Recycle Bin
    async remove() { down(); await new Promise((r) => setTimeout(r, 300)); if (size(made) >= 0) try { await trash(made); } catch { return { ok: true, error: 'It is off, but its file could not be moved to the Recycle Bin.' }; } return { ok: true }; },
  };
}
module.exports = { createFast };
