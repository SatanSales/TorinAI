// One encrypted file: Windows protects it for this user account. Used for saved chats and for what the utilities keep.
// Without Windows encryption nothing is written. A damaged file is set aside, never written over. A file that only cannot be opened right now (Windows
// encryption not ready, another program holding it) stays where it is, and nothing is saved until the next start, so it is there again then.
// The same goes for a file in the shape of a newer TorinAI. The first shape has no mark, so that versions up to 2.11 can read it; from the second on a file
// is { $format: 2, data }. New parts inside the first shape need no mark: "saw" keeps what this version does not know.
const fs = require('fs');
const path = require('path');
const { createCopies, idOf, idsOf } = require('./copies');
const FORMAT = 1, newer = new Set(); // newer: the files that only a newer TorinAI can open
const plain = (x) => !!x && typeof x === 'object' && !Array.isArray(x), text = (x) => JSON.stringify(x);
const unknown = (raw, seen) => Object.fromEntries(Object.entries(raw).filter(([k]) => !(k in seen)));

// what a file holds beyond what this version read out of it, or null
function beyond(raw, seen) {
  if (text(raw) === text(seen)) return null;
  const records = (a, b) => { const was = new Map(a.map((r) => [idOf(r), r])), m = new Map(); for (const r of b) { const id = idOf(r), old = id && was.get(id); if (old && text(old) !== text(r)) m.set(id, { raw: old, seen: text(r), more: unknown(old, r) }); } return m; };
  if (Array.isArray(raw)) return { list: records(raw, seen) };
  return { more: unknown(raw, seen), lists: Object.fromEntries(Object.keys(seen).filter((k) => Array.isArray(seen[k]) && Array.isArray(raw[k])).map((k) => [k, records(raw[k], seen[k])])) };
}
// a record nobody changed goes back exactly as it was; a changed one keeps the parts that are unknown here
function together(x, b) {
  const list = (l, m) => l.map((r) => { const o = m.get(idOf(r)); return !o ? r : text(r) === o.seen ? o.raw : { ...o.more, ...r }; });
  return Array.isArray(x) ? list(x, b.list) : { ...b.more, ...Object.fromEntries(Object.entries(x).map(([k, v]) => [k, b.lists[k] && Array.isArray(v) ? list(v, b.lists[k]) : v])) };
}

function createVault({ dir, name, safe, now = Date.now }) {
  const file = path.join(dir, name + '.bin');
  const can = () => { try { return !!safe && safe.isEncryptionAvailable(); } catch { return false; } };
  let blocked = false, timer = null, source = null, found = null, more = null, had = null; const gone = new Set();
  const tooNew = () => { blocked = true; newer.add(name); };
  function write() {
    clearTimeout(timer); timer = null;
    if (!source || blocked || !can()) return false;
    const x = source(); try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file + '.new', safe.encryptString(text(more ? together(x, more) : x))); fs.renameSync(file + '.new', file); } catch { return false; }
    const has = idsOf(x); if (had) for (const id of had) if (!has.has(id)) gone.add(id); had = has; for (const id of has) gone.delete(id);
    if (gone.size && createCopies({ dir, safe }).forget(name + '.bin', gone)) gone.clear(); return true;
  }
  return {
    read() {
      if (!fs.existsSync(file)) return null;
      let raw; try { if (!can()) throw new Error('not now'); raw = fs.readFileSync(file); } catch { blocked = true; return null; }
      try { found = JSON.parse(safe.decryptString(raw)); }
      catch { try { fs.renameSync(file, path.join(dir, name + '-unreadable-' + now() + '.bin')); } catch { blocked = true; } return null; }
      if (plain(found) && '$format' in found && found.$format !== FORMAT) { tooNew(); found = null; } return found;
    },
    // called once after reading, with what this version understood of it
    saw(seen) {
      had = idsOf(seen); if (!found) return; if (typeof found !== 'object' || Array.isArray(found) !== Array.isArray(seen)) tooNew(); else more = beyond(found, seen); found = null;
    },
    forget() { more = null; }, // the person deletes everything, so also what this version cannot show
    later(get) { source = get; clearTimeout(timer); timer = setTimeout(write, 400); },
    flush(get) { if (get) source = get; return get || timer ? write() : true; }, // true when it is on the disk
    available: can,
  };
}
module.exports = { createVault, newer, FORMAT };
