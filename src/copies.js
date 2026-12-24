// Before a new version of TorinAI (or an older one again) touches the saved data for the first time, it is copied to the folder "copies". The last three
// copies stay. They are as encrypted as the originals. Left out: keys, permissions and the action log. What the person deletes is deleted here too.
const fs = require('fs'), path = require('path');
const NOT = ['permissions.bin', 'actions.bin', 'measure.bin'], KEEP = 3, wanted = (f) => (/^[a-z]+\.bin$/.test(f) && !NOT.includes(f)) || f === 'settings.json' || f === 'Local State';
const OURS = /^before-[\w.-]{1,40}-(\d{4}-\d\d-\d\d-\d{4})$/, plain = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
// what a record is called: most have an id, a skill has a name
const idOf = (r) => (plain(r) ? r.id || r.name || '' : ''), lists = (x) => (Array.isArray(x) ? [x] : plain(x) ? Object.values(x).filter(Array.isArray) : []);
const idsOf = (x) => new Set(lists(x).flat().map(idOf).filter(Boolean));

function createCopies({ dir, safe, now = Date.now }) {
  const home = path.join(dir, 'copies'), mark = path.join(home, 'version.txt');
  const folders = () => { try { return fs.readdirSync(home, { withFileTypes: true }).filter((d) => d.isDirectory() && OURS.test(d.name)).map((d) => d.name).sort((a, b) => (OURS.exec(a)[1] < OURS.exec(b)[1] ? -1 : 1)); } catch { return []; } };
  const noKeys = (raw) => { const { keyEnc: _a, keyring: _b, ...rest } = JSON.parse(raw); return Buffer.from(JSON.stringify(rest)); };
  // only the files written here go; a folder with anything else in it stays
  const drop = (name) => { for (const f of fs.readdirSync(path.join(home, name)).filter(wanted)) try { fs.unlinkSync(path.join(home, name, f)); } catch {} try { fs.rmdirSync(path.join(home, name)); } catch {} };
  return {
    // the folder of the new copy, '' when none was needed, null when it could not be made (the next start tries again)
    before(version) {
      try {
        let last = ''; try { last = fs.readFileSync(mark, 'utf8').trim(); } catch {} if (last === version) return '';
        const have = fs.existsSync(dir) ? fs.readdirSync(dir).filter(wanted) : []; let made = '';
        if (have.some((f) => f.endsWith('.bin'))) {
          const at = path.join(home, 'before-' + version + '-' + new Date(now()).toISOString().slice(0, 16).replace('T', '-').replace(':', '')), part = at + '.part'; fs.mkdirSync(part, { recursive: true });
          for (const f of have) { let data = fs.readFileSync(path.join(dir, f)); if (f === 'settings.json') try { data = noKeys(data); } catch { continue; } fs.writeFileSync(path.join(part, f), data); if (!fs.readFileSync(path.join(part, f)).equals(data)) throw new Error('not the same'); }
          fs.renameSync(part, at); made = at; for (const old of folders().slice(0, -KEEP)) drop(old);
        }
        fs.mkdirSync(home, { recursive: true }); fs.writeFileSync(mark, version); return made;
      } catch { return null; }
    },
    // takes the records with these ids out of the file with this name in every copy; false when one could not be changed
    forget(file, gone) {
      let ok = true; const stay = (l) => l.filter((r) => !gone.has(idOf(r)));
      for (const name of folders()) {
        const f = path.join(home, name, file); if (!fs.existsSync(f)) continue;
        try {
          const all = JSON.parse(safe.decryptString(fs.readFileSync(f))), box = plain(all) && all.$format ? all.data : all; if (![...idsOf(box)].some((id) => gone.has(id))) continue;
          const left = Array.isArray(box) ? stay(box) : Object.fromEntries(Object.entries(box).map(([k, v]) => [k, Array.isArray(v) ? stay(v) : v])); fs.writeFileSync(f + '.new', safe.encryptString(JSON.stringify(box === all ? left : { ...all, data: left }))); fs.renameSync(f + '.new', f);
        } catch { ok = false; }
      }
      return ok;
    },
  };
}
module.exports = { createCopies, idOf, idsOf };
