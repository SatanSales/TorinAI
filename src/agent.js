// Puts the agent core together and is its only entrance: the screen sends one of the words below, nothing else gets in. No word lets the AI in.
const path = require('path');
const C = require('./capabilities');
const { createPermissions } = require('./permissions');
const { createAudit } = require('./audit');
const { createBroker } = require('./broker');
const { createTools } = require('./tools');
const { createEngine } = require('./engine');
const { createKeep } = require('./keep');
const command = require('./command');
const { createOpener, requested, heard } = require('./opener');
const { createHelper } = require('./helper');
const { createMcp } = require('./mcp');
const { createFiles } = require('./files');
const { createWeb } = require('./web');
const { createMemory } = require('./memory');
const { createPlanner } = require('./planner');
const { createSorter } = require('./sorter');
const { createSkills } = require('./skills');
const R = require('./report');

function createAgent({ dir, safe, chats, turn, room, ready, pickFiles, pickFolder, helper, trash, box, net, searchKey, changed, remembered = () => {}, planned = () => {}, skilled = () => {}, notify = () => {}, tick, homes = [] }) {
  let soon = null; const told = () => { if (!soon) soon = setTimeout(() => { soon = null; changed(state()); }, 60); };
  const audit = createAudit({ dir, safe }), keep = createKeep({ trash });
  const perms = createPermissions({ dir, safe, log: (k, t) => audit.add(k, t), changed: () => { broker.recheck(); told(); } });
  // documents: a reader of its own, which can open only what is put in front of it here
  const readerOf = () => { let next = []; const reader = createFiles({ choose: async () => next, chooseFolder: async () => '', helper, picture: null, showInFolder: () => {} }), texts = new Map();
  async function words(doc, signal, most) {
    if (texts.has(doc.path)) return texts.get(doc.path);
    next = [doc.path]; const f = ((await reader.run('pick', { kind: 'words' })).files || [])[0]; if (!f || f.error) throw new Error((f && f.error) || 'The document could not be opened.');
    const w = await reader.run('words', { id: f.id }); if (w.error) throw new Error(w.error); let text = w.text || '';
    if (w.pages) { const l = []; for (let p = 0; p < Math.min(w.pages, most) && !signal.aborted; p++) { const r = await reader.run('read', { id: f.id, page: p }); l.push('[page ' + (p + 1) + ']\n' + (r.error ? '(could not be read)' : r.text)); } if (w.pages > most) l.push('[only the first ' + most + ' of ' + w.pages + ' pages were read]'); text = l.join('\n'); }
    if (signal.aborted) throw new Error('Stopped.'); if (texts.size > 49) texts.delete(texts.keys().next().value); texts.set(doc.path, text); return text;
  } return { words, forget: () => texts.clear(), stop: () => reader.stop() }; };
  const papers = readerOf(), shelf = readerOf(); // the documents of tasks, and those the person added to the search on the Memory page
  const web = createWeb({ net, box, getKey: searchKey });
  const memory = createMemory({ dir, safe, chats, pickFiles, pickFolder, keep, nameOf: (p) => path.basename(p), may: () => perms.can('memory'), log: (t, kind = 'permission') => audit.add(kind, t), changed: remembered, words: async (d) => { shelf.forget(); return shelf.words(d, new AbortController().signal, 200); } });
  const mcp = createMcp({ dir, safe, log: (t) => audit.add('permission', t), changed: told });
  const opener = createOpener(((h) => ({ windows: () => h.ask({ op: 'list' }) }))(createHelper('windows')));
  // the parts below know each other only through these few words
  const skills = createSkills({ dir, safe, now: () => Date.now(), pickFolder, log: (t) => audit.add('permission', t), changed: skilled });
  const plan = { heard: () => null }; const tools = createTools({ chats, memory, planner: plan, skills, words: papers.words, box, keep, web, command, mcp, opener, folder: () => perms.folder() });
  const broker = createBroker({ perms, audit, tools, changed: told, bars: (task, n) => skills.bars(task.loaded, n), opened: (q) => plan.asked(q) });
  const engine = createEngine({ dir, safe, turn, paper: (d, signal) => papers.words(d, signal, 60), room, broker, perms, audit, tools, budget: { left: () => plan.budget.left(), spend: (n) => plan.budget.spend(n), limit: () => plan.budget.limit() }, ended: (t) => { mcp.end(); plan.ended(t); }, changed: told });
  Object.assign(plan, createPlanner({ dir, safe, now: () => Date.now(), engine: { ...engine, start: (x) => { papers.forget(); return engine.start(x); } }, perms, audit, net, turn, ready, notify, changed: planned, tick }));
  const tidy = readerOf(), sorter = createSorter({ pickFolder, turn, ready, audit, words: (d, signal, n) => { tidy.forget(); return tidy.words(d, signal, n); }, forbidden: () => [dir, ...homes] });
  const state = () => ({ ...perms.state(), box: box.state(), ready: ready(), tasks: engine.list(), active: engine.active(), asks: broker.pending(), limits: engine.limits, mcp: mcp.list() });
  const picked = new Map(); let count = 0, refused = false;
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
    async pick() { const l = (await pickFiles({ name: 'Documents', extensions: ['txt', 'md', 'csv', 'json', 'xml', 'html', 'log', 'docx', 'pdf'], many: true })) || []; return { docs: l.slice(0, 50).map((p) => { const id = 'd' + ++count; picked.set(id, p); return { id, name: path.basename(p) }; }) }; },
    start(a) { if (!ready()) return { error: 'TorinAI needs a key first. Add one in Settings.' }; const docs = (Array.isArray(a.docs) ? a.docs : []).slice(0, 50).map((id) => picked.get(id)).filter(Boolean).map((p) => ({ name: path.basename(p).slice(0, 200), path: p })); papers.forget(); return engine.start({ goal: a.goal, docs, planFirst: a.planFirst !== false, goes: a.goes }); },
    stop: (a) => engine.stop(a.id), resume: (a) => { papers.forget(); return engine.resume(a.id); }, remove: (a) => engine.remove(String(a.id)), step: (a) => engine.step(a.id, a.n), undo: (a) => engine.undo(a.id, a.n, keep.undo),
    // a finished research report: its quotes to look at, and saving it where the person says. The person presses these, never the AI
    report(a) { const t = engine.whole(a.id); return t && t.report ? { quotes: t.report.quotes } : { error: 'gone' }; },
    async export(a) {
      const t = engine.whole(a.id), day = (x) => new Date(x).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }); if (!t || !t.report || !['md', 'pdf'].includes(a.kind)) return { error: 'There is no report to save.' };
      const dir = await pickFolder(); if (!dir) return { cancel: true }; const title = t.goal.split('\n')[0].slice(0, 200); let data = '\ufeff' + R.markdown(t);
      if (a.kind === 'pdf') { const p = await box.paper({ title, date: day(t.at), note: R.NOTE, text: t.report.text, quotes: t.report.quotes, pages: t.report.pages.map((x) => ({ ...x, read: day(x.at) })) }); if (!p.pdf) return { error: p.error }; data = p.pdf; }
      try { return { ok: true, name: path.basename(keep.put(dir, title, a.kind, data)) }; } catch (e) { return { error: e.message }; }
    },
    answer: (a) => broker.answer(a.id, a.yes === true),
    // only the person's screen adds or removes an MCP server
    'mcp-add': (a) => mcp.add(a.name, a.command), 'mcp-remove': (a) => mcp.remove(a.name),
  };
  return {
    async run(op, a) { if (!Object.prototype.hasOwnProperty.call(OPS, op)) return { error: 'unknown' }; try { return await OPS[op](a && typeof a === 'object' ? a : {}); } catch { return { error: 'That did not work.' }; } },
    // on a call: the person's own words may open something at once, but only while they have that switched on
    opens: () => perms.can('open'), ready2open: () => { if (perms.can('open')) opener.warm(); },
    // the first "open ..." asks on the screen for this one ability; a no counts until TorinAI is started again
    wants: (text) => !perms.can('open') && !refused && !!heard(text) && requested(text).open,
    // asked for only when the words really name something that is here, so "start a story" asks nothing
    names: (text, typed) => opener.known(text, typed),
    async allowOpen(ask) { const t = perms.propose('tool', 'open'); if (t.error) return false; if (!(await ask())) { refused = true; return false; } return perms.confirm(t.ticket).ok === true; },
    async open(words, how) { if (!perms.can('open')) return null; const r = await opener.voice(words, how); if (r && r.opened) audit.add('done', 'Opened on a call: ' + r.opened); return r; },
    note: (text) => audit.add('permission', text), stop() { clearTimeout(soon); engine.close(); mcp.end(); papers.stop(); shelf.stop(); tidy.stop(); memory.stop(); plan.stop(); skills.stop(); changed = () => {}; }, plan, sorter, skills, docsOf: (l) => (Array.isArray(l) ? l : []).slice(0, 50).map((id) => picked.get(id)).filter(Boolean).map((p) => ({ name: path.basename(p).slice(0, 200), path: p })), perms, engine, broker, audit, box, web, memory, may: perms.can, level: () => perms.level(),
  };
}
module.exports = { createAgent };
