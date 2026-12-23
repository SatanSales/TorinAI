// Saves one new text file into the folder the person chose, and can take it back. Only .txt and .md, never over an existing file.
// "put" is for the person's own Save buttons (a report as Markdown or PDF): also always a new file.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const NAME = /^[^\\/:*?"<>|\u0000-\u001f\u202a-\u202e\u2066-\u2069]{1,80}\.(txt|md)$/i, RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)|^[. ]|[. ]\.(txt|md)$/i;
const sum = (b) => crypto.createHash('sha256').update(b).digest('hex');
// writes only when nothing with this name is there; false when there is
const fresh = (file, data) => { try { fs.writeFileSync(file, data, { flag: 'wx' }); return true; } catch (e) { if (e.code === 'EEXIST') return false; throw new Error('Windows did not let TorinAI save in that folder.'); } };
function createKeep({ trash }) {
  // where exactly the file would go; throws when that is not a plain new name directly in the chosen folder
  function plan(dir, name) {
    if (!NAME.test(name) || RESERVED.test(name)) throw new Error('This file name is not possible. Use a simple name that ends in .txt or .md.');
    let real; try { real = fs.realpathSync(dir); if (!fs.statSync(real).isDirectory()) throw 0; } catch { throw new Error('The chosen folder is not there any more. The person has to choose one again.'); }
    const file = path.join(real, name); if (path.dirname(file) !== real) throw new Error('This file name is not possible.');
    if (fs.existsSync(file)) throw new Error('There is already a file with this name, and it is not written over. Use another name.');
    return file;
  }
  return {
    plan,
    put(dir, name, ext, data) {
      const stem = String(name).normalize('NFKC').replace(/[^\p{L}\p{N} ,'()-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 70).trim() || 'Report'; if (!['md', 'pdf'].includes(ext)) throw new Error('unknown kind');
      for (let i = 1; i < 200; i++) { const p = path.join(dir, (RESERVED.test(stem) ? 'Report' : stem) + (i > 1 ? ' (' + i + ')' : '') + '.' + ext); if (fresh(p, data)) return p; } throw new Error('No free file name was found.');
    },
    write(file, text) { const b = Buffer.from('\ufeff' + text.replace(/\r?\n/g, '\r\n'), 'utf8'); if (!fresh(file, b)) throw new Error('There is already a file with this name.'); return { file, sum: sum(b) }; },
    // only a file that is still exactly what was saved goes to the Recycle Bin
    async undo(u) { let b; try { b = fs.readFileSync(u.file); } catch { return { error: 'The file is not there any more.' }; } if (sum(b) !== u.sum) return { error: 'The file was changed since then, so it was left alone.' }; try { await trash(u.file); } catch { return { error: 'Windows could not move it to the Recycle Bin.' }; } return { ok: true }; },
  };
}
module.exports = { createKeep };
