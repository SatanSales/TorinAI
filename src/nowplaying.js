// What is playing on this PC, for the Audio panel. This is the only file that starts another program: Windows' own PowerShell with one
// fixed script (native/media.ps1). Only five fixed words ever go in; nothing typed, and nothing from the AI, can reach it.
const { spawn } = require('child_process');
const path = require('path');
const SHELL = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const SCRIPT = path.join(__dirname, '..', 'native', 'media.ps1').replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
const whole = (n, max) => (Number.isFinite(n) ? Math.max(0, Math.min(max, Math.round(n))) : 0);

// a request from the screen -> one of the fixed words, or '' when it is not one
function word(p) {
  const a = p && p.do;
  if (a === 'toggle' || a === 'next' || a === 'prev') return a;
  if (a === 'seek') return 'seek ' + whole(Number(p.n), 360000);
  if (a === 'vol') return 'vol ' + whole(Number(p.n), 100);
  return '';
}
// one line from the helper -> clean values, or null
function read(line) {
  let j; try { j = JSON.parse(line); } catch { return null; }
  if (!j || typeof j !== 'object') return null;
  const out = { title: String(j.title || '').slice(0, 300), artist: String(j.artist || '').slice(0, 300), playing: j.playing === true, canSeek: j.canSeek === true, pos: whole(j.pos, 360000), len: whole(j.len, 360000), vol: Number.isInteger(j.vol) && j.vol >= 0 ? whole(j.vol, 100) : null };
  if (typeof j.art === 'string' && j.art.length < 4200000 && /^[A-Za-z0-9+/]+={0,2}$/.test(j.art)) out.art = j.art;
  return out;
}

function createNowPlaying({ onState, start = () => spawn(SHELL, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }) }) {
  let p = null, wanted = false, falls = 0;
  function open() {
    if (p) return;
    const born = Date.now(); let me; try { me = start(); } catch { return onState({ off: true }); }
    p = me; let buf = '', artOf = '', art = '';
    me.stdout.setEncoding('utf8');
    me.stdout.on('data', (d) => {
      buf += d; if (buf.length > 9000000) buf = '';
      let i; while ((i = buf.indexOf('\n')) >= 0) {
        const s = read(buf.slice(0, i)); buf = buf.slice(i + 1); if (!s || p !== me) continue;
        const k = s.title + '|' + s.artist; if (k !== artOf) { artOf = k; art = ''; } if (s.art) art = s.art; // the cover is sent once per song
        onState({ ...s, art });
      }
    });
    me.stdin.on('error', () => {});
    const gone = () => { if (p !== me) return; p = null; if (!wanted) return; if (Date.now() - born > 60000) falls = 0; /* it worked for a while, so try again from the start */ if (++falls < 3) setTimeout(() => { if (wanted) open(); }, 2000); else onState({ off: true }); };
    me.on('error', gone); me.on('exit', gone);
  }
  return {
    on() { if (!wanted) falls = 0; wanted = true; open(); },
    off() { wanted = false; const old = p; p = null; if (old) { try { old.stdin.end(); } catch {} const t = setTimeout(() => { try { old.kill(); } catch {} }, 1500); if (t.unref) t.unref(); } },
    send(req) { const w = word(req); if (w && p) try { p.stdin.write(w + '\n'); } catch {} },
  };
}
module.exports = { createNowPlaying, word, read };
