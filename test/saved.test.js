// Saved data must outlive versions: files of every released version open, going back loses nothing, a newer file is never written over, and before a new
// version starts there is a copy. What the person deletes is gone from the copies too. test/saved holds made-up data written by the released versions.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { open, look, tmp, safe, now } = require('./harness/versions'), HERE = path.join(__dirname, '..'), SAVED = path.join(__dirname, 'saved');
const put = (dir, f, x) => fs.writeFileSync(path.join(dir, f), JSON.stringify(x)), raw = (dir, f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const { createCopies } = (() => { try { return require('../src/copies'); } catch { return {}; } })(), user = (text) => [{ kind: 'user', text }];

test('the files of every released version open, and nothing in them is missing', async () => {
  const all = fs.readdirSync(SAVED); assert.ok(all.length >= 7);
  for (const f of all) { const { files, look: want } = JSON.parse(fs.readFileSync(path.join(SAVED, f), 'utf8')), dir = tmp(); for (const [n, x] of Object.entries(files)) put(dir, n, x); const got = await look(HERE, dir); for (const k of Object.keys(want)) assert.deepStrictEqual(got[k], want[k], f + ' ' + k); }
});
test('the shape of the files has not changed, so versions up to 2.11 can still read them', async () => {
  const { files } = raw(SAVED, 'v2.11.0.json'), dir = tmp(); for (const [n, x] of Object.entries(files)) put(dir, n, x); const a = open(HERE, dir); a.chats.put('chat0003', user('new')); a.chats.flush(); a.store.set({ myLimit: 7 }); a.store.flush(); await a.memory.run('add', { text: 'My cat is Pixel' }); await a.planner.run('todo-add', { text: 'Buy tea' }); a.planner.stop(); a.clips.stop();
  for (const n of Object.keys(files)) { assert.strictEqual(Array.isArray(raw(dir, n)), Array.isArray(files[n]), n); assert.ok(!('$format' in raw(dir, n)), n); }
});
test('what a newer version added stays in the file: in records left alone completely, in changed ones as far as it is not replaced', async () => {
  const dir = tmp(), future = { id: 'future01', at: 1, title: 't', folder: 'Work', items: [{ kind: 'user', text: 'a', time: 5 }, { kind: 'picture', text: 'a new kind' }, { kind: 'bot', text: 'b' }] };
  put(dir, 'chats.bin', [future, { ...future, id: 'future02', quiet: true }]); let a = open(HERE, dir); a.chats.put('other001', user('x')); a.chats.put('future02', user('changed')); a.chats.flush(); let l = raw(dir, 'chats.bin');
  assert.deepStrictEqual(l.find((c) => c.id === 'future01'), future); const two = l.find((c) => c.id === 'future02'); assert.deepStrictEqual([two.folder, two.items, two.quiet], ['Work', user('changed'), undefined]);
  a.chats.remove('future01'); assert.ok(!/future01/.test(JSON.stringify(raw(dir, 'chats.bin'))), 'deleted is deleted'); a.chats.clear(); assert.deepStrictEqual(raw(dir, 'chats.bin'), []);
  put(dir, 'memories.bin', { items: [{ id: 'aaaaaaaaaaaa', text: 'I live in Oslo', at: 1, changed: 0, via: 'page', chat: '', color: 'red' }], docs: [], places: [1] }); put(dir, 'planner.bin', { todos: [{ id: 't1', text: 'Buy milk', at: 1, done: 0, due: '', people: ['Mira'] }], trips: [{ id: 'z' }] });
  a = open(HERE, dir); await a.memory.run('add', { text: 'My cat is Pixel' }); await a.planner.run('todo-add', { text: 'Buy tea' }); a.planner.stop(); const m = raw(dir, 'memories.bin'), p = raw(dir, 'planner.bin');
  assert.deepStrictEqual([m.items.find((x) => x.id === 'aaaaaaaaaaaa').color, m.places, p.todos.find((x) => x.id === 't1').people, p.trips], ['red', [1], ['Mira'], [{ id: 'z' }]]); await a.memory.run('clear'); assert.ok(!/Oslo|places/.test(JSON.stringify(raw(dir, 'memories.bin'))), 'delete all means all');
});
test('settings: unknown ones and unknown choices are kept, but have no effect; what the person sets wins', () => {
  const dir = tmp(); put(dir, 'settings.json', { theme: 'aurora', later: { a: 1 }, keyring: { groq: 'QUJD', newservice: 'REVG' }, models: { newservice: 'big-1' } }); let s = open(HERE, dir).store; assert.strictEqual(s.get().theme, 'desk'); assert.ok(!s.get().later && !s.get().keyring.newservice);
  s.set({ myLimit: 5 }); s.flush(); let r = raw(dir, 'settings.json'); assert.deepStrictEqual([r.theme, r.later, r.keyring, r.models.newservice, r.myLimit], ['aurora', { a: 1 }, { groq: 'QUJD', newservice: 'REVG' }, 'big-1', 5]);
  s.set({ theme: 'winter', keyring: {} }); s.flush(); r = raw(dir, 'settings.json'); assert.deepStrictEqual([r.theme, r.keyring], ['winter', { newservice: 'REVG' }]);
});
test('a file in the shape of a newer version is never written over, and the person is told', async () => {
  const { newer } = require('../src/vault'), dir = tmp(), F = { 'chats.bin': { $format: 2, data: { chats: [1] } }, 'memories.bin': { $format: 2, data: {} }, 'planner.bin': [5], 'permissions.bin': { $format: 3, all: true }, 'settings.json': { $format: 2, theme: 'x' } }; for (const [n, x] of Object.entries(F)) put(dir, n, x);
  newer.clear(); const a = open(HERE, dir); a.chats.put('other001', user('x')); a.chats.flush(); a.chats.clear(); await a.memory.run('add', { text: 'I live in Oslo' }); await a.planner.run('todo-add', { text: 'x y' }); a.planner.stop(); a.store.set({ theme: 'winter' }); assert.strictEqual(a.store.flush(), false);
  const p = require('../src/permissions').createPermissions({ dir, safe, now }); assert.strictEqual(p.can('files'), false); for (const [n, x] of Object.entries(F)) assert.deepStrictEqual(raw(dir, n), x, n); assert.ok(newer.has('chats') && newer.has('memories') && newer.has('planner') && a.store.newer);
  put(dir, 'chats.bin', { chats: [1] }); newer.clear(); const b = open(HERE, dir); b.chats.put('other001', user('x')); b.chats.flush(); assert.deepStrictEqual(raw(dir, 'chats.bin'), { chats: [1] }, 'another shape without a mark'); newer.clear();
});
test('a copy is made once before a new version touches anything, without keys; three stay', () => {
  const dir = tmp(), at = path.join(dir, 'copies'), run = (version, t) => createCopies({ dir, safe, now: () => Date.UTC(2027, 0, t) }).before(version), list = () => fs.readdirSync(at).filter((f) => f.startsWith('before-')).sort();
  assert.strictEqual(run('2.12.0', 1), ''); assert.deepStrictEqual(list(), [], 'a first start has nothing to copy'); put(dir, 'chats.bin', [{ id: 'chat0001', items: user('a') }]); put(dir, 'settings.json', { theme: 'winter', keyEnc: 'QUJD', keyring: { groq: 'REVG' } }); put(dir, 'permissions.bin', { x: 1 }); put(dir, 'actions.bin', [1]);
  run('2.12.0', 2); assert.deepStrictEqual(list(), [], 'the same version'); const one = run('2.13.0', 3); assert.match(one, /before-2\.13\.0-2027-01-0\d-\d{4}$/); assert.deepStrictEqual(fs.readdirSync(one).sort(), ['chats.bin', 'settings.json']); assert.deepStrictEqual(raw(one, 'settings.json'), { theme: 'winter' }); assert.deepStrictEqual(raw(one, 'chats.bin'), raw(dir, 'chats.bin'));
  run('2.12.0', 4); assert.strictEqual(list().length, 2, 'going back makes one too'); fs.writeFileSync(path.join(one, 'my notes.txt'), 'x'); run('2.14.0', 5); run('2.15.0', 6); const l = list(); assert.strictEqual(l.filter((f) => f !== path.basename(one)).length, 3); assert.deepStrictEqual(fs.readdirSync(one), ['my notes.txt'], 'a file of the person is not removed');
});
test('when the copy cannot be made the start goes on, and the next start tries again', () => {
  const dir = tmp(); put(dir, 'chats.bin', []); fs.writeFileSync(path.join(dir, 'copies'), 'in the way'); const c = createCopies({ dir, safe }); assert.strictEqual(c.before('2.12.0'), null); fs.renameSync(path.join(dir, 'copies'), path.join(dir, 'away')); assert.ok(c.before('2.12.0'));
});
test('what is deleted is deleted from the copies too, also when that works only later', async () => {
  const dir = tmp(); let a = open(HERE, dir); a.chats.put('chat0001', user('secret plan')); a.chats.put('chat0002', user('keep me')); a.chats.flush(); await a.memory.run('add', { text: 'I live in Oslo' }); await a.memory.run('add', { text: 'My cat is Pixel' });
  const c = createCopies({ dir, safe }).before('9.0.0'); a = open(HERE, dir); a.chats.remove('chat0001'); const id = (await a.memory.run('list')).items.find((m) => /Oslo/.test(m.text)).id; await a.memory.run('remove', { id });
  assert.deepStrictEqual(raw(c, 'chats.bin').map((x) => x.id), ['chat0002']); assert.deepStrictEqual(raw(c, 'memories.bin').items.map((x) => x.text), ['My cat is Pixel']);
  const f = path.join(c, 'chats.bin'); fs.mkdirSync(f + '.new'); a.chats.remove('chat0002'); assert.match(fs.readFileSync(f, 'utf8'), /keep me/); fs.rmdirSync(f + '.new'); a.chats.put('chat0003', user('later')); a.chats.flush(); assert.deepStrictEqual(raw(c, 'chats.bin'), []);
  const d = tmp(); put(d, 'chats.bin', [{ id: 'future01', items: [{ kind: 'video', text: 'only a newer version reads this' }] }]); const k = createCopies({ dir: d, safe }).before('9.0.0'), b = open(HERE, d); b.chats.put('chat0009', user('x')); b.chats.flush(); assert.strictEqual(raw(k, 'chats.bin').length, 1, 'what this version cannot read was not deleted by the person');
});
test('the oldest chat does not go without a word', () => {
  const a = open(HERE, tmp()).chats; for (let i = 0; i < 479; i++) a.put('chat' + String(i).padStart(4, '0'), user('x')); assert.strictEqual(a.near(), 0); a.put('chat0479', user('x')); assert.strictEqual(a.near(), 480); for (let i = 480; i < 505; i++) a.put('chat' + String(i).padStart(4, '0'), user('x')); assert.strictEqual(a.near(), 500);
});
