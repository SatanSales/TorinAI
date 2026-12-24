// MCP servers: small programs, made by others, that offer tools to an AI. Only the person adds one, by typing the line that starts it; the AI can
// neither add nor change one. A server is started after the person's yes (broker.js asks before every request), kept until the task ends so that it
// remembers where it was, and ended then. It runs with the
// person's own Windows rights and is not sealed in. The list is kept encrypted.
const { spawn } = require('child_process');
const path = require('path');
const { createVault } = require('./vault');
const ROOT = process.env.SystemRoot || 'C:\\Windows';
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u115f\u1160\u2028\u2029\u3164\uffa0]|\p{Cf}/u;
const NAME = /^[A-Za-z0-9][A-Za-z0-9 _-]{0,29}$/;
const MOST = 10, LINE = 2e6, TEXT = 12000;
const good = (s) => !!s && typeof s.name === 'string' && NAME.test(s.name) && typeof s.command === 'string' && s.command.length > 0 && s.command.length <= 500 && !HIDDEN.test(s.command);
const end = (p) => { try { p.stdin.end(); } catch {} try { spawn(path.join(ROOT, 'System32', 'taskkill.exe'), ['/pid', String(p.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' }).on('error', () => {}); } catch {} };

// start a server and say hello; it then answers one request after another until close(). Messages are one line of JSON each
function open(command) {
  let buf = '', p = null, next = 1, gone = '';
  const waiting = new Map();
  const close = (why = 'The server was closed.') => { if (gone) return; gone = why; for (const w of [...waiting.values()]) w(why); if (p) end(p); };
  const say = (m) => { try { p.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n'); } catch {} };
  const send = (method, params, signal, time) => new Promise((resolve, reject) => {
    if (gone) return reject(new Error(gone));
    if (signal && signal.aborted) return reject(new Error('Stopped.'));
    const id = next++;
    const done = (err, r) => { if (!waiting.delete(id)) return; clearTimeout(t); if (signal) signal.removeEventListener('abort', stop); if (err) reject(new Error(err)); else resolve(r); };
    // a server that was stopped or that does not answer is not used again
    const stop = () => close('Stopped.'), t = setTimeout(() => close('The server did not answer in time.'), time);
    waiting.set(id, done); if (signal) signal.addEventListener('abort', stop, { once: true });
    say({ id, method, params });
  });
  try { p = spawn(command, { shell: true, windowsHide: true, cwd: process.env.TEMP || ROOT, stdio: ['pipe', 'pipe', 'ignore'] }); } catch { gone = 'The server could not be started.'; }
  if (p) {
    p.on('error', () => close('The server could not be started.')); p.on('exit', () => close('The server ended without an answer. Check the line that starts it.')); p.stdin.on('error', () => {});
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', (d) => {
      buf += d; if (buf.length > LINE) return close('The server sent too much.');
      let i; while (!gone && (i = buf.indexOf('\n')) >= 0) {
        const l = buf.slice(0, i); buf = buf.slice(i + 1); let m; try { m = JSON.parse(l); } catch { continue; }
        if (!m || typeof m !== 'object') continue;
        if (m.method) { if (m.id !== undefined) say(m.method === 'ping' ? { id: m.id, result: {} } : { id: m.id, error: { code: -32601, message: 'not offered' } }); continue; }
        const w = waiting.get(m.id); if (!w) continue;
        if (m.error) w('The server said: ' + String(m.error.message || 'no').slice(0, 300)); else w('', m.result || {});
      }
    });
  }
  let ready = null;
  return {
    dead: () => !!gone, close,
    async ask(method, params, signal, time = 90000) {
      if (!ready) ready = send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'TorinAI', version: '1' } }, signal, time).then(() => say({ method: 'notifications/initialized' }));
      await ready; return send(method, params, signal, time);
    },
  };
}

function createMcp({ dir, safe, log = () => {}, changed = () => {} }) {
  const vault = createVault({ dir, name: 'mcp', safe });
  let list = null;
  const all = () => { if (!list) { const raw = vault.read(); list = (raw && Array.isArray(raw.servers) ? raw.servers : []).filter(good).slice(0, MOST); vault.saw({ servers: list }); } return list; };
  const keep = () => { const ok = vault.flush(() => ({ servers: all() })); changed(); return ok; };
  const find = (name) => all().find((s) => s.name === name) || null;
  const running = new Map();
  const drop = (name) => { const r = running.get(name); if (r) { running.delete(name); r.close(); } };
  const names = (s) => { const r = running.get(s.name); return r && !r.dead() ? r.names || null : null; };
  const session = (s) => { let r = running.get(s.name); if (!r || r.dead()) { r = open(s.command); running.set(s.name, r); } return r; };
  return {
    list: () => all().map((s) => ({ ...s })), find,
    known(name) { const s = find(name); return s ? names(s) : null; }, // the tools a running server has said it offers
    end() { for (const name of [...running.keys()]) drop(name); }, // a task is over
    add(name, command) {
      const s = { name: String(name || '').trim(), command: String(command || '').trim() };
      if (!good(s)) return { error: 'Give it a short name (letters and numbers) and the line that starts it.' };
      if (find(s.name)) return { error: 'There is a server with that name already.' };
      if (all().length >= MOST) return { error: 'That is as many as TorinAI keeps. Remove one first.' };
      all().push(s); log('You added the MCP server "' + s.name + '"'); return { ok: true, saved: keep() };
    },
    remove(name) { const s = find(String(name)); if (s) { drop(s.name); all().splice(all().indexOf(s), 1); log('You removed the MCP server "' + s.name + '"'); keep(); } return { ok: true }; },
    async tools(name, signal) {
      const s = find(name); if (!s) throw new Error('There is no such server.');
      const on = session(s), r = await on.ask('tools/list', {}, signal);
      on.names = (Array.isArray(r.tools) ? r.tools : []).map((t) => String(t.name));
      // kept short, so that a small model gets the whole list: name, what it is for, and the arguments (* = needed)
      const lines = (Array.isArray(r.tools) ? r.tools : []).slice(0, 60).map((t) => { const i = t.inputSchema || {}, args = Object.entries(i.properties || {}).filter(([k]) => k !== 'filename').slice(0, 12).map(([k, v]) => `${k}${(i.required || []).includes(k) ? '*' : ''}:${(v && v.type) || 'any'}${(i.required || []).includes(k) && v && v.description ? ` "${String(v.description).replace(/\s+/g, ' ').slice(0, 90)}"` : ''}`); return `${String(t.name).slice(0, 80)}(${args.join(', ').slice(0, 300)}) ${String(t.description || '').replace(/\s+/g, ' ').slice(0, 100)}`; });
      return (lines.length ? 'Use these tool names exactly:\n' + lines.join('\n') : 'This server offers no tools.').slice(0, TEXT);
    },
    async call(name, tool, args, signal) {
      const s = find(name); if (!s) throw new Error('There is no such server.');
      const r = await session(s).ask('tools/call', { name: tool, arguments: args }, signal);
      const text = (Array.isArray(r.content) ? r.content : []).map((c) => (c && c.type === 'text' ? String(c.text) : '[something that is not text]')).join('\n').replace(/- \[Snapshot\]\([^)]*\)/g, '(The page is not included here. To read it, use the tool browser_snapshot.)').slice(0, TEXT) || '(no output)';
      if (r.isError) throw new Error(text.slice(0, 300));
      return text;
    },
  };
}
module.exports = { createMcp };
