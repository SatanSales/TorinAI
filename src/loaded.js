// The natural voice, loaded once and kept, instead of loaded again for each sentence. It lives in a process of its own (speaker.js), so that a crash or a stop
// never touches TorinAI. It takes about 850 MB, so it goes after a quiet time. Whatever goes wrong here, say.js uses the separate program for that sentence.
function createLoaded({ launch, quiet = 180000, patience = 20000 }) {
  let p = null, up = null, rest = null, fails = 0, n = 0, line = Promise.resolve(), stopped = false; const open = new Map();
  const end = () => { clearTimeout(rest); const old = p; p = up = null; for (const f of open.values()) f({ error: 'It ended.' }); open.clear(); if (old) try { old.kill(); } catch {} };
  const calm = () => { clearTimeout(rest); rest = setTimeout(end, quiet); if (rest.unref) rest.unref(); };
  // one question to the process and its answer; no answer in time counts as broken
  const ask = (id, m) => new Promise((res, rej) => {
    const late = setTimeout(() => { fails++; end(); }, patience); open.set(id, (a) => { clearTimeout(late); open.delete(id); if (a.error) rej(new Error(a.error)); else res(a); }); p.postMessage(m);
  });
  function start() {
    if (up) return up; let me; try { me = p = launch(); } catch (e) { fails++; return Promise.reject(e); }
    me.on('message', (a) => { const f = me === p && open.get(a.ready ? 'open' : a.id); if (f) f(a); }); me.on('exit', () => { if (me === p) { fails++; p = null; end(); } });
    return (up = ask('open', { open: true }).then(calm, (e) => { if (me === p) { fails++; end(); } throw e; }));
  }
  const usable = () => !stopped && fails < 2;
  async function one(parts, sid, signal) {
    if (signal && signal.aborted) throw new Error('Stopped.'); if (!usable()) throw new Error('The loaded voice is not available.');
    await start(); if (signal && signal.aborted) throw new Error('Stopped.'); clearTimeout(rest); const id = ++n; try { const a = await ask(id, { id, parts, sid }); fails = 0; return Buffer.from(a.data); } finally { if (p) calm(); }
  }
  return {
    warm: async () => { if (usable()) try { await start(); calm(); } catch {} },
    // parts: the sentence as sounds. A stop answers at once; what is being spoken is finished in the background and thrown away
    say(parts, sid, signal) {
      const job = line.then(() => one(parts, sid, signal)); line = job.catch(() => {}); if (!signal) return job;
      return new Promise((res, rej) => { const stop = () => rej(new Error('Stopped.')); if (signal.aborted) stop(); signal.addEventListener('abort', stop, { once: true }); job.then(res, rej).finally(() => signal.removeEventListener('abort', stop)); });
    },
    stop() { stopped = true; end(); },
  };
}
module.exports = { createLoaded };
