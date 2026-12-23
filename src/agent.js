// Puts the agent core together and is its only entrance: the screen sends one of the words below, nothing else gets in. No word lets the AI in.
const path = require('path');
const C = require('./capabilities');
const { createPermissions } = require('./permissions');
const { createAudit } = require('./audit');
const { createBroker } = require('./broker');
const { createTools } = require('./tools');
const { createEngine } = require('./engine');
const { createKeep } = require('./keep');
const { createFiles } = require('./files');

function createAgent({ dir, safe, chats, turn, ready, pickFiles, pickFolder, helper, trash, box, changed }) {
  let soon = null; const told = () => { if (!soon) soon = setTimeout(() => { soon = null; changed(state()); }, 60); };
  const audit = createAudit({ dir, safe }), keep = createKeep({ trash });
  const perms = createPermissions({ dir, safe, log: (k, t) => audit.add(k, t), changed: () => { broker.recheck(); told(); } });
  // documents: a reader of its own, which can open only what is put in front of it here
  let next = []; const reader = createFiles({ choose: async () => next, chooseFolder: async () => '', helper, picture: null, showInFolder: () => {} }), texts = new Map();
  async function words(doc, signal, most) {
    if (texts.has(doc.path)) return texts.get(doc.path);
    next = [doc.path]; const f = ((await reader.run('pick', { kind: 'words' })).files || [])[0]; if (!f || f.error) throw new Error((f && f.error) || 'The document could not be opened.');
    const w = await reader.run('words', { id: f.id }); if (w.error) throw new Error(w.error); let text = w.text || '';
    if (w.pages) { const l = []; for (let p = 0; p < Math.min(w.pages, most) && !signal.aborted; p++) { const r = await reader.run('read', { id: f.id, page: p }); l.push('[page ' + (p + 1) + ']\n' + (r.error ? '(could not be read)' : r.text)); } if (w.pages > most) l.push('[only the first ' + most + ' of ' + w.pages + ' pages were read]'); text = l.join('\n'); }
    if (signal.aborted) throw new Error('Stopped.'); if (texts.size > 9) texts.delete(texts.keys().next().value); texts.set(doc.path, text); return text;
  }
  const tools = createTools({ chats, words, box, keep, folder: () => perms.folder() });
  const broker = createBroker({ perms, audit, tools, changed: told });
  const engine = createEngine({ dir, safe, turn, broker, perms, audit, tools, changed: told });
  const state = () => ({ ...perms.state(), box: box.state(), ready: ready(), tasks: engine.list(), active: engine.active(), asks: broker.pending(), limits: engine.limits });
  const picked = new Map(); let count = 0;
  const OPS = {
    get: () => ({ state: state(), about: { levels: C.LEVELS, warning: C.WARNING, injection: C.INJECTION, never: C.NEVER, tools: C.TOOLS } }),
    log: () => ({ list: audit.list(200), whole: audit.whole() }),
    'clear-log': () => { audit.clear(); return { ok: true }; },
    propose: (a) => perms.propose(String(a.kind), String(a.id)),
    async confirm(a) {
      let folder = ''; if (a.folder === true) { folder = await pickFolder(); if (!folder) return { cancel: true }; if (path.parse(folder).root === folder) return { error: 'Choose a folder, not a whole drive.' }; }
      const r = perms.confirm(a.ticket, { understood: a.understood === true, folder }); if (r.ok && perms.level() !== 'restricted' && !box.state()) box.test().then(told); return r;
    },
    lower: (a) => perms.lower(String(a.id)), off: (a) => perms.off(String(a.id)), always: (a) => perms.setAlways(String(a.id), a.on === true),
    'all-off': () => { engine.stop(); return perms.allOff(); },
    'test-box': async () => { const r = await box.test(); told(); return { ok: r.ok }; },
    async pick() { const l = (await pickFiles({ name: 'Documents', extensions: ['txt', 'md', 'csv', 'json', 'xml', 'html', 'log', 'docx', 'pdf'], many: true })) || []; return { docs: l.slice(0, 10).map((p) => { const id = 'd' + ++count; picked.set(id, p); return { id, name: path.basename(p) }; }) }; },
    start(a) { if (!ready()) return { error: 'TorinAI needs a key first. Add one in Settings.' }; const docs = (Array.isArray(a.docs) ? a.docs : []).slice(0, 10).map((id) => picked.get(id)).filter(Boolean).map((p) => ({ name: path.basename(p).slice(0, 200), path: p })); texts.clear(); return engine.start({ goal: a.goal, docs, planFirst: a.planFirst !== false }); },
    stop: (a) => engine.stop(a.id), resume: (a) => { texts.clear(); return engine.resume(a.id); }, remove: (a) => engine.remove(String(a.id)), step: (a) => engine.step(a.id, a.n), undo: (a) => engine.undo(a.id, a.n, keep.undo),
    answer: (a) => broker.answer(a.id, a.yes === true),
  };
  return {
    async run(op, a) { if (!Object.prototype.hasOwnProperty.call(OPS, op)) return { error: 'unknown' }; try { return await OPS[op](a && typeof a === 'object' ? a : {}); } catch { return { error: 'That did not work.' }; } },
    note: (text) => audit.add('permission', text), stop() { clearTimeout(soon); engine.close(); reader.stop(); changed = () => {}; }, perms, engine, broker, audit, box,
  };
}
module.exports = { createAgent };
