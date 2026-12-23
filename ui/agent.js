// The Tasks page and the approval question. It only shows what the main process says and sends the person's clicks there; every rule is checked
// in the main process again (permissions.js, broker.js). Words from the AI are shown as text only.
(() => {
  const { el, icon, button } = window.utils, listeners = []; let state = null, about = null, asking = null, told = null;
  const run = (op, args) => window.api.agent(op, args).catch(() => ({ error: 'That did not work.' }));
  const agent = window.agent = { run, get state() { return state; }, get about() { return about; }, onChange: (fn) => listeners.push(fn), toolName: (id) => ((about && about.tools.find((t) => t.id === id)) || {}).name || id, dialog, letters: (e, t) => { if (body.classList.contains('desk')) window.pixels(e, t, { size: 13, scale: 2, weight: 600 }); else e.textContent = t; } };
  const got = (s) => { state = s; for (const f of listeners) f(); askNext(); if (work) draw(); };
  window.api.on('agent', (s) => { if (about) got(s); });
  window.addEventListener('load', () => run('get').then((r) => { if (r && r.about) { about = r.about; got(r.state); } }));

  // a window over the page, as for the utilities: Escape and the first button mean no
  function dialog(label, fill) {
    const back = el('div', 'askback'), box = el('div', 'askbox wide'), was = document.activeElement; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', label);
    const close = () => { document.removeEventListener('keydown', keys, true); back.remove(); if (was && was.focus && was.isConnected) was.focus(); };
    const d = { box, close, no: close }; const keys = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); d.no(); }
      if (e.key === 'Tab') { const f = [...box.querySelectorAll('button:not(:disabled), input:not(:disabled), textarea, select, pre')], i = f.indexOf(document.activeElement), n = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i + 1) % f.length; e.preventDefault(); if (f[n]) f[n].focus(); }
    };
    document.addEventListener('keydown', keys, true); back.appendChild(box); card.appendChild(back); fill(box, d); return d;
  }

  // ---------- the approval question ----------
  function askNext() {
    const q = state.asks[0]; if (told && !q) { told.remove(); told = null; welcome(); fit(); } if (asking && (!q || q.id !== asking.id)) { asking.d.close(); asking = null; } if (!q || asking) return;
    if (!work) { if (!told) { told = addMsg('A task is waiting for your answer.', 'waits'); actions(told, [['Show the question', () => window.api.layout('work', 'tasks')]]); } return; }
    const t = state.tasks.find((x) => x.id === q.task), answer = async (yes) => { const r = await run('answer', { id: q.id, yes }); if (r && r.error) note.textContent = r.error; }; let note;
    const d = dialog('TorinAI asks for your approval', (box, me) => {
      me.no = () => answer(false); box.append(el('small', '', 'Task: ' + (t ? t.goal.slice(0, 140) : '')), el('b', '', q.title)); if (q.place) box.appendChild(el('p', 'aplace', q.place));
      const no = button(q.tool === 'plan' ? 'No, stop' : 'No', () => answer(false)), yes = button(q.tool === 'plan' ? 'Start' : 'Allow once', () => {}, 'on'); yes.onclick = (e) => { if (e.isTrusted) answer(true); };
      note = el('p', 'dim', ''); note.setAttribute('role', 'status');
      if (q.what) { const pre = el('pre', 'awhat', q.what); pre.tabIndex = 0; box.appendChild(pre); const seen = () => { if (pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 4) { yes.disabled = false; note.textContent = ''; } }; yes.disabled = true; note.textContent = 'Scroll to the end to see all of it.'; pre.addEventListener('scroll', seen); requestAnimationFrame(seen); }
      if (q.read.length) box.appendChild(el('p', 'awarn', 'This task has read ' + q.read.join(' and ') + '. Text in there could have led the AI to ask for this. Allow it only if it fits what you wanted.'));
      const row = el('div', 'rowb'); row.append(no, yes); box.append(note, row); no.focus();
    }); asking = { id: q.id, d };
  }
  if (!work) return;

  // ---------- the page ----------
  const page = el('div', 'apage'); page.id = 'tasks'; $('view').appendChild(page);
  const STATES = { running: 'Working', paused: 'Paused', stopped: 'Stopped', done: 'Finished' }, STEP = { done: 'Done', running: 'Working', waiting: 'Waiting', refused: 'Refused', declined: 'You said no', failed: 'Did not work', unknown: 'Unknown', undone: 'Undone' };
  const head = el('h2'), can = el('div', 'acan'), form = el('div', 'aform'), goal = el('textarea'), files = el('div', 'afiles'), tick = el('label', 'tick'), first = el('input'), goes = el('select'), note = el('p', 'dim'), list = el('div', 'alist'); let docs = [], open = new Set(), sure = '';
  goal.id = 'goal'; goal.rows = 3; goal.maxLength = 4000; goal.placeholder = 'For example: Read the document I added and list every date in it, with how many days are left.'; const lab = el('label', 'alabel', 'What should TorinAI do?'); lab.htmlFor = 'goal'; first.type = 'checkbox'; first.checked = true; tick.append(first, document.createTextNode(' Show me the plan first')); note.setAttribute('role', 'status'); goes.id = 'taskgoes'; goes.setAttribute('aria-label', 'When it reaches a limit'); goes.title = 'A task works for at most 10 minutes, 12 steps and 20 requests at a time'; for (const [k, t] of [[0, 'Pause at a limit'], [1, 'Go on once'], [3, 'Go on up to 3 times'], [10, 'Go on up to 10 times']]) { const o = el('option', '', t); o.value = k; goes.appendChild(o); }
  const start = button('Start', async () => { note.textContent = ''; const r = await run('start', { goal: goal.value, docs: docs.map((d) => d.id), planFirst: first.checked, goes: +goes.value }); if (r.error) { note.textContent = r.error; return; } goal.value = ''; docs = []; drawDocs(); open = new Set([r.id]); draw(); }, 'on'); start.id = 'taskstart';
  const add = button('Add documents', async () => { const r = await run('pick'); if (r.docs) { docs = [...docs, ...r.docs].slice(0, 50); drawDocs(); } }); add.id = 'taskdocs';
  function drawDocs() { files.textContent = ''; for (const d of docs) { const b = button(d.name + ' ×', () => { docs = docs.filter((x) => x !== d); drawDocs(); }, 'achip'); b.title = 'Take it out of the task'; files.appendChild(b); } if (docs.length && !state.tools.find((t) => t.id === 'documents').on) files.appendChild(el('p', 'awarn', 'Reading documents is switched off, so the task will only see the names. You can allow it under Security & Permissions.')); }
  const row = el('div', 'rowb'); row.append(add, tick, goes, start); form.append(lab, goal, files, row, note); page.append(head, can, form, list);
  goal.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.ctrlKey) start.click(); });
  function drawSteps(t) {
    const ol = el('ol', 'asteps');
    t.steps.forEach((s, n) => {
      const li = el('li'), k = t.id + n, b = button('', async () => { if (open.has(k)) { open.delete(k); more.remove(); more = null; b.setAttribute('aria-expanded', 'false'); } else { open.add(k); await show(); } }, 'astep'); let more = null; li.dataset.s = s.state; b.append(el('span', 'asay', s.say), el('span', 'astate', STEP[s.state] || s.state)); b.setAttribute('aria-expanded', String(open.has(k))); li.appendChild(b);
      const show = async () => { const r = await run('step', { id: t.id, n }); if (more || !open.has(k)) return; b.setAttribute('aria-expanded', 'true'); more = el('div', 'amore'); if (r.args && r.args !== '{}') more.append(el('h4', '', 'What the AI asked for'), el('pre', '', r.args)); if (r.text) more.append(el('h4', '', 'What it got back'), el('pre', '', r.text)); if (r.undo) more.appendChild(button('Undo: move the file to the Recycle Bin', async (u) => { const x = await run('undo', { id: t.id, n }); if (x.error) u.after(el('p', 'awarn', x.error)); })); li.appendChild(more); };
      if (open.has(k)) show(); ol.appendChild(li);
    }); return ol;
  }
  // ---------- a research answer: small numbers that open the quote where it stands on its page ----------
  const quotes = new Map();
  function quoteMark(t, n) {
    if (!n) { const s = el('span', 'aq none', 'no quote'); s.title = 'Nothing from a page was given for this'; return s; }
    const b = button(String(n), async () => {
      if (shown) { shown.remove(); shown = null; b.setAttribute('aria-expanded', 'false'); return; } if (!quotes.has(t.id)) { const r = await run('report', { id: t.id }); if (!r.quotes) return; quotes.set(t.id, r.quotes); } if (shown) return;
      const q = quotes.get(t.id)[n - 1], p = t.report.pages.find((x) => x.n === q.page); shown = el('div', 'aquote'); shown.dataset.ok = q.ok; b.setAttribute('aria-expanded', 'true');
      if (q.ok) { const l = el('p'); l.append(document.createTextNode(q.near[0]), el('mark', '', q.near[1]), document.createTextNode(q.near[2])); shown.append(l, el('small', '', p.title + ', ' + p.site)); } else shown.append(el('p', '', '\u201c' + q.words + '\u201d'), el('small', '', 'Not confirmed. ' + q.why));
      const at = b.closest('td, th, li') || b.closest('p, blockquote, h3, h4, h5, h6') || b; if (/^(TD|TH|LI)$/.test(at.tagName)) at.appendChild(shown); else at.after(shown);
    }, 'aq'); let shown = null; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', 'Quote ' + n); if (t.report.bad.includes(n)) { b.dataset.bad = '1'; b.textContent = n + '?'; b.title = 'This quote could not be confirmed'; } else b.title = 'Show the quote'; return b;
  }
  function pagesOf(t) {
    const r = t.report, bad = r.bad.length, out = [el('p', bad ? 'awarn' : 'dim', (r.all ? (bad ? r.all - bad + ' of ' + r.all + ' quotes were found where they should be. The ones with a question mark were not.' : r.all === 1 ? 'The quote was found where it should be.' : 'All ' + r.all + ' quotes were found where they should be.') : 'This answer has no quotes, so nothing in it was checked.') + (r.bare ? ' ' + r.bare + (r.bare === 1 ? ' statement has' : ' statements have') + ' no quote.' : '')), el('p', 'dim', 'TorinAI checks that the words are on the page or in the document. It cannot check that they are right.')]; if (r.splits && r.splits.all) out.push(el('p', r.splits.good < r.splits.all ? 'awarn' : 'dim', r.splits.good === r.splits.all ? 'Each disagreement shown has a quote from both sides.' : r.splits.good + ' of ' + r.splits.all + ' disagreements shown have a quote from both sides.'));
    const ol = el('ol', 'apages'); for (const p of r.pages) { const li = el('li'), w = el('div'); w.append(el('span', '', (p.doc ? p.n + ': ' : '') + p.title), el('small', '', p.site + (p.date ? ', dated ' + p.date : '') + ', read ' + new Date(p.at).toLocaleDateString([], { month: 'short', day: 'numeric' }) + (p.used ? '' : ', not quoted'))); if (p.doc) { li.className = 'doc'; li.append(w); } else { li.value = p.n; li.append(w, button('Copy address', (x) => copyPlain(p.url, x))); } ol.appendChild(li); } return [...out, el('h4', '', r.pages.every((p) => p.doc) ? 'Documents it quoted' : 'What it read'), ol];
  }
  function drawTask(t) {
    const d = el('details', 'atask'), sum = el('summary'), box = el('div', 'abody'); d.dataset.id = t.id; d.dataset.s = t.state; d.open = open.has(t.id) || t.id === state.active; sum.append(el('span', 'agoal', (t.job ? 'Planned: ' : '') + t.goal), el('span', 'astate', STATES[t.state] || t.state)); d.append(sum, box); d.ontoggle = () => { if (d.open) open.add(t.id); else open.delete(t.id); };
    if (t.plan.length) { const p = el('ol', 'aplan'); for (const s of t.plan) p.appendChild(el('li', '', s)); box.append(el('h4', '', 'Plan'), p); }
    if (t.steps.length) box.append(el('h4', '', 'Steps'), drawSteps(t));
    if (t.state === 'running' && !state.asks.length) box.appendChild(el('p', 'dim', 'Working on the next step…')); if (t.note) box.appendChild(el('p', 'awarn', t.note));
    if (t.result) { const r = el('div', 'md aresult'); window.formatInto(r, t.result); if (t.report) window.marksInto(r, (n) => quoteMark(t, n)); box.append(el('h4', '', 'Result'), r); if (t.report) box.append(...pagesOf(t)); }
    const facts = [t.used.steps + (t.used.steps === 1 ? ' step' : ' steps'), t.used.requests + (t.used.requests === 1 ? ' request' : ' requests'), t.used.tokens ? t.used.tokens.toLocaleString() + ' tokens' : '', t.used.cost ? 'about $' + t.used.cost.toFixed(4) : '', t.used.ms ? Math.max(1, Math.round(t.used.ms / 1000)) + ' s waiting for the AI' : ''].filter(Boolean).join(', '), may = t.tools.filter((x) => x.on).map((x) => x.name), gone = t.tools.filter((x) => !x.on).map((x) => x.name);
    box.appendChild(el('p', 'dim', 'Used ' + facts + '. ' + (t.folds ? 'The work got long, so TorinAI summed it up ' + (t.folds === 1 ? 'once' : t.folds + ' times') + ' to go on. ' : '') + (t.state === 'done' ? '' : may.length ? 'May use: ' + may.join(', ') + '. ' : 'May use no tools. ') + (gone.length && t.state !== 'done' ? 'Taken back since: ' + gone.join(', ') + '. ' : '') + (t.skills.length ? 'Works with ' + (t.skills.length === 1 ? 'the skill ' : 'the skills ') + t.skills.join(', ') + '. ' : '') + (t.read.length ? 'Has read ' + t.read.join(' and ') + '.' : '')));
    const b = el('div', 'rowb'); if (t.state === 'running') b.appendChild(button('Stop', () => run('stop', { id: t.id }), 'astop')); else { if (t.more) b.appendChild(button('Continue', async () => { const r = await run('resume', { id: t.id }); if (r.error) note.textContent = r.error; }, 'on')); if (t.report) for (const [k, n] of [['pdf', 'Save as PDF'], ['md', 'Save as Markdown']]) b.appendChild(button(n, async (x) => { x.disabled = true; const r = await run('export', { id: t.id, kind: k }); x.disabled = false; if (r.error || r.ok) saved.textContent = r.error || 'Saved as "' + r.name + '".'; })); if (t.result) b.appendChild(button('Copy', (x) => copyPlain(t.result.replace(/\s*\u27e6(\d+)\u27e7/g, (_m, n) => (n === '0' ? '' : ' [' + n + ']')), x))); b.appendChild(button(sure === t.id ? 'Click again to delete it' : 'Delete', () => { if (sure === t.id) { sure = ''; run('remove', { id: t.id }); } else { sure = t.id; draw(); setTimeout(() => { if (sure === t.id) { sure = ''; draw(); } }, 4000); } }, 'danger')); }
    const saved = el('p', 'dim', ''); saved.setAttribute('role', 'status'); box.append(b, saved); return d;
  }
  let last = '';
  function draw() {
    if (!state || body.dataset.view !== 'tasks') return; const on = state.tools.filter((t) => t.on);
    if (!head.firstChild) agent.letters(head, 'Tasks'); can.textContent = ''; can.append(el('span', '', on.length ? 'May use: ' + on.map((t) => agent.toolName(t.id)).join(', ') + '.' : 'No tools are switched on. A task can then only think and write.'), button('Change what it may use', () => setView('security')));
    start.disabled = !!state.active; start.textContent = state.active ? 'A task is running' : 'Start';
    const now = JSON.stringify([state.tasks, state.active, state.asks.length, sure]); if (now === last && list.firstChild) return; last = now; const at = page.scrollTop, focus = document.activeElement && list.contains(document.activeElement) ? [...list.querySelectorAll('button, summary')].indexOf(document.activeElement) : -1; list.textContent = '';
    if (!state.tasks.length) list.appendChild(el('p', 'dim', 'Your tasks will appear here, with every step they take. They stay on this PC, encrypted, until you delete them.')); for (const t of state.tasks) list.appendChild(drawTask(t)); page.scrollTop = at; if (focus >= 0) { const f = [...list.querySelectorAll('button, summary')][focus]; if (f) f.focus(); }
  }
  window.drawAgent = () => { if (body.dataset.view === 'tasks') { last = ''; drawDocsSafe(); draw(); } if (window.drawSecurity) window.drawSecurity(); };
  const drawDocsSafe = () => { if (state) drawDocs(); };
  window.addEventListener('looked', () => { head.textContent = ''; last = ''; draw(); });
  window.api.on('view', (v) => { if (['tasks', 'security', 'memory', 'planner', 'skills'].includes(v)) setView(v); });
})();
