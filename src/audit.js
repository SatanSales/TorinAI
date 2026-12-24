// The action log: what was allowed, refused, done and what came of it. Encrypted by Windows, the newest 1500 lines. Every line carries a sum of the
// line before it, so a line that was changed or taken out shows. That finds accidents and clumsy edits; a program running under the same Windows
// account could rewrite the whole file. It holds names and outcomes, not the contents of chats or documents.
const crypto = require('crypto');
const { createVault } = require('./vault');
const MAX = 1500, KINDS = new Set(['permission', 'task', 'allowed', 'declined', 'refused', 'started', 'done', 'failed', 'undone']);
const sum = (e) => crypto.createHash('sha256').update(JSON.stringify([e.before, e.at, e.kind, e.text, e.task])).digest('hex').slice(0, 32);

function createAudit({ dir, safe, now = Date.now }) {
  const vault = createVault({ dir, name: 'actions', safe, now }); let list = null;
  const load = () => { if (!list) { const raw = vault.read(); list = Array.isArray(raw) ? raw.filter((e) => e && typeof e.text === 'string' && KINDS.has(e.kind)) : []; } return list; };
  return {
    // true only when the line is safely on the disk
    add(kind, text, task = '') {
      const l = load(), e = { before: l.length ? l[l.length - 1].sum : '', at: now(), kind: KINDS.has(kind) ? kind : 'task', text: String(text).replace(/\s+/g, ' ').slice(0, 2400), task: String(task).slice(0, 40) };
      e.sum = sum(e); l.push(e); if (l.length > MAX) list = l.slice(-MAX); return vault.flush(load) === true;
    },
    list: (n = 100) => load().slice(-n).reverse().map(({ at, kind, text, task }) => ({ at, kind, text, task })),
    whole: () => load().every((e, i) => e.sum === sum(e) && (i === 0 || e.before === list[i - 1].sum)),
    clear() { list = []; vault.flush(load); this.add('permission', 'You deleted the action log'); },
  };
}
module.exports = { createAudit };
