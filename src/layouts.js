// Window layouts: remembers where windows are and puts them back. Windows are only measured and moved, never closed, opened or typed into.
const n = (v, d = 0) => (Number.isFinite(v) ? Math.max(-40000, Math.min(40000, Math.round(v))) : d);
const words = (t) => new Set(String(t).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2));
const alike = (a, b) => { if (a === b) return 2; const x = words(a), y = words(b); if (!x.size || !y.size) return 0; let c = 0; for (const w of x) if (y.has(w)) c++; return c / Math.max(x.size, y.size); };
// saved windows -> open windows of the same program, the best title first; each open window is used once
function match(saved, open) {
  const pairs = []; saved.forEach((s, i) => open.forEach((o, k) => { if (o.app && o.app.toLowerCase() === String(s.app).toLowerCase()) pairs.push([alike(s.title, o.title) - Math.abs(i - k) / 10000, i, k]); })); const a = new Map(), used = new Set();
  for (const [, i, k] of pairs.sort((x, y) => y[0] - x[0])) if (!a.has(i) && !used.has(k)) { a.set(i, k); used.add(k); } return a;
}
// where a window goes now: the same screen when it is there, otherwise the same place in proportion on the main one
function fit(w, screensThen, screensNow) {
  const then = screensThen.find((s) => s.id === w.screen), main = screensNow.find((s) => s.main) || screensNow[0], now = (then && (screensNow.find((s) => s.id === then.id) || screensNow.find((s) => s.x === then.x && s.y === then.y && s.w === then.w && s.t === then.t))) || main; let r = { x: n(w.x), y: n(w.y), w: Math.max(120, n(w.w)), t: Math.max(80, n(w.t)) };
  if (then && now && (then.x !== now.x || then.y !== now.y || then.w !== now.w || then.t !== now.t)) { const kx = now.w / then.w, ky = now.t / then.t; r = { x: Math.round(now.x + (r.x - then.x) * kx), y: Math.round(now.y + (r.y - then.y) * ky), w: Math.round(r.w * kx), t: Math.round(r.t * ky) }; }
  if (now) { const cx = r.x + r.w / 2, cy = r.y + r.t / 2; if (cx < now.x || cx > now.x + now.w || cy < now.y || cy > now.y + now.t) r = { w: Math.min(r.w, now.w), t: Math.min(r.t, now.t), x: now.x + Math.round((now.w - Math.min(r.w, now.w)) / 2), y: now.y + Math.round((now.t - Math.min(r.t, now.t)) / 2) }; } return r;
}
const cleanScreen = (s) => ({ id: String(s.id).slice(0, 300), main: s.main === true, x: n(s.x), y: n(s.y), w: Math.max(1, n(s.w, 1)), t: Math.max(1, n(s.t, 1)) });
const cleanWin = (w) => ({ app: String(w.app || '').slice(0, 100), title: String(w.title || '').slice(0, 200), state: ['max', 'min'].includes(w.state) ? w.state : 'normal', x: n(w.x), y: n(w.y), w: n(w.w), t: n(w.t), screen: String(w.screen).slice(0, 300) });
function createLayouts({ helper, me = process.pid }) {
  let before = null; const list = async () => { const r = await helper.ask({ op: 'list' }); if (r.error) throw new Error(r.error); return { screens: (r.screens || []).map(cleanScreen), windows: (r.windows || []).filter((w) => w.pid !== me && w.app).map((w) => ({ h: w.h, ...cleanWin(w) })) }; };
  const OPS = {
    async look() { const l = await list(); return { screens: l.screens, windows: l.windows.map(({ h, ...w }) => w) }; },
    async apply({ windows, screens }) {
      if (!Array.isArray(windows) || !Array.isArray(screens)) throw new Error('This layout is empty.'); const want = windows.slice(0, 60).map(cleanWin), then = screens.slice(0, 12).map(cleanScreen), l = await list(), m = match(want, l.windows), moves = [], names = []; want.forEach((w, i) => { if (!m.has(i)) return; const o = l.windows[m.get(i)]; moves.push({ h: o.h, state: w.state, ...fit(w, then, l.screens) }); names.push(o.app); });
      const missing = [...new Set(want.filter((_w, i) => !m.has(i)).map((w) => w.app))]; if (!moves.length) return { moved: 0, missing, stuck: [] }; before = l.windows.filter((w) => moves.some((x) => x.h === w.h)).map((w) => ({ h: w.h, state: w.state, x: w.x, y: w.y, w: w.w, t: w.t })); const r = await helper.ask({ op: 'place', moves }); if (r.error) throw new Error(r.error); const ok = [].concat(r.done);
      return { moved: ok.filter(Boolean).length, missing, stuck: [...new Set(names.filter((_x, i) => !ok[i]))] };
    },
    async back() { if (!before) return { moved: 0 }; const r = await helper.ask({ op: 'place', moves: before }); before = null; if (r.error) throw new Error(r.error); return { moved: [].concat(r.done).filter(Boolean).length }; },
  };
  return { async run(op, args) { if (!Object.prototype.hasOwnProperty.call(OPS, op)) return { error: 'unknown' }; try { return await OPS[op](args && typeof args === 'object' ? args : {}); } catch (e) { return { error: String(e.message || 'That did not work.').slice(0, 200) }; } }, stop() { helper.stop(); } };
}
module.exports = { createLayouts, match, fit };
