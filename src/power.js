// The shutdown timer: hands Windows' own shutdown.exe a time, or calls it off. Only the person can start it, from its page under Utilities; the
// AI has no way to it. The timer is kept by Windows, so it goes on when TorinAI is closed. Two fixed commands, and the only thing that varies is a
// whole number of seconds. Windows closes every program when the time is up, saved or not.
const { spawn } = require('child_process');
const path = require('path');
const EXE = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'shutdown.exe');
const MOST = 1440, WARN = 5; // minutes: a day at most, and a warning shortly before
const NONE = 1116, ALREADY = 1190, DENIED = 5; // what Windows answers: nothing was planned, something is planned already, not allowed
const start = (args) => new Promise((done) => { try { const p = spawn(EXE, args, { windowsHide: true, stdio: 'ignore' }); p.on('error', () => done(-1)); p.on('exit', (code) => done(code)); } catch { done(-1); } });
const minutes = (v) => (Number.isInteger(v) && v >= 1 && v <= MOST ? v : 0);

function createPower({ run = start, load = () => null, save = () => {}, warn = () => {}, changed = () => {}, now = Date.now, up = () => Number(process.hrtime.bigint() / 1000000n) }) {
  let at = 0, timer = null, busy = false;
  const arm = () => { clearTimeout(timer); timer = null; const left = at - now() - WARN * 60000; if (at && left > 0) { timer = setTimeout(() => { if (at) warn(at); }, left); if (timer.unref) timer.unref(); } };
  const put = (t) => { at = t; save(t ? { at: t, began: now() - up() } : null); arm(); changed(); };
  // a timer from before TorinAI was last closed still counts, unless the PC was started again in the meantime
  // read once Windows can unlock what was saved, so not before the app has started
  let read = false; const begin = () => { if (read) return; read = true; const old = load(); if (old && Number.isFinite(old.at) && old.at > now() && old.at - now() <= MOST * 60000 && Math.abs(old.began - (now() - up())) < 120000) { at = old.at; arm(); } };
  const state = () => ({ at: at > now() ? at : 0 });
  async function plan(v) {
    const m = minutes(v); if (!m) return { error: 'Type a time from 1 minute to 24 hours.' };
    if (at > now()) { const c = await run(['/a']); if (c !== 0 && c !== NONE) return { error: 'The shutdown that was planned could not be changed.' }; put(0); }
    const code = await run(['/s', '/t', String(m * 60)]);
    if (code === 0) { put(now() + m * 60000); return state(); }
    return { error: code === ALREADY ? 'Windows already has a shutdown planned by something else. Press "Cancel any shutdown" first.' : code === DENIED ? 'Windows does not let this account shut down the PC.' : 'Windows did not accept it, so nothing is planned.' };
  }
  async function cancel() { const c = await run(['/a']); if (c !== 0 && c !== NONE) return { ...state(), error: 'It could not be called off. Try again, or press Windows + R and type: shutdown /a' }; const none = c === NONE; put(0); return { at: 0, none }; }
  return {
    begin,
    async run(op, args) { begin(); if (op === 'get') return state(); if (busy) return { ...state(), error: 'One moment, the last press is still being done.' }; busy = true; try { return op === 'plan' ? await plan(args && args.minutes) : op === 'cancel' ? await cancel() : { error: 'That did not work.' }; } finally { busy = false; } },
    // the permission was taken back or the utility switched off: nothing may stay planned behind the person's back
    drop: () => (begin(), at > now() ? cancel() : Promise.resolve()),
    stop: () => clearTimeout(timer),
  };
}
module.exports = { createPower, minutes };
