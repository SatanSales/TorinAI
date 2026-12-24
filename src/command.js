// Runs one Windows command that the AI asked for, and only after the person read its exact words and said yes (broker.js asks every time, this
// file never decides). It runs with the person's own Windows rights: it is not sealed in. Not elevated, 60 seconds, the output is cut.
const { spawn } = require('child_process');
const path = require('path');
const ROOT = process.env.SystemRoot || 'C:\\Windows';
const SHELL = path.join(ROOT, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
// characters that do not show, or turn the reading order around, would make the question show something else than what runs
const HIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u115f\u1160\u2028\u2029\u3164\uffa0]|\p{Cf}/u;
const MOST = 12000;
const end = (p) => { try { spawn(path.join(ROOT, 'System32', 'taskkill.exe'), ['/pid', String(p.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' }).on('error', () => {}); } catch {} };

function check(command) {
  const c = String(command || '').replace(/\r\n?/g, '\n').trim();
  if (!c) throw new Error('There is no command.');
  if (HIDDEN.test(c)) throw new Error('The command holds characters that cannot be shown, so it is not run.');
  return c;
}
function run(command, signal, { time = 60000 } = {}) {
  const script = "$ProgressPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.Encoding]::UTF8\n" + check(command);
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) return reject(new Error('Stopped.'));
    let out = '', over = false, t = null;
    const p = spawn(SHELL, ['-NoProfile', '-NonInteractive', '-OutputFormat', 'Text', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { windowsHide: true, cwd: process.env.USERPROFILE || ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    const take = (d) => { if (out.length < MOST) out += d; };
    for (const s of [p.stdout, p.stderr]) { s.setEncoding('utf8'); s.on('data', take); }
    const done = (note, err) => { if (over) return; over = true; clearTimeout(t); if (signal) signal.removeEventListener('abort', stop); p.stdout.destroy(); p.stderr.destroy(); if (err) return reject(new Error(err)); resolve((out.slice(0, MOST).trim() || '(no output)') + '\n' + note); };
    const stop = () => { end(p); done('', 'Stopped.'); };
    t = setTimeout(() => { end(p); done(`[stopped after ${Math.round(time / 1000)} seconds]`); }, time);
    if (signal) signal.addEventListener('abort', stop, { once: true });
    p.on('error', () => done('', 'Windows could not run it.'));
    // a program that was started and stays open may hold the output open, so a short moment is enough after the command itself has ended
    p.on('exit', (code) => { const fin = () => done(code ? `[ended with error ${code}]` : '[ended without error]'); p.once('close', fin); setTimeout(fin, 700); });
  });
}
module.exports = { check, run, hidden: (s) => HIDDEN.test(s) };
