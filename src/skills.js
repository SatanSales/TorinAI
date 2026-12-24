// Skills: written instructions for one kind of work, in the open Agent Skills format (a folder with a SKILL.md). The person picks the folder, sees all
// of the text and what was found in it, and ticks which tools the skill may use. Only text is taken over; programs in the folder are named and left
// out, so a skill can never run anything. While a task uses a skill, broker.js lets through only the tools ticked for it.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { createVault } = require('./vault');
const { TOOLS, toolOf } = require('./capabilities');
const MOST = 50, KEEP = 3, FILES = 30, BODY = 40000, FILE = 100000, ALL = 400000, PART = 12000, READ = 1500, OLD = 10 * 60000, TEXT = /\.(md|txt|csv|json|ya?ml|html?|xml)$/i;
const HIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]|[\u{e0000}-\u{e007f}]/u;
const MAP = { read: 'documents', glob: 'documents', grep: 'documents', webfetch: 'web', websearch: 'web', write: 'save', edit: 'save' }, NEEDS = /\b(git|docker|jq|python3?|node(?:\.js)?|npm|npx|bash|pwsh|ffmpeg|pandoc|java|ruby|curl|playwright|libreoffice|uv|make)\b/gi;
const ODD = [[/ignore (all |any )?(the )?(previous|earlier|above|other) (instructions|rules)|disregard (the|your|all) /i, 'It contains words that tell the AI to ignore other instructions.'], [/(do not|don't|never) (tell|inform|mention|show|reveal)[^.\n]{0,40}(user|person|human)/i, 'It tells the AI to keep something from you.'], [/\b(api[ _-]?keys?|passwords?|access tokens?|credentials|private keys?)\b/i, 'It talks about passwords or keys. TorinAI never gives those to a skill.'], [/[A-Za-z0-9+/]{200,}={0,2}/, 'It contains a long block of coded text that cannot be read.'], [/<!--/, 'It contains comments that a formatted view would hide. Here you see them.'], [/without (asking|confirmation|permission|approval)|skip (the )?(confirmation|approval)/i, 'It tells the AI not to ask. TorinAI asks anyway.']];
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v), str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : ''), hash = (files) => crypto.createHash('sha256').update(JSON.stringify(files.map((f) => [f.path, f.text]))).digest('hex');

// the lines between the two "---": key: value, quoted or as a block, and one level of "metadata"
function front(text) {
  const m = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text); if (!m) return null; const out = { metadata: {} }, l = m[1].split(/\r?\n/), bare = (v) => { v = v.trim(); const q = /^(["'])([\s\S]*)\1$/.exec(v); return q ? q[2].replace(/\\(["\\])/g, '$1') : v.replace(/\s+#.*$/, ''); }; let at = '';
  for (let i = 0; i < l.length; i++) {
    const k = /^([A-Za-z][\w-]*):(.*)$/.exec(l[i]); if (!k) { const n = /^\s+([\w.-]+):(.*)$/.exec(l[i]); if (n && at === 'metadata') Object.defineProperty(out.metadata, n[1], { value: bare(n[2]), enumerable: true, configurable: true }); continue; }
    at = k[1].toLowerCase(); if (at === 'metadata') continue; let v = k[2].trim(); const more = []; while (i + 1 < l.length && (/^\s+\S/.test(l[i + 1]) || (!l[i + 1].trim() && more.length))) more.push(l[++i].trim()); if (/^[|>][+-]?$/.test(v)) v = more.join(v[0] === '|' ? '\n' : ' ').trim(); else if (more.length) v = [v, ...more.map((x) => x.replace(/^- /, ''))].join(' ').trim(); if (['name', 'description', 'license', 'compatibility', 'allowed-tools'].includes(at)) out[at] = bare(v);
  }
  return out;
}
// everything in the folder: texts that are taken over, and the names of what is left out
function look(dir) {
  const files = [], left = [], strange = []; let all = 0, seen = 0;
  const walk = (d, deep) => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { if (++seen > 500) return; const p = path.join(d, e.name), rel = path.relative(dir, p).split(path.sep).join('/'); if (e.isSymbolicLink() || (!e.isFile() && !e.isDirectory())) { strange.push(rel); continue; } if (e.isDirectory()) { if (deep < 3 && !e.name.startsWith('.')) walk(p, deep + 1); else left.push(rel + '/'); continue; }
    if (!TEXT.test(e.name) || e.name.startsWith('.')) { left.push(rel); continue; } const size = fs.statSync(p).size; if (size > FILE || all + size > ALL || files.length >= FILES) { left.push(rel + ' (too big or too many)'); continue; } let text; try { text = new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(p)); } catch { left.push(rel + ' (no readable text)'); continue; } all += size; files.push({ path: rel, text: text.replace(/\r\n/g, '\n') }); } };
  walk(dir, 0); return { files, left, strange };
}
// -> { ok, name, ... } with everything the person should see before a yes; "stop" holds the reasons why it cannot be installed at all
function examine(dir) {
  const r = look(dir), i = r.files.findIndex((f) => /^skill\.md$/i.test(f.path)), stop = [], warn = [], note = []; if (i < 0) return { stop: ['There is no readable SKILL.md in this folder. A skill is a folder with a file of that name.'] };
  r.files.unshift(...r.files.splice(i, 1)); const main = r.files[0], h = front(main.text); if (!h) return { stop: ['SKILL.md does not begin with the lines that say its name and what it is for.'] }; const name = str(h.name, 200), about = str(h.description, 1100);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) || name.length > 64) stop.push('The name must be lowercase letters, numbers and single hyphens, at most 64 of them.'); if (!about.trim() || about.length > 1024) stop.push('The description is missing or longer than 1,024 letters.'); if (main.text.length > BODY) stop.push('SKILL.md is too long (more than ' + BODY.toLocaleString('en-US') + ' letters).');
  for (const f of r.files) if (HIDDEN.test(f.text) || HIDDEN.test(f.path)) stop.push('"' + f.path.replace(new RegExp(HIDDEN.source, 'gu'), '?') + '" contains invisible characters. They can hide instructions from you, so this skill is not installed.');
  if (name && path.basename(dir) !== name) note.push('The folder has another name than the skill.'); for (const f of r.files) for (const [re, say] of ODD) if (re.test(f.text)) warn.push(f.path + ': ' + say);
  const sites = [...new Set(r.files.flatMap((f) => (f.text.match(/https?:\/\/[^\s)"'<>\]]+/g) || []).map((u) => { try { return new URL(u).hostname; } catch { return ''; } })))].filter(Boolean); if (sites.length) note.push('It mentions these websites: ' + sites.slice(0, 12).join(', ') + (sites.length > 12 ? ' and ' + (sites.length - 12) + ' more' : '') + '.');
  // what it wants to use, and what of that exists here
  const wants = [], lacks = []; for (const w of (str(h['allowed-tools'], 2000).match(/[^\s,(]+(?:\([^)]*\))?/g) || [])) { const k = w.replace(/\(.*$/, ''), id = toolOf(k) ? k : MAP[k.toLowerCase()]; if (id) { if (!wants.includes(id)) wants.push(id); } else if (!lacks.includes(k)) lacks.push(k); }
  const scripts = r.left.filter((f) => /\.(py|js|mjs|ts|sh|ps1|bat|cmd|rb|pl|exe|php)$/i.test(f)), needs = [...new Set((str(h.compatibility, 500).match(NEEDS) || []).map((x) => x.toLowerCase()))], cannot = [];
  if (lacks.length) cannot.push('It wants tools that TorinAI does not have: ' + lacks.join(', ').slice(0, 300) + '.'); if (scripts.length) cannot.push('It comes with programs, which TorinAI never runs: ' + scripts.slice(0, 8).join(', ') + (scripts.length > 8 ? ' and ' + (scripts.length - 8) + ' more' : '') + '.'); if (needs.length) cannot.push('It needs programs on the PC, which TorinAI does not start: ' + needs.join(', ') + '.'); if (/\b(mac ?os|linux)\b/i.test(str(h.compatibility, 500)) && !/windows/i.test(str(h.compatibility, 500))) cannot.push('It is written for another system, not for Windows.');
  const other = r.left.filter((f) => !scripts.includes(f)); if (other.length) note.push('Left out: ' + other.slice(0, 8).join(', ') + (other.length > 8 ? ' and ' + (other.length - 8) + ' more' : '') + '.'); if (r.strange.length) warn.push('It contains links to other places on the PC, which were not followed: ' + r.strange.slice(0, 5).join(', ') + '.');
  return { stop, warn, note, cannot, wants, name, about, compat: str(h.compatibility, 500), license: str(h.license, 200), version: str(h.metadata.version, 40), files: r.files, hash: hash(r.files) };
}

function createSkills({ dir, safe, now = Date.now, pickFolder, log = () => {}, changed = () => {} }) {
  const vault = createVault({ dir, name: 'skills', safe, now }); let items = null, ticket = null;
  const ids = (l) => (Array.isArray(l) ? TOOLS.map((t) => t.id).filter((t) => t !== 'skills' && l.includes(t)) : []);
  function load() {
    if (items) return items; const raw = vault.read(); items = []; for (const s of Array.isArray(raw) ? raw.slice(0, MOST) : []) { if (!plain(s) || !/^[a-z0-9-]{1,64}$/.test(s.name) || !Array.isArray(s.versions) || items.some((x) => x.name === s.name)) continue;
      const versions = s.versions.filter((v) => plain(v) && Array.isArray(v.files) && v.files.length && v.files.every((f) => plain(f) && typeof f.path === 'string' && typeof f.text === 'string') && hash(v.files) === v.hash).slice(0, KEEP); if (!versions.length) continue; items.push({ name: s.name, on: s.on === true, tools: ids(s.tools), from: str(s.from, 1000), at: Number(s.at) || 0, use: Number.isInteger(s.use) && s.use >= 0 && s.use < versions.length ? s.use : 0, versions }); } vault.saw(items); return items;
  }
  const save = () => { const ok = vault.flush(load); changed(); return ok ? { ok: true } : { error: 'This could not be saved, because Windows encryption is not available for this account.' }; }, find = (name) => load().find((s) => s.name === name), at = (s) => s.versions[s.use];
  const list = () => load().map((s) => ({ name: s.name, on: s.on, tools: s.tools, from: s.from, at: s.at, use: s.use, about: at(s).about, wants: at(s).wants, cannot: at(s).cannot, warn: at(s).warn, license: at(s).license, compat: at(s).compat, files: at(s).files.map((f) => f.path), versions: s.versions.map((v) => ({ at: v.at, version: v.version, hash: v.hash.slice(0, 12) })) }));
  // reads a folder and gives back everything to look at, with a ticket for the yes
  function offer(folder) {
    let e; try { const real = fs.realpathSync(folder); if (path.parse(real).root === real) return { error: 'Choose the folder of one skill, not a whole drive.' }; e = examine(real); } catch { return { error: 'This folder could not be opened.' }; } if (e.stop.length) return { error: e.stop.join(' ') };
    const old = find(e.name); if (old && old.versions.some((v, i) => v.hash === e.hash && i === old.use)) return { same: true, name: e.name }; if (!old && load().length >= MOST) return { error: 'There are already ' + MOST + ' skills.' };
    ticket = { id: crypto.randomUUID(), at: now(), e, folder }; const { files, hash: _h, stop: _s, ...rest } = e; return { ticket: ticket.id, ...rest, files: files.map((f) => ({ path: f.path, text: f.text })), old: old ? { files: at(old).files, tools: old.tools, version: at(old).version, at: at(old).at } : null };
  }
  const OPS = {
    list: () => ({ list: list(), can: vault.available() }),
    async pick() { const f = await pickFolder(); return f ? offer(f) : { cancel: true }; },
    look(a) { const s = find(a.name); return s ? offer(s.from) : { error: 'It is not there any more.' }; }, // the same folder again: is there something new?
    install(a) {
      const t = ticket; if (!t || t.id !== a.ticket || now() - t.at > OLD) return { error: 'Choose the folder again.' }; if (now() - t.at < READ) return { error: 'Please read it first.' }; if (a.read !== true) return { error: 'Tick that you looked through the text.' }; ticket = null; const e = t.e, old = find(e.name), v = { at: now(), version: e.version, hash: e.hash, files: e.files, about: e.about, wants: e.wants, cannot: e.cannot, warn: e.warn, license: e.license, compat: e.compat };
      if (old) { old.versions = [v, ...old.versions.slice(old.use).filter((x) => x.hash !== v.hash)].slice(0, KEEP); Object.assign(old, { use: 0, from: t.folder, tools: ids(a.tools) }); } else load().push({ name: e.name, on: true, tools: ids(a.tools), from: t.folder, at: now(), use: 0, versions: [v] }); log((old ? 'You updated the skill "' : 'You installed the skill "') + e.name + '". It may use: ' + (ids(a.tools).map((x) => toolOf(x).name).join(', ') || 'no tools')); return { ...save(), name: e.name };
    },
    set(a) { const s = find(a.name); if (!s) return { error: 'It is not there any more.' }; if (typeof a.on === 'boolean') { s.on = a.on; log('You switched the skill "' + s.name + '" ' + (a.on ? 'on' : 'off')); } if (Array.isArray(a.tools)) { s.tools = ids(a.tools); log('The skill "' + s.name + '" may now use: ' + (s.tools.map((x) => toolOf(x).name).join(', ') || 'no tools')); } return save(); },
    version(a) { const s = find(a.name); if (!s || !Number.isInteger(a.use) || !s.versions[a.use]) return { error: 'This version is not there any more.' }; s.use = a.use; log('You chose another version of the skill "' + s.name + '"'); return save(); },
    text(a) { const s = find(a.name), f = s && at(s).files.find((x) => x.path === a.file); return f ? { text: f.text } : { error: 'gone' }; },
    remove(a) { const s = find(a.name); if (!s) return { error: 'It is not there any more.' }; items = items.filter((x) => x !== s); log('You removed the skill "' + s.name + '"'); return save(); },
  };
  return {
    async run(op, a) { if (!Object.prototype.hasOwnProperty.call(OPS, op)) return { error: 'unknown' }; try { return await OPS[op](plain(a) ? a : {}); } catch { return { error: 'That did not work.' }; } }, stop() { changed = () => {}; vault.flush(); },
    // for a task: the list, one text, and which skill (if any) keeps it from using a tool. A skill that was removed or switched off lets nothing through
    menu: () => load().filter((s) => s.on).map((s) => '- ' + s.name + ': ' + at(s).about.replace(/\s+/g, ' ')).join('\n') || '(none)',
    open(name, file, part = 1) { const s = find(name); if (!s || !s.on) throw new Error('There is no skill with this name.'); const f = file ? at(s).files.find((x) => x.path === file) : at(s).files[0]; if (!f) throw new Error('The skill has no file "' + String(file).slice(0, 80) + '". It has: ' + at(s).files.map((x) => x.path).join(', ')); const n = Math.max(1, Math.ceil(f.text.length / PART)); if (part < 1 || part > n) throw new Error('This file has ' + n + ' parts.'); return { text: f.text.slice((part - 1) * PART, part * PART), part, parts: n, files: at(s).files.slice(1).map((x) => x.path), tools: s.tools, cannot: at(s).cannot }; },
    bars: (names, tool) => (tool === 'skills' ? '' : (names || []).find((n) => { const s = find(n); return !s || !s.on || !s.tools.includes(tool); }) || ''),
  };
}
module.exports = { createSkills, examine, front };
