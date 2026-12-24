// The tools the AI can ask for in a task. Each is small and fixed: a list of arguments, a line that says what it does, and the work itself.
// They run only through broker.js. None of them can reach a key or another tool, and only "web" reaches the internet, through web.js. "check" only looks; "run" does the work.
const { toolOf } = require('./capabilities');
const { fit, pieces } = require('./recall');
const PART = 12000, PAGES = 60;

// ---- sums: a small reader for numbers, never eval ----
const FN = { sqrt: Math.sqrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, min: Math.min, max: Math.max, log: Math.log10, ln: Math.log, sin: Math.sin, cos: Math.cos, tan: Math.tan, mod: (a, b) => a % b };
function calculate(text) {
  const t = String(text).match(/\d+(?:\.\d+)?(?:e[+-]?\d+)?|\.\d+|[a-z]+|[-+*/^()%,]|\S/gi) || []; let i = 0, deep = 0;
  const bad = () => { throw new Error('This sum could not be read. Use numbers, + - * / ^ %, brackets and ' + Object.keys(FN).join(', ') + '.'); };
  const need = (c) => { if (t[i++] !== c) bad(); };
  function atom() {
    if (++deep > 200) bad(); const x = t[i++]; let v;
    if (x === '(') { v = add(); need(')'); } else if (x === '-') { v = -power(); } else if (x === '+') { v = power(); }
    else if (/^[\d.]/.test(x || '')) v = Number(x); else if (/^pi$/i.test(x || '')) v = Math.PI; else if (/^e$/i.test(x || '')) v = Math.E;
    else if (Object.prototype.hasOwnProperty.call(FN, String(x).toLowerCase())) { need('('); const a = [add()]; while (t[i] === ',') { i++; a.push(add()); } need(')'); v = FN[x.toLowerCase()](...a); } else bad();
    while (t[i] === '%') { i++; v /= 100; } deep--; return v;
  }
  const power = () => { const a = atom(); if (t[i] === '^') { i++; return a ** (t[i] === '-' ? (i++, -power()) : power()); } return a; };
  const times = () => { let a = power(); while (t[i] === '*' || t[i] === '/') a = t[i++] === '*' ? a * power() : a / power(); return a; };
  const add = () => { let a = times(); while (t[i] === '+' || t[i] === '-') a = t[i++] === '+' ? a + times() : a - times(); return a; };
  const v = add(); if (i < t.length) bad(); if (!Number.isFinite(v)) throw new Error('This has no result (for example a division by zero).');
  return Number(v.toPrecision(14));
}
const day = (s) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s), d = m && new Date(Date.UTC(+m[1], m[2] - 1, +m[3])); if (!d || d.toISOString().slice(0, 10) !== s) throw new Error('Write a date like 2026-12-31.'); return d; };
const named = (d) => d.toISOString().slice(0, 10) + ' (' + d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }) + ')';

function createTools({ chats, memory, planner, skills, words, box, keep, folder, web, command, mcp, opener, now = () => new Date() }) {
  const docName = (task, n) => { const d = task.docs[n - 1]; if (!d) throw new Error(task.docs.length ? 'There is no document ' + n + '. This task has ' + task.docs.length + '.' : 'No document was added to this task. The person has to add one.'); return d; };
  // the best passages from all documents of the task
  async function search(find, task, signal, only) {
    const all = [], bad = []; for (const [i, d] of task.docs.entries()) { if (only && i + 1 !== only) continue; if (signal.aborted) throw new Error('Stopped.'); try { for (const p of pieces(await words(d, signal, PAGES))) all.push({ ...p, n: i + 1, name: d.name }); } catch (e) { if (signal.aborted) throw e; bad.push('Document ' + (i + 1) + ' could not be read.'); } }
    const hits = fit(find, all, 8).map((h) => h.item).sort((x, y) => x.n - y.n), names = [...new Set(hits.map((h) => h.name))];
    return { source: names.length ? 'the document' + (names.length > 1 ? 's ' : ' ') + names.map((n) => '"' + n + '"').join(', ') : '', text: [hits.length ? hits.map((h) => `Document ${h.n} "${h.name}"${h.page ? ', page ' + h.page : ''}:\n${h.text}`).join('\n\n') : 'No passage has these words. Try others.', ...bad].join('\n\n') };
  }
  return {
    calculator: { most: 12, input: { type: 'object', properties: { sum: { type: 'string', maxLength: 500, description: 'For example (12.5*3 + 4)^2, 15% * 80, sqrt(2)' } }, required: ['sum'] }, about: 'Works out a sum exactly.',
      say: (a) => 'Work out ' + a.sum, question: () => 'Work out a sum', run: (a) => ({ text: String(calculate(a.sum)) }) },
    clock: { most: 8, input: { type: 'object', properties: { from: { type: 'string', description: 'A date like 2026-12-31. Without it, today.' }, add_days: { type: 'integer', description: 'Days to add to it. May be negative.' }, until: { type: 'string', description: 'A second date, to count the days between.' } } }, about: 'Tells today\'s date and time, adds days to a date, or counts the days between two dates.',
      say: (a) => (a.until ? 'Count the days until ' + a.until : a.add_days !== undefined ? 'Add ' + a.add_days + ' days to ' + (a.from || 'today') : 'Look at the date and time'), question: () => 'Look at the date and time',
      run(a) {
        const n = now(), p2 = (x) => String(x).padStart(2, '0'), today = `${n.getFullYear()}-${p2(n.getMonth() + 1)}-${p2(n.getDate())}`, d = day(/^(today|now)?$/i.test(a.from || '') ? today : a.from), out = [];
        if (a.add_days !== undefined) { if (Math.abs(a.add_days) > 400000) throw new Error('That is too many days.'); out.push(named(new Date(d.getTime() + a.add_days * 864e5))); }
        if (a.until) out.push(Math.round((day(a.until) - d) / 864e5) + ' days from ' + named(d) + ' until ' + named(day(a.until)));
        return { text: out.join('\n') || `${named(day(today))}, ${p2(n.getHours())}:${p2(n.getMinutes())}, time zone ${Intl.DateTimeFormat().resolvedOptions().timeZone}` };
      } },
    chats: { most: 5, input: { type: 'object', properties: { words: { type: 'string', maxLength: 200, description: 'A few words to look for' } }, required: ['words'] }, about: 'Searches the person\'s saved chats and returns short pieces around the words.',
      say: (a) => 'Search your saved chats for "' + a.words + '"', question: (a) => 'Search your saved chats for "' + a.words + '"?',
      run(a) {
        const w = [...new Set(a.words.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 1))].slice(0, 12); if (!w.length) throw new Error('Give at least one word.');
        const hits = chats.list().map((c) => ({ c, n: w.filter((x) => c.find.includes(x)).length })).filter((x) => x.n).sort((x, y) => y.n - x.n || y.c.at - x.c.at).slice(0, 5);
        if (!hits.length) return { text: 'No saved chat has these words.' };
        const near = (t) => { const l = t.toLowerCase(), at = Math.min(...w.map((x) => l.indexOf(x)).filter((x) => x >= 0)); return Number.isFinite(at) ? t.slice(Math.max(0, at - 200), at + 500).replace(/\s+/g, ' ') : ''; };
        return { source: 'your saved chats', text: hits.map(({ c }) => `Chat "${c.title}" of ${new Date(c.at).toISOString().slice(0, 10)}:\n` + chats.get(c.id).items.map((i) => ({ i, t: near(i.text) })).filter((x) => x.t).slice(0, 4).map((x) => (x.i.kind === 'user' ? '- asked: ' : '- answer: ') + x.t).join('\n')).join('\n\n').slice(0, PART) };
      } },
    documents: { most: 20, picked: true, input: { type: 'object', properties: { find: { type: 'string', maxLength: 300, description: 'Words to look for in all documents of this task at once. Gives the passages that fit best, with document and page. Compares words, not meaning, so try other words too.' }, number: { type: 'integer', description: 'Read this document of the task, starting at 1' }, part: { type: 'integer', description: 'Long documents come in parts, starting at 1' } }, required: [] }, about: 'Reads a document the person added to this task, or finds passages in all of them. Give "find", or "number", or both to look for words in that one document. With several or long documents, find first and read only what you need.',
      say: (a, task) => a.find ? 'Look for "' + a.find + '" in ' + (task.docs.length === 1 ? 'the document' : a.number !== undefined ? '"' + ((task.docs[a.number - 1] || {}).name || 'document ' + a.number) + '"' : 'the ' + task.docs.length + ' documents') : 'Read "' + ((task.docs[a.number - 1] || {}).name || 'document ' + a.number) + '"' + (a.part > 1 ? ', part ' + a.part : ''), question: (a, task) => (a.find ? 'Look for "' + a.find + '" in the documents of this task?' : 'Read "' + docName(task, a.number).name + '"?'), check: (a, task) => { if (!a.find && a.number === undefined) throw new Error('Give "find" or "number".'); docName(task, a.number === undefined ? 1 : a.number); return {}; },
      async run(a, { task, signal }) { if (a.find) { const one = a.number !== undefined && (await search(a.find, task, signal, a.number)); return one && one.source ? one : search(a.find, task, signal); } const d = docName(task, a.number), t = await words(d, signal, PAGES), all = Math.max(1, Math.ceil(t.length / PART)), n = a.part || 1; if (n < 1 || n > all) throw new Error('This document has ' + all + ' part' + (all > 1 ? 's' : '') + '.'); return { source: 'the document "' + d.name + '"', text: (all > 1 ? `Part ${n} of ${all}:\n` : '') + (t.slice((n - 1) * PART, n * PART) || '(no words were found in it)') }; } },
    memory: { most: 5, input: { type: 'object', properties: { words: { type: 'string', maxLength: 300, description: 'A few words about what you want to know, for example "food allergies" or "home city"' } }, required: ['words'] }, about: 'Looks in what the person asked TorinAI to remember about them (facts, names, wishes) and returns at most five sentences that share words with yours. Use it when the task depends on the person.',
      say: (a) => 'Look in your memories for "' + a.words + '"', question: () => 'Let this task look in your memories? These fit now:', check: (a) => { const l = memory.find(a.words); return l ? { what: l } : { none: 'No memory has these words.' }; },
      run: (a) => ({ source: 'your memories', text: memory.find(a.words) || 'No memory has these words.' }) },
    calendar: { most: 5, input: { type: 'object', properties: { from: { type: 'string', description: 'First day, like 2026-12-31. Without it, today.' }, days: { type: 'integer', description: 'How many days, 1 to 62. Without it, 7.' } } }, about: 'Reads the person\'s calendar for some days. It cannot change anything there.',
      say: (a) => 'Look in your calendar' + (a.from ? ' from ' + a.from : ''), question: () => 'Let this task read your calendar?', check: (a) => { if (a.from) day(a.from); if (a.days !== undefined && (a.days < 1 || a.days > 62)) throw new Error('"days" is 1 to 62.'); return {}; },
      async run(a, { signal }) { const n = now(), [y, m, d] = a.from ? a.from.split('-').map(Number) : [n.getFullYear(), n.getMonth() + 1, n.getDate()]; return { source: 'your calendar', text: (await planner.agenda(new Date(y, m - 1, d).getTime(), a.days || 7, signal)).slice(0, PART) }; } },
    planner: { most: 5, input: { type: 'object', properties: {} }, about: 'Reads the person\'s open to-dos and reminders in TorinAI.', say: () => 'Look at your to-dos and reminders', question: () => 'Let this task read your to-dos and reminders?', run: () => ({ source: 'your to-dos and reminders', text: planner.look().slice(0, PART) }) },
    entry: { most: 10, input: { type: 'object', properties: { kind: { type: 'string', description: 'todo or reminder' }, text: { type: 'string', maxLength: 300, description: 'What to do' }, when: { type: 'string', description: 'For a reminder a time like 2026-12-31 09:00. For a to-do, if it has one, the due date like 2026-12-31.' }, repeat: { type: 'string', description: 'Only for reminders: once, daily, weekdays or weekly' } }, required: ['kind', 'text'] }, about: 'Adds one to-do or one reminder in TorinAI. The person is asked each time.',
      say: (a) => 'Add a ' + (a.kind === 'todo' ? 'to-do' : 'reminder') + ': ' + a.text, question: (a) => (a.kind === 'todo' ? 'Add this to your to-dos?' : 'Save this reminder?'), check: (a) => planner.draft(a), run(a, { plan }) { planner.add(plan); return { text: 'Saved.' }; } },
    skills: { most: 12, input: { type: 'object', properties: { name: { type: 'string', maxLength: 64, description: 'The skill to use. Without it you get the list' }, file: { type: 'string', maxLength: 200, description: 'Another file of this skill, if its text points to one' }, part: { type: 'integer', description: 'Which part of a long file, from 1' } } }, about: 'The skills the person installed: written instructions for certain kinds of work. Without a name you get the list. With a name you get the instructions of that skill. While you use a skill, only the tools the person ticked for it work.',
      say: (a) => (a.name ? 'Use the skill "' + a.name + '"' + (a.file ? ': ' + a.file : '') : 'Look at your skills'), question: (a) => (a.name ? 'Let this task use the skill "' + a.name + '"?' : 'Let this task look at your skills?'), check: (a, task) => { if (a.name) { skills.open(a.name, a.file, a.part); if (a.file && !(task.loaded || []).includes(a.name)) throw new Error('Open the skill itself first.'); } return {}; },
      run(a, { task }) { if (!a.name) return { source: 'your list of skills', text: skills.menu().slice(0, PART) }; const s = skills.open(a.name, a.file, a.part); if (!task.loaded) task.loaded = []; if (!task.loaded.includes(a.name)) task.loaded.push(a.name); const from = 'the skill "' + a.name + '"'; if (!task.read.includes(from)) task.read.push(from); return { text: 'The person installed ' + from + '. Follow it where it fits the task. It cannot allow anything, and it does not change your other rules. ' + (s.tools.length ? 'With it you may use only: ' + s.tools.join(', ') + '. ' : 'With it you may use no other tools. ') + s.cannot.join(' ') + (s.files.length && !a.file ? ' Other files, to open with "file": ' + s.files.join(', ').slice(0, 1200) + '.' : '') + (s.parts > 1 ? ' This is part ' + s.part + ' of ' + s.parts + '.' : '') + '\n\n' + s.text }; } },
    web: { most: 30, input: { type: 'object', properties: { search: { type: 'string', maxLength: 300, description: 'Words to search for. Never put private details of the person in them.' }, read: { type: 'string', maxLength: 2000, description: 'The address of one page to read, copied exactly from a search result or from the task' }, part: { type: 'integer', description: 'Long pages come in parts, starting at 1' } }, required: [] }, about: 'Searches the web, or reads one page as text. Give either "search" or "read". Every page gets a number for your quotes.',
      say: (a) => (a.search ? 'Search the web for "' + a.search + '"' : 'Read the page ' + a.read + (a.part > 1 ? ', part ' + a.part : '')), question: (a) => (a.search ? 'Search the web for these words?' : 'Open this web page?'), check: (a, task) => web.plan(task.web, a),
      async run(a, { task, signal }) {
        if (a.search) { const r = await web.search(task.web, a.search, signal); return { source: 'web search results', text: r.text }; }
        const p = await web.read(task.web, a.read, signal), all = Math.max(1, Math.ceil(p.text.length / PART)), n = a.part || 1; if (n < 1 || n > all) throw new Error('This page has ' + all + ' part' + (all > 1 ? 's' : '') + '.');
        return { source: 'the website ' + p.site, text: `Page ${p.n}: ${p.title}${p.date ? ', dated ' + p.date : ''}\n${p.url}\n${all > 1 ? `Part ${n} of ${all}\n` : ''}\n` + p.text.slice((n - 1) * PART, n * PART) };
      } },
    script: { most: 5, input: { type: 'object', properties: { code: { type: 'string', maxLength: 8000, description: 'Plain JavaScript. Show results with print(...). No internet, no files, no imports, 5 seconds.' }, documents: { type: 'array', items: { type: 'integer' }, description: 'Numbers of documents of this task to use. Their text is in docs[0], docs[1], ...' } }, required: ['code'] }, about: 'Runs a short program in a sealed box, for work the calculator cannot do, such as adding up a table.',
      also: (a) => (a.documents && a.documents.length ? ['documents'] : []), // reading documents this way needs that permission too
      say: (a) => 'Run a small program in the sealed box (' + a.code.split('\n').length + ' lines)', question: () => 'Run this program in the sealed box?', check: (a, task) => { for (const n of a.documents || []) docName(task, n); return { what: a.code }; },
      async run(a, { task, signal }) { const used = (a.documents || []).map((n) => docName(task, n)), docs = []; for (const d of used) docs.push(await words(d, signal, PAGES)); const r = await box.run(a.code, docs, signal); if (r.error) throw new Error(r.error + (r.out ? '\nPrinted before that:\n' + r.out : '')); return { source: used.length ? 'a program that used ' + used.map((d) => '"' + d.name + '"').join(', ') : '', text: r.out || '(the program printed nothing)' }; } },
    open: { most: 6, input: { type: 'object', properties: { name: { type: 'string', maxLength: 60, description: 'What to open: the name of an app, a folder, a document, or a website address' } }, required: ['name'] }, about: 'Opens an app, folder, document or website on the person\'s PC after they said yes. It only opens.',
      say: (a) => 'Open: ' + a.name, question: () => 'Open this on your PC?',
      async check(a) { const x = await opener.find(a.name); return x ? { item: x, what: x.kind + ': ' + x.name + '\n' + x.target } : { none: 'Nothing was opened: no app, folder, document or website of that name was found.' }; },
      async run(a, { plan }) { if (!(await opener.go(plan.item))) throw new Error('Windows did not open ' + plan.item.name + '.'); return { text: 'Opened ' + plan.item.kind + ' ' + plan.item.name + '.' }; } },
    command: { most: 10, input: { type: 'object', properties: { command: { type: 'string', maxLength: 2000, description: 'One Windows PowerShell 5.1 command or short script, for example Start-Process notepad' } }, required: ['command'] }, about: 'Runs a command on the person\'s Windows PC after they read it and said yes. It returns what the command printed. No administrator rights, 60 seconds.',
      say: (a) => 'Run a command: ' + a.command, question: () => 'Run this command on your PC?', check: (a) => ({ what: command.check(a.command) }),
      async run(a, { signal }) { return { source: 'what the command printed', text: await command.run(a.command, signal) }; } },
    mcp: { most: 20, input: { type: 'object', properties: { server: { type: 'string', maxLength: 30, description: 'The name of a server. Without it you get the names.' }, tool: { type: 'string', maxLength: 80, description: 'The tool of that server. Without it you get its tools.' }, arguments: { type: 'string', maxLength: 4000, description: 'The arguments of the tool, as a JSON object written in text' } } }, about: 'Uses the MCP servers the person added. First ask without arguments for the server names, then give a server for its tools, then server, tool and arguments. The person is asked before a server is started.',
      say: (a) => (!a.server ? 'Look which MCP servers there are' : a.tool ? 'Use "' + a.tool + '" of the MCP server "' + a.server + '"' : 'List the tools of the MCP server "' + a.server + '"'),
      question: (a) => (a.tool ? 'Use this tool of an MCP server?' : 'Start this MCP server to see its tools?'),
      check(a) {
        if (!a.server) return { none: 'MCP servers: ' + (mcp.list().map((s) => s.name).join(', ') || 'none. The person can add one under Security & Permissions.') };
        const s = mcp.find(a.server); if (!s) throw new Error('There is no MCP server with that name.');
        // a made-up tool name is turned away here, so the person is only asked about real requests
        const has = a.tool && mcp.known(a.server); if (a.tool && !has) return { none: 'Nothing was done. First look at the tools of this server: call mcp with only the server name.' };
        if (a.tool && !has.includes(a.tool)) throw new Error('This server has no such tool. Its tools are: ' + has.join(', ').slice(0, 600));
        let args = {}; if (a.tool && a.arguments) { try { args = JSON.parse(a.arguments); } catch { throw new Error('The arguments are not JSON.'); } if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('The arguments must be a JSON object.'); }
        const shown = JSON.stringify(args, null, 2); if (command.hidden(shown + (a.tool || ''))) throw new Error('The request holds characters that cannot be shown.');
        return { args, line: s.command, what: `Server: ${s.name}\nStarted with: ${s.command}` + (a.tool ? `\nTool: ${a.tool}\nArguments:\n${shown}` : '') };
      },
      async run(a, { signal, plan }) { const s = mcp.find(a.server); if (!s || s.command !== plan.line) throw new Error('The server was changed meanwhile.'); return { source: 'the MCP server "' + a.server + '"', text: a.tool ? await mcp.call(a.server, a.tool, plan.args, signal) : await mcp.tools(a.server, signal) }; } },
    save: { most: 3, input: { type: 'object', properties: { name: { type: 'string', maxLength: 84, description: 'A new file name that ends in .txt or .md' }, text: { type: 'string', maxLength: 100000, description: 'The whole text of the file' } }, required: ['name', 'text'] }, about: 'Saves a new text file in the folder the person chose. The person is asked first.',
      say: (a) => 'Save the new file "' + a.name + '"', question: () => 'Save this new file on your PC?', check: (a) => ({ place: keep.plan(folder(), a.name), what: a.text }),
      run(a, { plan }) { if (keep.plan(folder(), a.name) !== plan.place) throw new Error('The folder was changed meanwhile.'); const undo = keep.write(plan.place, a.text); return { text: 'Saved as "' + a.name + '".', undo }; } },
  };
}
// what the AI is told about the tools of a task
const describe = (tools, ids) => ids.map((id) => ({ name: id, description: tools[id].about, parameters: tools[id].input }));
module.exports = { createTools, describe, calculate, toolOf };
