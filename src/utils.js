// The utilities: which ones exist, what each may ask for, and what each keeps. Every utility has its own settings, its own data and its own
// permissions; one can never read another's. The permission answers live here, in the main process, and are checked here each time.
// To add a utility: one line in KNOWN, one file in ui/utils/, one script line in ui/bar.html. See HANDOFF.md.
const { createVault } = require('./vault');
const KNOWN = Object.freeze({
  files: ['files'],       // only the files the person picks, one window at a time
  windows: ['windows'],   // names and places of open windows, and moving them
  clip: ['clipboard'],    // what is copied while TorinAI is open
  audio: ['media'],       // what is playing on this PC, and its sound for the moving bars
  guide: ['call'],        // the microphone and one picked window, only during a call
  voice: ['microphone'],  // the microphone while recording; the recording goes to the person's AI service
  power: ['shutdown'],    // Windows' own shutdown timer, started and called off by the person
});
const START = ['guide', 'files', 'windows', 'clip', 'power']; // on the dashboard until the person changes it
const MAX_DATA = 3000000;
const has = (id) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(KNOWN, id);
const plain = (v) => v && typeof v === 'object' && !Array.isArray(v);

function cleanSettings(v) {
  const out = {}; if (!plain(v)) return out;
  for (const [k, x] of Object.entries(v).slice(0, 40)) if (/^[a-z][A-Za-z0-9]{0,30}$/.test(k) && (typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x)) || (typeof x === 'string' && x.length <= 300))) out[k] = x;
  return out;
}
function cleanData(v) { try { const t = JSON.stringify(v); return t === undefined || t.length > MAX_DATA ? undefined : JSON.parse(t); } catch { return undefined; } }

function createUtils({ dir, safe, now = Date.now }) {
  const vault = createVault({ dir, name: 'utilities', safe, now });
  let items = null, old = {}; // old: what removed utilities had saved; kept as it is, never shown and never thrown away by itself
  const fresh = (id) => ({ on: true, pinned: START.includes(id), settings: {}, data: null, allow: {}, at: 0 });
  function all() {
    if (items) return items;
    const raw = vault.read() || {}; items = {};
    for (const id of Object.keys(KNOWN)) {
      const r = plain(raw[id]) ? raw[id] : {}, f = fresh(id);
      items[id] = { on: r.on !== false, pinned: typeof r.pinned === 'boolean' ? r.pinned : f.pinned, settings: cleanSettings(r.settings), data: cleanData(r.data) ?? null, allow: allowOf(id, r.allow), at: Number.isFinite(r.at) ? r.at : 0 };
    }
    old = Object.fromEntries(Object.entries(plain(raw) ? raw : {}).filter(([id]) => !has(id)));
    return items;
  }
  const allowOf = (id, v) => Object.fromEntries(KNOWN[id].filter((p) => plain(v) && v[p] === true).map((p) => [p, true])); // only what this utility declared
  const everything = () => ({ ...old, ...all() });
  return {
    all,
    can: (id, perm) => has(id) && all()[id].on && all()[id].allow[perm] === true,
    // changes one utility only; anything not listed here is ignored
    set(id, p) {
      if (!has(id) || !plain(p)) return null; const it = all()[id];
      if (typeof p.on === 'boolean') it.on = p.on;
      if (typeof p.pinned === 'boolean') it.pinned = p.pinned;
      if (plain(p.settings)) it.settings = cleanSettings({ ...it.settings, ...p.settings });
      if ('data' in p) { const d = cleanData(p.data); if (d === undefined) return null; it.data = d; it.at = now(); }
      if (plain(p.allow)) it.allow = allowOf(id, { ...it.allow, ...p.allow });
      if (p.reset === true) items[id] = { ...fresh(id), on: it.on, pinned: it.pinned };
      vault.later(everything); return this.brief(id);
    },
    brief: (id) => { const { data, ...rest } = all()[id]; return { id, ...rest, needs: KNOWN[id] }; },
    flush: () => vault.flush(),
    stop: () => vault.flush(),
  };
}
module.exports = { createUtils, KNOWN };
