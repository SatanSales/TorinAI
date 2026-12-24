// Runs one of TorinAI's own four fixed Windows scripts when it is needed, and lets it go after a few quiet seconds. Requests are one line of
// JSON each; there is no way to pass a command. (The fifth script, for music, is in nowplaying.js.)
const { spawn } = require('child_process');
const path = require('path');
const SHELL = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const SCRIPTS = Object.freeze({ paper: 'paper.ps1', windows: 'windows.ps1', guide: 'guide.ps1', hardware: 'hardware.ps1' });
const fileOf = (n) => path.join(__dirname, '..', 'native', SCRIPTS[n]).replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
function createHelper(name, { idle = 8000 } = {}) {
  if (!Object.prototype.hasOwnProperty.call(SCRIPTS, name)) throw new Error('unknown helper');
  let p = null, buf = '', now = null, quiet = null; const line = [];
  const end = () => { clearTimeout(quiet); const old = p; p = null; buf = ''; if (old) { try { old.stdin.end(); } catch {} const t = setTimeout(() => { try { old.kill(); } catch {} }, 1500); if (t.unref) t.unref(); } };
  const done = (r) => { const n = now; now = null; if (n) { clearTimeout(n.late); n.res(r); } if (line.length) next(); else { clearTimeout(quiet); quiet = setTimeout(end, idle); if (quiet.unref) quiet.unref(); } };
  function start() {
    const me = spawn(SHELL, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', fileOf(name)], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }); p = me; me.stdout.setEncoding('utf8');
    me.stdout.on('data', (d) => { if (p !== me) return; buf += d; const i = buf.indexOf('\n'); if (i < 0) return; const l = buf.slice(0, i); buf = buf.slice(i + 1); let j = null; try { j = JSON.parse(l); } catch {} done(j || { error: 'Windows gave no usable answer.' }); });
    me.stdin.on('error', () => {}); const gone = () => { if (p === me) { p = null; buf = ''; if (now) done({ error: 'The Windows helper could not run.' }); } }; me.on('error', gone); me.on('exit', gone);
  }
  function next() { if (now || !line.length) return; clearTimeout(quiet); now = line.shift(); now.late = setTimeout(() => { end(); done({ error: 'That took too long.' }); }, 60000); if (!p) try { start(); } catch { p = null; return done({ error: 'The Windows helper could not run.' }); } p.stdin.write(JSON.stringify(now.q).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')) + '\n'); }
  return { ask: (q) => new Promise((res) => { line.push({ q, res }); next(); }), stop: end };
}
module.exports = { createHelper };
