// The Security & Permissions page: what TorinAI may do, what that means, and how to take it back. The texts come from src/capabilities.js, so what
// is read here is what the rules use. Switching something on opens its text first; the main process gives a ticket for it and checks everything.
if (work) (() => {
  const { el, button } = window.utils, A = window.agent, page = el('div', 'apage'); page.id = 'security'; $('view').appendChild(page); let logShown = false, extra = [], calls = false;
  const MARK = { restricted: 'Smallest exposure', sandboxed: 'More tools, sealed in', advanced: 'Largest exposure' };
  const listOf = (items, cls) => { const u = el('ul', cls); for (const i of items) u.appendChild(el('li', '', i)); return u; };
  const say = (t) => { const n = page.querySelector('#secnote'); if (n) n.textContent = t || ''; };
  const facts = (t) => { const d = el('dl', 'afacts'); for (const [k, v] of [['It can reach', t.access], ['It can do', t.act], ['Reads or changes', t.data], ['Where it runs', t.runs], ['If something goes wrong', t.harm], ['Taking it back', 'Switch it off here. That counts at once, also in the middle of a task.']]) d.append(el('dt', '', k), el('dd', '', v)); return d; };

  // the text to read, then yes or no. The main process refuses a yes without the ticket, the tick, or a moment to read
  async function propose(kind, id, title, fill) {
    const p = await A.run('propose', { kind, id }); if (p.error) return say(p.error);
    A.dialog(title, (box, me) => {
      box.append(el('b', '', title)); fill(box); let tick = null; const note = el('p', 'awarn', ''), no = button('Not now', () => me.no()), yes = button(p.folder ? 'Choose a folder and allow' : kind === 'level' ? 'Choose this level' : 'Allow', () => {}, 'on'); note.setAttribute('role', 'status');
      yes.onclick = async (e) => { if (!e.isTrusted) return; yes.disabled = true; const r = await A.run('confirm', { ticket: p.ticket, understood: !!tick && tick.checked, folder: p.folder }); if (r.ok) { me.close(); say(''); return; } yes.disabled = false; if (r.error) note.textContent = r.error; };
      if (p.tick) { const l = el('label', 'tick atick'); tick = el('input'); tick.type = 'checkbox'; l.append(tick, document.createTextNode(' ' + p.tick)); yes.disabled = true; tick.onchange = () => { yes.disabled = !tick.checked; }; box.appendChild(l); }
      const row = el('div', 'rowb'); row.append(no, yes); box.append(note, row); no.focus();
    });
  }
  const askLevel = (l) => propose('level', l.id, l.id === 'advanced' ? A.about.warning.title : 'Level: ' + l.name, (box) => { if (l.id === 'advanced') { box.append(listOf(A.about.warning.points, 'apoints'), el('p', '', 'An example. ' + l.risk), el('p', 'dim', A.about.warning.after)); } else box.append(listOf(l.can), el('p', '', 'What could happen: ' + l.risk), el('p', 'dim', 'Choosing a level switches no tool on. You choose each tool separately.')); });
  window.askTool = (id) => { const t = A.about && A.about.tools.find((x) => x.id === id); if (t) askTool(t); }; // from the Memory page and a chat: the same text, the same two steps
  const askTool = (t) => propose('tool', t.id, t.name, (box) => { box.appendChild(facts(t)); if (t.sandbox === 'No' || t.sandbox === 'Partly') box.appendChild(el('p', 'awarn', t.sandbox === 'No' ? 'This does not run in a sandbox.' : 'Fetching pages does not run in a sandbox. Reading them does.')); });

  function drawNow(s) {
    const box = el('section', 'anow'), on = s.tools.filter((t) => t.on), level = A.about.levels.find((l) => l.id === s.level), task = s.tasks.find((t) => t.id === s.active), dl = el('dl', 'afacts');
    const sealed = s.level === 'restricted' ? 'Not used at this level. No program from the AI is run.' : !s.box ? 'Not tested yet. It is tested before its first use.' : s.box.ok ? 'Tested at ' + new Date(s.box.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ': shut. Programs run inside it.' : 'It did not pass its test, so no program is run.';
    for (const [k, v] of [['Level', level.name], ['Tools switched on', on.length ? on.map((t) => A.toolName(t.id) + (A.about.tools.find((x) => x.id === t.id).sandbox === 'Yes' ? ' (sandboxed)' : A.about.tools.find((x) => x.id === t.id).sandbox === 'Partly' ? ' (partly sandboxed)' : '')).join(', ') : 'None'], ['Sandbox', sealed], ['Task at work', task ? '"' + task.goal.slice(0, 80) + '" may use: ' + (task.tools.filter((x) => x.on).map((x) => x.name).join(', ') || 'no tools') : 'None'], ['Waiting for your answer', s.asks.length ? s.asks[0].title : 'Nothing'], ...(s.folder ? [['Folder for new files', s.folder]] : [])]) dl.append(el('dt', '', k), el('dd', '', v));
    const off = button('Switch everything off', () => A.run('all-off'), 'danger'); off.id = 'alloff'; off.title = 'Stops the running task and takes all tools back'; off.disabled = !on.length && s.level === 'restricted' && !s.active; box.append(el('h3', '', 'What it can do right now'), dl, off); if (!s.saved) box.appendChild(el('p', 'awarn', 'These choices could not be saved on this PC. After a restart, check them again.')); return box;
  }
  function drawLevels(s) {
    const box = el('section'), g = el('div', 'alevels'); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', 'Level'); const rank = (id) => A.about.levels.findIndex((l) => l.id === id);
    for (const l of A.about.levels) { const c = el('div', 'alevel'), on = l.id === s.level; c.dataset.on = on; c.dataset.id = l.id; const b = button(on ? 'Chosen' : rank(l.id) < rank(s.level) ? 'Go back to this' : 'Read more and choose', () => (rank(l.id) < rank(s.level) ? A.run('lower', { id: l.id }) : askLevel(l))); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(on)); b.disabled = on; c.append(el('h4', '', l.name), el('p', 'dim', MARK[l.id]), listOf(l.can), el('h5', '', 'What could happen'), el('p', '', l.risk), b); g.appendChild(c); }
    box.append(el('h3', '', 'How much may it do?'), el('p', 'dim', 'More freedom means more use and more risk. You can change this at any time.'), g); return box;
  }
  // closed sections, so that a page of 15 switches starts as a few lines. One that was opened stays open
  function fold(id, title, info, ...inside) { const d = el('details', 'grp agroup'), sum = el('summary', '', title), b = el('div'); d.dataset.group = id; if (info) sum.appendChild(el('span', 'dim', info)); b.append(...inside); d.append(sum, b); d.open = opened.has('group ' + id); d.ontoggle = () => { if (d.open) opened.add('group ' + id); else opened.delete('group ' + id); }; return d; }
  const GROUPS = [['small', 'Small helpers', ['calculator', 'clock', 'skills']], ['yours', 'Your chats, documents and plans', ['chats', 'documents', 'memory', 'calendar', 'planner', 'entry']], ['web', 'The web and small programs', ['web', 'script']], ['pc', 'Act on this PC', []]];
  function drawTools(s) {
    const box = el('section'), lists = new Map(GROUPS.map(([id]) => [id, el('div', 'atools')])), groupOf = (id) => (GROUPS.find((g) => g[2].includes(id)) || GROUPS.at(-1))[0]; const rank = (id) => A.about.levels.findIndex((l) => l.id === id);
    for (const t of A.about.tools) {
      const st = s.tools.find((x) => x.id === t.id), open = rank(t.level) <= rank(s.level), d = el('details', 'atool'), sum = el('summary'), sw = button('', () => (st.on ? A.run('off', { id: t.id }) : open ? askTool(t) : askLevel(A.about.levels.find((l) => l.id === t.level))), 'aswitch'); d.dataset.id = t.id; sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', String(st.on)); sw.setAttribute('aria-label', t.name); sw.textContent = st.on ? 'On' : open ? 'Off' : 'Needs ' + A.about.levels.find((l) => l.id === t.level).name.replace(/ \(.*/, ''); sw.addEventListener('click', (e) => e.preventDefault());
      sum.append(el('span', 'aname', t.name), el('span', 'dim', t.sandbox === 'Yes' ? 'Sandboxed' : t.sandbox === 'No' ? 'Not sandboxed' : t.sandbox === 'Partly' ? 'Partly sandboxed' : 'Fixed and harmless'), sw); d.append(sum, facts(t)); d.open = opened.has(t.id); d.ontoggle = () => { if (d.open) opened.add(t.id); else opened.delete(t.id); };
      const l = el('label', 'tick'), i = el('input'), every = t.effect === 'changes'; i.type = 'checkbox'; i.checked = every || st.always; i.disabled = every; i.onchange = () => A.run('always', { id: t.id, on: i.checked }); l.append(i, document.createTextNode(every ? ' Asks every time (this cannot be switched off)' : t.chat ? ' Ask me every time a task wants this' : ' Ask me every time')); d.appendChild(l); lists.get(groupOf(t.id)).appendChild(d);
    }
    box.append(el('h3', '', 'Tools for tasks'), el('p', 'dim', 'All are off until you switch them on. The AI cannot switch them on, and asking for a tool is never taken as your permission. Open a group to see its tools, and a line to read the details.'));
    for (const [id, title] of GROUPS) { const mine = s.tools.filter((t) => groupOf(t.id) === id); box.appendChild(fold(id, title, mine.filter((t) => t.on).length + ' of ' + mine.length + ' on', lists.get(id), ...(id === 'pc' ? [drawServers(s)] : []))); } return box;
  }
  const opened = new Set();
  // MCP servers are added here and nowhere else, by the person
  function drawServers(s) {
    const box = el('section'), u = el('ul', 'aother'), name = el('input'), line = el('input'), said = el('p', 'awarn', '');
    for (const x of s.mcp || []) { const li = el('li'); li.append(el('span', '', x.name + ': ' + x.command), button('Remove', async () => { await A.run('mcp-remove', { name: x.name }); })); u.appendChild(li); }
    name.type = line.type = 'text'; name.maxLength = 30; line.maxLength = 500; name.placeholder = 'Name, for example notes'; line.placeholder = 'The line that starts it, from the server\'s own instructions'; name.setAttribute('aria-label', 'Name of the MCP server'); line.setAttribute('aria-label', 'Line that starts the MCP server'); said.setAttribute('role', 'status');
    const add = button('Add this server', () => {});
    add.onclick = async (e) => { if (!e.isTrusted) return; const r = await A.run('mcp-add', { name: name.value, command: line.value }); said.textContent = (r && r.error) || ''; };
    const fields = el('div', 'mcpfields'); fields.append(name, line, add);
    box.append(el('h3', '', 'MCP servers'), el('p', 'dim', 'A server is a program made by someone else that gives the AI more tools. Add only one you trust: it runs on this PC with your rights. Adding it starts nothing. Switch on "Use my MCP servers" above, and you are asked before each use.'), u, fields, said); return box;
  }
  function drawOther() {
    const box = el('section'), u = el('ul', 'aother'); const line = (text, back) => { const li = el('li'); li.append(el('span', '', text), button('Take back', async () => { await back(); await load(); })); u.appendChild(li); };
    for (const x of extra) line(x.text, x.back); if (calls) line('Calls: use your microphone during a call', () => { $('callson').checked = false; return window.api.setSettings({ calls: false }); });
    box.append(el('h3', '', 'What you allowed for yourself'), el('p', 'dim', 'These belong to buttons that only you press. The AI cannot start them.')); box.appendChild(u.children.length ? u : el('p', '', 'Nothing.')); return box;
  }
  function drawLog() {
    const box = el('section'), out = el('div', 'alog'), b = button(logShown ? 'Hide' : 'Show the action log', async () => { logShown = !logShown; draw(); }); b.id = 'showlog'; box.append(el('h3', '', 'What happened lately'), el('p', 'dim', 'Every permission, approval, refusal and result, newest first. It stays on this PC, encrypted, and holds names and outcomes. It can hold the words of a search or a sum, but not the contents of chats or documents.'), b, out);
    if (logShown) A.run('log').then((r) => { if (!r.list || !out.isConnected) return; const t = el('ul', 'alines'); const K = { permission: 'Permission', task: 'Task', allowed: 'You allowed', declined: 'You said no', refused: 'Refused', started: 'Started', done: 'Done', failed: 'Did not work', undone: 'Undone' }; for (const e of r.list) { const li = el('li'); li.dataset.s = e.kind; li.append(el('time', 'dim', new Date(e.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })), el('span', 'astate', K[e.kind] || e.kind), el('span', '', e.text)); t.appendChild(li); } out.append(el('p', r.whole ? 'dim' : 'awarn', r.whole ? 'No line was changed or removed.' : 'Some lines were changed or removed outside TorinAI.'), t); let sure = false; out.appendChild(button('Delete the log', async (x) => { if (!sure) { sure = true; x.textContent = 'Click again to delete it'; return; } await A.run('clear-log'); draw(); }, 'danger')); });
    return box;
  }
  async function load() { const [u, s] = await Promise.all([window.api.getUtilities().catch(() => ({})), window.api.getSettings().catch(() => ({}))]); calls = s.calls === true; const N = { media: 'see what is playing and hear the sound of this PC for the bars', microphone: 'use your microphone while you dictate', files: 'open files you choose', windows: 'see and move your open windows', ['clip' + 'board']: 'keep what you copy', call: 'listen to you and see one window during a call' }; extra = Object.entries(u).flatMap(([id, x]) => (x.needs || []).filter((p) => x.on && x.allow && x.allow[p]).map((p) => ({ text: window.utils.nameOf(id) + ': ' + (N[p] || p), back: () => window.utils.set(id, { allow: { [p]: false } }) }))); draw(); }
  let was = '';
  function draw() {
    const s = A.state; if (!s || body.dataset.view !== 'security') return; const at = page.scrollTop, f = document.activeElement, fi = f && page.contains(f) ? [...page.querySelectorAll('button, summary, input')].indexOf(f) : -1; was = key(s); page.textContent = '';
    const I = A.about.injection, inj = el('section'), nev = el('section'), note = el('p', 'awarn', ''); note.id = 'secnote'; note.setAttribute('role', 'status');
    inj.append(el('h3', '', 'About prompt injection'), el('p', '', I.text), el('p', '', 'The risk depends on:'), listOf(I.depends), el('p', '', I.does)); nev.append(el('h3', '', 'What the AI cannot do by itself'), el('p', 'dim', 'No level and no switch allows these. But a command or MCP server that you allow runs with your rights, so read each one before you say yes.'), listOf(A.about.never));
    page.append(el('p', 'alead', 'You decide what TorinAI may use. In a normal chat the AI has no tools at all. What you switch on here is for tasks, and opening things also works by voice on a call. Only memories also count in chats: the ones that fit are sent along with your message.'), note, drawLevels(s), drawNow(s), drawTools(s), fold('know', 'What the AI can never do, and tricks to know about', '', nev, inj), drawOther(), drawLog()); page.scrollTop = at; if (fi >= 0) { const b = [...page.querySelectorAll('button, summary, input')][fi]; if (b) b.focus({ preventScroll: true }); }
  }
  const key = (s) => JSON.stringify([s.level, s.tools, s.folder, s.box, s.active, s.asks.map((q) => q.id), s.saved, s.mcp]);
  A.onChange(() => { if (A.state && key(A.state) !== was) draw(); }); window.drawSecurity = () => { if (body.dataset.view === 'security') { draw(); load(); } }; window.addEventListener('looked', draw);
})();
