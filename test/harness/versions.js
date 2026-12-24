// Does saved data survive a new version, and going back to an old one? With the real code of released versions and made-up data.
// Unpack each version first:  git archive v2.10.0 src package.json | tar -x -C <folder>/v2.10.0
// node test/harness/versions.js <folder>            each old version writes, this one reads and changes something, the old one reads again
// node test/harness/versions.js <folder> keep       the same, and the files of each version go to test/saved, where saved.test.js uses them
const fs = require('fs'), os = require('os'), path = require('path'), HERE = path.join(__dirname, '..', '..');
const safe = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString() }, tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'torin-ver-')), NOW = 1798000000000, now = () => NOW;
function open(root, dir) {
  const has = (n) => fs.existsSync(path.join(root, 'src', n + '.js')), get = (n) => require(path.join(root, 'src', n)), a = {};
  a.store = get('store').createStore(dir); a.chats = get('chats').createChats({ dir, safe, now }); a.utils = get('utils').createUtils({ dir, safe, now });
  a.clips = get('clips').createClips({ dir, safe, now, picture: {}, on: () => true, setting: () => undefined, board: { look: async () => a.board, html: async () => '', put: async () => {} } });
  if (has('memory')) a.memory = get('memory').createMemory({ dir, safe, now, chats: a.chats, words: async () => '', pickFiles: async () => [], pickFolder: async () => '', keep: {}, nameOf: (p) => p, may: () => true });
  if (has('planner')) a.planner = get('planner').createPlanner({ dir, safe, now, engine: { list: () => [] }, perms: { can: () => true }, audit: { add() {} }, net: {}, turn: async () => ({}), ready: () => true, tick: 1e6 });
  if (has('skills')) { let t = NOW; a.skills = get('skills').createSkills({ dir, safe, now: () => (t += 2000), pickFolder: async () => a.folder }); }
  return a;
}
async function write(root, dir) {
  const a = open(root, dir); a.store.set({ theme: 'winter', myLimit: 42, service: 'groq', keyring: { groq: 'QUJD' }, keyEnc: 'QUJD' }); a.store.flush();
  a.chats.put('chat0001', [{ kind: 'user', text: 'How long do I boil an egg?' }, { kind: 'bot', text: 'Seven minutes.' }]); a.chats.put('chat0002', [{ kind: 'user', text: 'Namen für Käse, 日本' }]); a.chats.flush();
  a.utils.set('windows', { data: [{ name: 'Work', w: 1 }], settings: { gap: 4 } }); a.utils.flush(); a.board = { text: 'pinned words' }; await a.clips.tick(); const l = await a.clips.run('list'); if (l.items && l.items[0]) await a.clips.run('pin', { id: l.items[0].id, on: true }); a.clips.stop();
  if (a.memory) await a.memory.run('add', { text: 'I live in Oslo' });
  if (a.planner) { await a.planner.run('todo-add', { text: 'Buy milk' }); a.planner.stop(); }
  if (a.skills) { a.folder = path.join(tmp(), 'tidy'); fs.mkdirSync(a.folder); fs.writeFileSync(path.join(a.folder, 'SKILL.md'), '---\nname: tidy\ndescription: Tidy text\n---\nMake it tidy.'); const p = await a.skills.run('pick'); await a.skills.run('install', { ticket: p.ticket, read: true, tools: [] }); }
}
async function look(root, dir) {
  const a = open(root, dir), s = a.store.get(), r = { theme: s.theme, limit: s.myLimit, key: s.keyring && s.keyring.groq, gemini: s.keyEnc, chats: a.chats.list().map((c) => c.id + ':' + a.chats.get(c.id).items.map((i) => i.text).join('|')).sort(), windows: a.utils.all().windows.data, gap: a.utils.all().windows.settings.gap, clips: ((await a.clips.run('list')).items || []).map((c) => c.text || c.kind) };
  if (a.memory) r.memories = (await a.memory.run('list')).items.map((m) => m.text); if (a.planner) { r.todos = (await a.planner.run('get')).todos.map((t) => t.text); a.planner.stop(); } if (a.skills) r.skills = (await a.skills.run('list')).list.map((x) => x.name); a.clips.stop(); return r;
}
module.exports = { open, write, look, tmp, safe, now };
if (require.main === module) (async () => {
  let bad = 0; for (const v of fs.readdirSync(process.argv[2]).sort()) {
    const root = path.resolve(process.argv[2], v), dir = tmp(); await write(root, dir); const first = await look(root, dir);
    if (process.argv[3] === 'keep') { const out = {}; for (const f of fs.readdirSync(dir)) if (/\.bin$|^settings\.json$/.test(f)) out[f] = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'), (k, x) => (k === 'from' ? 'C:\\made-up\\tidy' : x)); fs.writeFileSync(path.join(HERE, 'test', 'saved', v + '.json'), JSON.stringify({ files: out, look: first }, null, 1) + '\n'); }
    const up = await look(HERE, dir), a = open(HERE, dir); a.chats.put('chat0003', [{ kind: 'user', text: 'new' }]); a.chats.flush(); a.store.set({ myLimit: 43 }); a.store.flush(); a.utils.set('windows', { settings: { gap: 5 } }); a.utils.flush(); if (first.memories) { await a.memory.run('add', { text: 'My cat is Pixel' }); await a.planner.run('todo-add', { text: 'Buy tea' }); await a.skills.run('set', { name: 'tidy', on: false }); a.planner.stop(); } a.clips.stop();
    const back = await look(root, dir), miss = []; for (const k of Object.keys(first)) { if (JSON.stringify(up[k]) !== JSON.stringify(first[k])) miss.push('new version reads ' + k + ' differently'); if (['chats', 'memories', 'todos', 'skills', 'clips'].includes(k) ? !first[k].every((x) => back[k].includes(x)) : !['limit', 'gap'].includes(k) && JSON.stringify(back[k]) !== JSON.stringify(first[k])) miss.push('old version lost ' + k); }
    if (back.limit !== 43 || back.gap !== 5 || back.chats.length !== 3) miss.push('old version does not see the change'); bad += miss.length; console.log(v + ': ' + (miss.join('; ') || 'nothing lost, there and back') + ' (' + Object.values(first).flat().length + ' things looked at)');
  }
  process.exit(bad ? 1 : 0);
})();
