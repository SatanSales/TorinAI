// One encrypted file: Windows protects it for this user account. Used for saved chats and for what the utilities keep.
// Without Windows encryption nothing is written. A damaged file is set aside, never written over. A file that only cannot be opened right now (Windows
// encryption not ready, another program holding it) stays where it is, and nothing is saved until the next start, so it is there again then.
const fs = require('fs');
const path = require('path');

function createVault({ dir, name, safe, now = Date.now }) {
  const file = path.join(dir, name + '.bin');
  const can = () => { try { return !!safe && safe.isEncryptionAvailable(); } catch { return false; } };
  let blocked = false, timer = null, source = null;
  function write() {
    clearTimeout(timer); timer = null;
    if (!source || blocked || !can()) return false;
    try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file + '.new', safe.encryptString(JSON.stringify(source()))); fs.renameSync(file + '.new', file); return true; } catch { return false; }
  }
  return {
    read() {
      if (!fs.existsSync(file)) return null;
      let raw; try { if (!can()) throw new Error('not now'); raw = fs.readFileSync(file); } catch { blocked = true; return null; }
      try { return JSON.parse(safe.decryptString(raw)); }
      catch { try { fs.renameSync(file, path.join(dir, name + '-unreadable-' + now() + '.bin')); } catch { blocked = true; } return null; }
    },
    later(get) { source = get; clearTimeout(timer); timer = setTimeout(write, 400); },
    flush(get) { if (get) source = get; return get || timer ? write() : true; }, // true when it is on the disk
    available: can,
  };
}
module.exports = { createVault };
