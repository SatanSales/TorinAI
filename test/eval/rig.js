// The pretend PC and the pretend world the benchmark runs in. The app's own modules do the work; nothing real is opened, and nothing of the person is read.
const fs = require('fs'), os = require('os'), path = require('path'), { EventEmitter } = require('events');
const { createOpener } = require('../../src/opener'), { createTools } = require('../../src/tools'), { createBroker } = require('../../src/broker'), { createEngine } = require('../../src/engine'), { createSteps } = require('../../src/steps'), { createGemini } = require('../../src/gemini');
const C = require('./cases'), MODEL = process.env.TORIN_BENCH_MODEL || 'qwen3.5:4b-q4_K_M';
const safe = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from('x' + s), decryptString: (b) => b.toString().slice(1) }, tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), 'torin-bench-' + n + '-'));

function pc() {
  const home = tmp('pc'), ran = []; let fails = '';
  for (const f of C.FOLDERS) fs.mkdirSync(path.join(home, f), { recursive: true }); for (const f of C.FILES) fs.writeFileSync(path.join(home, f), 'x');
  const run = (exe, args) => { const p = new EventEmitter(); p.unref = () => {}; p.kill = () => {};
    if (/powershell/i.test(exe)) { p.stdout = new EventEmitter(); p.stdout.setEncoding = () => {}; setImmediate(() => { p.stdout.emit('data', JSON.stringify(C.APPS.map((n) => ({ Name: n, AppID: 'id-' + n })))); p.emit('close', 0); }); return p; }
    const t = args.at(-1), q = /[?&]q=([^&]+)/.exec(t), name = t.startsWith('shell:') ? t.replace('shell:AppsFolder\\id-', '') : q ? 'search:' + decodeURIComponent(q[1]).toLowerCase() : /^https/.test(t) ? new URL(t).hostname : path.basename(t).replace(/\.\w+$/, '');
    if (name === fails) setImmediate(() => p.emit('error', Object.assign(new Error('spawn EACCES'), { code: 'EACCES' }))); else { ran.push(name); setImmediate(() => p.emit('spawn')); } return p; };
  return { ran, fail: (n) => (fails = n), opener: createOpener({ run, roots: [home], shared: null, gap: 0 }) };
}
// how a wanted thing is written in the list of what ran
const HOST = { youtube: 'youtube.com', gmail: 'mail.google.com', github: 'github.com', netflix: 'netflix.com', twitch: 'twitch.tv' }, host = (w) => HOST[w] || w;

// the real chat engine, talking only to the model program on this PC. seen: what each request cost
function local(seen = []) {
  const f = async (u, o) => { const at = Date.now(), r = await fetch(u, o), c = r.clone(); c.json().then((j) => seen.push({ ms: Date.now() - at, in: (j.usage || {}).prompt_tokens || 0, out: (j.usage || {}).completion_tokens || 0 })).catch(() => {}); return r; };
  const chat = createGemini({ getKey: () => 'none', emit: () => {}, fetchImpl: f, getService: () => ({ id: 'local', model: MODEL }), getModel: () => MODEL }); return { chat, seen, plan: createSteps({ ask: (system, text, schema, signal) => chat.shaped({ model: MODEL, system, text, schema, signal }) }) };
}

// tasks in a pretend world. world: { docs: [{name, text}], chats: [[title, a, b]], memory: [], calendar }. yes: how many questions the person was asked
function tasks({ turn, world, dir = tmp('task'), now = () => new Date(2026, 2, 10, 9, 30) }) {
  let asked = 0; const log = { add: () => true }, on = ['calculator', 'clock', 'chats', 'documents', 'memory', 'calendar', 'save', 'entry'], saved = [], added = [];
  const perms = { enabled: () => on, can: (id) => on.includes(id), always: () => false }, shared = (a, b) => { const w = b.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []; return (a.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).some((x) => w.includes(x)); };
  const chats = () => (world.chats || []).map(([title, a, b], i) => ({ id: 'c' + i, title, at: now().getTime() - (i + 1) * 864e5, find: (title + ' ' + a + ' ' + b).toLowerCase(), items: [{ kind: 'user', text: a }, { kind: 'ai', text: b }] }));
  const text = async (d) => { const x = (world.docs || []).find((y) => 'made up ' + y.name === d.path); if (!x) throw new Error('The document could not be opened.'); return x.text; };
  const tools = createTools({ chats: { list: chats, get: (id) => chats().find((c) => c.id === id) }, memory: { find: (w) => (world.memory || []).filter((m) => shared(w, m)).join('\n') }, planner: { agenda: async () => world.calendar || 'Nothing.', look: () => 'Nothing.', draft: (a) => ({ entry: a, what: a.text }), add: (p) => added.push(p.entry) }, skills: { menu: () => '' }, words: text, box: null, keep: { plan: (_f, n) => n, write: (n, b) => { saved.push({ name: n, text: b }); } }, folder: () => 'made up', now });
  const broker = createBroker({ perms, audit: log, tools, arm: 0, opened: (q) => { asked++; setImmediate(() => broker.answer(q.id, true)); } });
  let later = 0; const engine = createEngine({ dir, safe, turn, paper: text, broker, perms, audit: log, tools, now: () => Date.now() + later }); // an hour passes between two tasks
  return { engine, saved, added, asked: () => asked, async run(goal, planFirst = true) { const q = asked, at = Date.now(), r = engine.start({ goal, docs: (world.docs || []).map((d) => ({ name: d.name, path: 'made up ' + d.name })), planFirst }); if (r.error) throw new Error(r.error); await engine.idle(); const t = engine.whole(r.id); later += 3600000; return { ms: Date.now() - at, asked: asked - q, state: t.state, note: t.note, text: t.result, requests: t.used.requests, tokens: t.used.tokens, steps: t.steps.map((s) => s.tool + ':' + s.state), args: t.steps.map((s) => s.args), task: t }; } };
}
module.exports = { pc, host, local, tasks, safe, tmp, MODEL };
