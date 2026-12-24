// Commands and MCP servers: nothing runs without the person's yes to the exact words, and what runs gives its answer back.
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const command = require('../src/command');
const { createMcp } = require('../src/mcp');
const { createTools } = require('../src/tools');
const { createBroker } = require('../src/broker');

const safe = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from('x' + s), decryptString: (b) => b.toString().slice(1) };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'torin-cmd-'));
const signal = () => new AbortController().signal;
// a tiny server that speaks the protocol and writes down that it was started
function server(dir) {
  const f = path.join(dir, 'server.js'), mark = path.join(dir, 'started').replace(/\\/g, '/');
  fs.writeFileSync(f, `require('fs').appendFileSync('${mark}', 'x'); let b = ''; process.stdin.on('data', (d) => { b += d; let i; while ((i = b.indexOf('\\n')) >= 0) { const m = JSON.parse(b.slice(0, i)); b = b.slice(i + 1); if (m.id === undefined) continue; const result = m.method === 'initialize' ? {} : m.method === 'tools/list' ? { tools: [{ name: 'echo', description: 'says it back', inputSchema: { properties: { text: { type: 'string' } } } }] } : { content: [{ type: 'text', text: 'echo: ' + m.params.arguments.text }] }; process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }) + '\\n'); } });`);
  return { line: `"${process.execPath}" "${f}"`, starts: () => (fs.existsSync(mark) ? fs.readFileSync(mark, 'utf8').length : 0) };
}
function door(mcp, say) {
  const asked = [], log = [];
  const broker = createBroker({ perms: { can: () => true, always: () => false }, audit: { add: (k, t) => { log.push(k + ' ' + t); return true; } }, tools: createTools({ command, mcp }), arm: 0, opened: (q) => { asked.push(q); setImmediate(() => broker.answer(q.id, say(q))); } });
  const task = { id: 't', tools: ['command', 'mcp'], read: [], given: {}, secret: [], count: {} };
  return { asked, log, task, use: (name, args) => broker.use(task, name, args, signal()) };
}

test('a command runs only after a yes to its exact words; a no runs nothing', async () => {
  const dir = tmp(), f = path.join(dir, 'made.txt'), c = `Set-Content -LiteralPath '${f}' -Value hello; 'done it'`;
  const no = door(null, () => false); assert.strictEqual((await no.use('command', { command: c })).state, 'declined'); assert.ok(!fs.existsSync(f)); assert.strictEqual(no.asked[0].what, c);
  const yes = door(null, () => true), r = await yes.use('command', { command: c });
  assert.strictEqual(r.state, 'done'); assert.ok(r.text.includes('done it') && r.text.includes('not from the person'), r.text); assert.ok(fs.existsSync(f)); assert.ok(yes.task.secret.includes('command'), 'what it printed counts as private');
});

test('a command that hides characters is refused before anyone is asked; a long one is stopped', async () => {
  const d = door(null, () => true);
  for (const bad of ['echo a\u202eb', 'echo \u200b', 'echo \u0007', 'echo \u061c', 'echo \u180e', 'echo \u{e0041}', 'echo \u3164']) assert.strictEqual((await d.use('command', { command: bad })).state, 'refused');
  assert.strictEqual(d.asked.length, 0);
  assert.ok((await command.run('Start-Sleep -Seconds 20', signal(), { time: 1500 })).includes('stopped after'));
});

test('MCP: the names need no question, a server starts only after a yes, and its tools work', async () => {
  const dir = tmp(), s = server(dir), mcp = createMcp({ dir, safe });
  assert.ok(mcp.add('echo', s.line).ok); assert.ok(mcp.add('echo', s.line).error); assert.ok(mcp.add('bad/name', 'x').error); assert.strictEqual(createMcp({ dir, safe }).list().length, 1, 'kept');
  const no = door(mcp, () => false);
  assert.ok((await no.use('mcp', {})).text.includes('echo')); assert.strictEqual(no.asked.length, 0);
  assert.strictEqual((await no.use('mcp', { server: 'echo' })).state, 'declined'); assert.strictEqual(s.starts(), 0);
  const yes = door(mcp, () => true);
  assert.ok((await yes.use('mcp', { server: 'echo' })).text.includes('says it back'));
  const r = await yes.use('mcp', { server: 'echo', tool: 'echo', arguments: '{"text":"hi there"}' });
  assert.ok(r.text.includes('echo: hi there'), r.text); assert.ok(yes.asked[1].what.includes(s.line) && yes.asked[1].what.includes('hi there')); assert.strictEqual(s.starts(), 1, 'kept running between the requests of a task');
  assert.strictEqual((await yes.use('mcp', { server: 'echo', tool: 'made_up' })).state, 'refused'); assert.strictEqual(yes.asked.length, 2);
  mcp.end(); assert.ok((await yes.use('mcp', { server: 'echo', tool: 'echo' })).text.includes('First look')); assert.strictEqual(yes.asked.length, 2); assert.ok((await yes.use('mcp', { server: 'echo' })).text.includes('says it back')); assert.strictEqual(s.starts(), 2, 'ended with the task, started anew'); mcp.end();
  assert.strictEqual((await yes.use('mcp', { server: 'other' })).state, 'refused');
});
