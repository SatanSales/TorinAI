// Clipboard lab: keeps what the person copies while TorinAI is open, once they allowed it. History lives in memory only. What they pin or put in
// a collection is saved encrypted. Likely passwords and keys are hidden, never saved, and what a password manager marks as private is skipped.
const { createVault } = require('./vault');
const KEEP = 200, PICS = 20, MAXT = 200000;
const luhn = (d) => { let s = 0; for (let i = 0; i < d.length; i++) { let x = +d[d.length - 1 - i]; if (i % 2 && (x *= 2) > 9) x -= 9; s += x; } return s % 10 === 0; };
// '' or what it looks like
function secret(text) {
  const t = String(text).trim(); if (!t) return '';
  if (/-----BEGIN [A-Z ]*PRIVATE KEY/.test(t)) return 'private key';
  if (/(^|[^A-Za-z0-9])(sk-[\w-]{16,}|gsk_\w{16,}|AIza[\w-]{20,}|AQ\.[\w-]{20,}|gh[pousr]_\w{16,}|github_pat_\w{16,}|xox[a-z]-[\w-]{10,}|(AKIA|ASIA)[A-Z0-9]{12,}|nvapi-[\w-]{16,}|hf_\w{16,}|glpat-[\w-]{12,}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{5,})/.test(t)) return 'API key';
  if (t.length < 5000 && /\b(password|passwd|pwd|passcode|secret|api[ _-]?key|token)\b\s*[:=]\s*\S{4,}/i.test(t)) return 'password';
  const digits = t.replace(/[ -]/g, ''); if (/^\d{13,19}$/.test(digits) && luhn(digits)) return 'card number';
  if (/\s/.test(t) || t.length < 8 || t.length > 200 || /^[a-z][\w+.-]*:\/\/|^www\.|^[\w.+-]+@[\w-]+\.[\w.]+$|^[A-Za-z]:\\|^[~.]?\/|^[\w-]+(\.[\w-]+)*\.[a-z]{2,5}(\/\S*)?$|^[\d.,:/+()#-]+$|^#[0-9a-f]{3,8}$|^\{?[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\}?$/i.test(t)) return '';
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(t)).length; if (t.length >= 24 && /\d/.test(t) && /[a-z]/i.test(t) && new Set(t).size > 11) return 'API key'; return kinds >= 3 && /\d/.test(t) ? 'password' : '';
}
const PRIVATE = ['ExcludeClipboardContentFromMonitorProcessing', 'Clipboard Viewer Ignore'].map((n) => 'electron application/osclipboard;format="' + n + '"');
// the Windows clipboard, as the few things needed here
function createBoard({ clipboard, ClipboardItem }) {
  const part = async (type) => { for (const i of await clipboard.read()) if (i.types.includes(type)) return i.getType(type); return null; };
  return {
    async look() { for (const p of PRIVATE) if (await clipboard.has(p).catch(() => false)) return { hidden: true }; const text = await clipboard.readText().catch(() => ''); return text ? { text } : { pic: await clipboard.has('image/png').catch(() => false) }; },
    async html() { const b = await part('text/html').catch(() => null); return b ? b.text() : ''; },
    async png() { const b = await part('image/png'); return Buffer.from(await b.arrayBuffer()); },
    async put({ text, html, png }) { if (png) await clipboard.write([new ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }) })]); else if (html) await clipboard.write([new ClipboardItem({ 'text/plain': text, 'text/html': html })]); else await clipboard.writeText(text); },
  };
}

function createClips({ dir, safe, board, picture, on, setting, changed = () => {}, now = Date.now }) {
  const vault = createVault({ dir, name: 'clipboard', safe, now }); let items = null, timer = null, last = null, count = 0, n = 0, busy = false;
  const load = () => { if (!items) { const raw = vault.read(); items = (Array.isArray(raw) ? raw : []).filter((c) => c && typeof c.id === 'string' && ['text', 'link', 'rich', 'image'].includes(c.kind)).map((c) => ({ ...c, secret: '', groups: Array.isArray(c.groups) ? c.groups.map(String).slice(0, 20) : [] })); vault.saw(lasting()); } return items; };
  const lasting = () => load().filter((c) => !c.secret && (c.pin || c.groups.length)), save = () => vault.later(lasting);
  const kept = (c) => c.pin || c.groups.length > 0;
  function trim() { let t = 0, p = 0; items = load().filter((c) => kept(c) || (c.kind === 'image' ? ++p <= PICS : ++t <= KEEP)); }
  function put(c) { load(); const same = items.find((x) => x.kind === c.kind && x.text === c.text && x.png === c.png); if (same) { same.at = now(); items = [same, ...items.filter((x) => x !== same)]; if (kept(same)) save(); } else { items.unshift({ id: now().toString(36) + 'c' + ++count, at: now(), pin: false, name: '', groups: [], secret: '', html: '', ...c }); trim(); } changed(); return items[0]; }
  const kindOf = (t, h) => (/^https?:\/\/\S+$/i.test(t.trim()) ? 'link' : h && /<(b|strong|i|em|u|h[1-6]|ul|ol|li|table|a|code|pre)\b/i.test(h) ? 'rich' : 'text');
  async function read() {
    const c = await board.look(); if (c.hidden) return { key: 'private' }; if (c.text) return { key: 't' + c.text, text: c.text }; if (!c.pic) return { key: 'none' };
    if (last && last.pic && n % 3) return last; const im = picture.createFromBuffer(await board.png()), s = im.getSize(); return im.isEmpty() ? { key: 'none' } : { key: 'i' + s.width + 'x' + s.height + im.resize({ width: 48, height: 48 }).toBitmap().toString('base64'), pic: true, im, s };
  }
  async function tick(first) {
    if (busy) return; busy = true; n++;
    try {
      const c = await read(), old = last; last = { key: c.key, pic: c.pic }; if (first === true || !watching() || (old && old.key === c.key)) return;
      if (c.text !== undefined) { if (c.text.length > MAXT || !c.text.trim()) return; const s = secret(c.text); if (s && setting('secrets') === 'skip') return; const h = s ? '' : String(await board.html().catch(() => '')).slice(0, MAXT); put({ kind: s ? 'text' : kindOf(c.text, h), text: c.text, html: h, secret: s }); }
      else if (c.pic) { const k = Math.min(1, 2000 / Math.max(c.s.width, c.s.height)), im = k < 1 ? c.im.resize({ width: Math.round(c.s.width * k), height: Math.round(c.s.height * k), quality: 'best' }) : c.im; put({ kind: 'image', text: c.s.width + ' x ' + c.s.height, png: im.toPNG().toString('base64'), thumb: im.resize({ width: Math.min(c.s.width, 360) }).toJPEG(75).toString('base64') }); }
    } catch {} finally { busy = false; }
  }
  const watching = () => on() && setting('watch') !== false;
  function sync() { if (watching() && !timer) { tick(true); timer = setInterval(tick, 1000); if (timer.unref) timer.unref(); } else if (!watching() && timer) { clearInterval(timer); timer = null; last = null; } }
  const find = (id) => { const c = load().find((x) => x.id === id); if (!c) throw new Error('That item is gone.'); return c; };
  const short = (c) => ({ id: c.id, at: c.at, kind: c.kind, pin: c.pin, name: c.name, groups: c.groups, secret: c.secret, thumb: c.thumb, long: c.text.length, text: c.secret ? '' : c.text.slice(0, 600) });
  const label = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const OPS = {
    list: () => ({ watching: !!timer, items: load().map(short) }),
    get: ({ id }) => { const c = find(id); return { ...short(c), text: c.text, html: c.html, png: c.png }; },
    copy: async ({ id, plain }) => { const c = find(id), used = () => { throw new Error('Another program is using the clipboard. Try again.'); }; await board.put(c.kind === 'image' ? { png: Buffer.from(c.png, 'base64') } : { text: c.text, html: plain ? '' : c.html }).catch(used); if (c.kind !== 'image') last = { key: 't' + c.text }; else await tick(true); return {}; },
    pin: ({ id, on: yes, name }) => { const c = find(id); c.pin = yes === true; c.name = label(name) || c.name; save(); changed(); return {}; },
    group: ({ id, group, on: yes }) => { const c = find(id), g = label(group); if (!g) throw new Error('Give the collection a name.'); c.groups = c.groups.filter((x) => x !== g); if (yes === true) c.groups.push(g); save(); changed(); return {}; },
    'drop-group': ({ group }) => { for (const c of load()) c.groups = c.groups.filter((x) => x !== group); trim(); save(); changed(); return {}; },
    add: ({ text }) => { const t = String(text || '').slice(0, MAXT); if (!t.trim()) throw new Error('Type something first.'); const c = put({ kind: kindOf(t, ''), text: t, secret: secret(t) }); c.pin = true; save(); changed(); return { secret: c.secret }; },
    remove: ({ id }) => { load(); items = items.filter((c) => c.id !== id); vault.flush(lasting); changed(); return {}; },
    clear: () => { items = load().filter(kept); changed(); return {}; },
  };
  return { sync, tick, wipe() { load(); items = []; vault.flush(lasting); changed(); }, async run(op, args) { if (!Object.prototype.hasOwnProperty.call(OPS, op)) return { error: 'unknown' }; try { return await OPS[op](args && typeof args === 'object' ? args : {}); } catch (e) { return { error: String(e.message).slice(0, 200) }; } }, stop() { clearInterval(timer); timer = null; vault.flush(); } };
}
module.exports = { createClips, createBoard, secret };
