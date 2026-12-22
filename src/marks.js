// The two things the Live guide shows on the screen during a call: an orange edge around the shared window, and a mark where to click.
// Both are pictures only: clicks go straight through them, they take no focus, and their pages have no scripts.
const path = require('path');
const EDGE = 5, MARK = 96;
function createMarks({ BrowserWindow, screen, track, finder, onGone, me = process.pid }) {
  let edge = null, mark = null, h = 0, box = null, near = false, spot = null, poll = null, fade = null, asking = false, finding = false, turn = 0, spotAt = 0, pic = null;
  const make = (page) => { const w = new BrowserWindow({ width: 100, height: 100, frame: false, transparent: true, resizable: false, focusable: false, skipTaskbar: true, alwaysOnTop: true, hasShadow: false, show: false, title: 'TorinAI sharing', webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, devTools: false, javascript: false } }); w.setIgnoreMouseEvents(true); w.setAlwaysOnTop(true, 'floating'); w.loadFile(path.join(__dirname, '..', 'ui', page)); return w; };
  const dip = (r) => (screen.screenToDipRect ? screen.screenToDipRect(null, r) : r);
  function place() {
    if (!edge || edge.isDestroyed() || mark.isDestroyed()) return;
    if (!box || !near) { edge.hide(); mark.hide(); return; }
    const b = dip({ x: box.x, y: box.y, width: box.w, height: box.t });
    edge.setBounds({ x: b.x - EDGE, y: b.y - EDGE, width: b.width + EDGE * 2, height: b.height + EDGE * 2 }); if (!edge.isVisible()) edge.showInactive();
    if (!spot) { mark.hide(); return; }
    mark.setBounds({ x: Math.round(b.x + b.width * spot.x - MARK / 2), y: Math.round(b.y + b.height * spot.y - MARK / 2), width: MARK, height: MARK }); if (!mark.isVisible()) mark.showInactive();
  }
  // Windows sometimes gives the picture with the title bar and sometimes only the inside of the window; the size tells which one it is
  function toWindow(p) {
    if (!box || !pic || !(box.iw > 0 && box.it > 0)) return p; const off = (w, t) => Math.abs(pic.w - w) + Math.abs(pic.t - t); if (off(box.w, box.t) <= off(box.iw, box.it)) return p;
    return { ...p, x: (box.ix - box.x + p.x * box.iw) / box.w, y: (box.iy - box.y + p.y * box.it) / box.t };
  }
  async function look() {
    if (asking || !h) return; asking = true; const mine = turn, r = await track.ask({ op: 'where', h, me }); asking = false; if (mine !== turn || !h) return;
    if (r && r.gone) return onGone(); if (!r || r.error) return; box = r.min ? null : r; near = r.near; place();
  }
  const clear = () => { clearTimeout(fade); spot = null; place(); };
  return {
    start(handle) { this.stop(); h = handle; turn++; edge = make('edge.html'); mark = make('mark.html'); poll = setInterval(look, 350); look(); finder.ask({ op: 'find', h, label: 'TorinAI warm-up', x: 0, y: 0 }); },
    // the label is looked up in the shared window, which is exact; when Windows does not know it, the AI's own guess is used
    async point(p) {
      if (!h) return; p = toWindow(p); const mine = ++turn; let at = { x: p.x, y: p.y };
      const show = (a) => { if (mine !== turn || !h) return; at = a; spot = a; spotAt = Date.now(); clearTimeout(fade); fade = setTimeout(clear, 20000); place(); };
      if (p.label && !finding) {
        finding = true; const q = finder.ask({ op: 'find', h, label: p.label, x: p.x, y: p.y }).then((r) => { finding = false; if (r && r.found) show({ x: r.x, y: r.y, exact: true }); }); // a late answer still moves the mark
        await Promise.race([q, new Promise((s) => setTimeout(s, 700))]);
      }
      if (!at.exact) show(at); return at;
    },
    clear,
    size(s) { pic = s && s.w > 0 && s.t > 0 ? { w: +s.w, t: +s.t } : null; },
    clearOld() { if (spot && Date.now() - spotAt > 2000) clear(); }, // TorinAI says something new: the mark of the step before goes
    pause(on) { if (!h) return; clearInterval(poll); poll = null; if (on) { turn++; box = null; clear(); } else { poll = setInterval(look, 350); look(); } },
    stop() { h = 0; turn++; box = spot = pic = null; clearInterval(poll); clearTimeout(fade); for (const w of [edge, mark]) if (w && !w.isDestroyed()) w.destroy(); edge = mark = null; track.stop(); finder.stop(); },
    get windows() { return { edge, mark, spot }; },
  };
}
module.exports = { createMarks };
