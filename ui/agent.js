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
      if (e.key === 'Tab') { const f = [...box.querySelectorAll('button:not(:disabled), input, pre')], i = f.indexOf(document.activeElement), n = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i + 1) % f.length; e.preventDefault(); if (f[n]) f[n].focus(); }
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
  const head = el('h2'), can = el('div', 'acan'), form = el('div', 'aform'), goal = el('textarea'), files = el('div', 'afiles'), tick = el('label', 'tick'), first = el('input'), note = el('p', 'dim'), list = el('div', 'alist'); let docs = [], open = new Set(), sure = '';
  goal.id = 'goal'; goal.rows = 3; goal.maxLength = 4000; goal.placeholder = 'For example: Read the document I added and list every date in it, with how many days are left.'; const lab = el('label', 'alabel', 'What should TorinAI do?'); lab.htmlFor = 'goal'; first.type = 'checkbox'; first.checked = true; tick.append(first, document.createTextNode(' Show me the plan first')); note.setAttribute('role', 'status');
  const start = button('Start', async () => { note.textContent = ''; const r = await run('start', { goal: goal.value, docs: docs.map((d) => d.id), planFirst: first.checked }); if (r.error) { note.textContent = r.error; return; } goal.value = ''; docs = []; drawDocs(); open = new Set([r.id]); draw(); }, 'on'); start.id = 'taskstart';
  const add = button('Add documents', async () => { const r = await run('pick'); if (r.docs) { docs = [...docs, ...r.docs].slice(0, 10); drawDocs(); } }); add.id = 'taskdocs';
  function drawDocs() { files.textContent = ''; for (const d of docs) { const b = button(d.name + ' ×', () => { docs = docs.filter((x) => x !== d); drawDocs(); }, 'achip'); b.title = 'Take it out of the task'; files.appendChild(b); } if (docs.length && !state.tools.find((t) => t.id === 'documents').on) files.appendChild(el('p', 'awarn', 'Reading documents is switched off, so the task will only see the names. You can allow it under Security & Permissions.')); }
  const row = el('div', 'rowb'); row.append(add, tick, start); form.append(lab, goal, files, row, note); page.append(head, can, form, list);
  goal.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.ctrlKey) start.click(); });
  function drawSteps(t) {
    const ol = el('ol', 'asteps');
    t.steps.forEach((s, n) => {
      const li = el('li'), k = t.id + n, b = button('', async () => { if (open.has(k)) { open.delete(k); more.remove(); more = null; b.setAttribute('aria-expanded', 'false'); } else { open.add(k); await show(); } }, 'astep'); let more = null; li.dataset.s = s.state; b.append(el('span', 'asay', s.say), el('span', 'astate', STEP[s.state] || s.state)); b.setAttribute('aria-expanded', String(open.has(k))); li.appendChild(b);
      const show = async () => { const r = await run('step', { id: t.id, n }); if (more || !open.has(k)) return; b.setAttribute('aria-expanded', 'true'); more = el('div', 'amore'); if (r.args && r.args !== '{}') more.append(el('h4', '', 'What the AI asked for'), el('pre', '', r.args)); if (r.text) more.append(el('h4', '', 'What it got back'), el('pre', '', r.text)); if (r.undo) more.appendChild(button('Undo: move the file to the Recycle Bin', async (u) => { const x = await run('undo', { id: t.id, n }); if (x.error) u.after(el('p', 'awarn', x.error)); })); li.appendChild(more); };
      if (open.has(k)) show(); ol.appendChild(li);
    }); return ol;
  }
  function drawTask(t) {
    const d = el('details', 'atask'), sum = el('summary'), box = el('div', 'abody'); d.dataset.id = t.id; d.dataset.s = t.state; d.open = open.has(t.id) || t.id === state.active; sum.append(el('span', 'agoal', t.goal), el('span', 'astate', STATES[t.state] || t.state)); d.append(sum, box); d.ontoggle = () => { if (d.open) open.add(t.id); else open.delete(t.id); };
    if (t.plan.length) { const p = el('ol', 'aplan'); for (const s of t.plan) p.appendChild(el('li', '', s)); box.append(el('h4', '', 'Plan'), p); }
    if (t.steps.length) box.append(el('h4', '', 'Steps'), drawSteps(t));
    if (t.state === 'running' && !state.asks.length) box.appendChild(el('p', 'dim', 'Working on the next step…')); if (t.note) box.appendChild(el('p', 'awarn', t.note));
    if (t.result) { const r = el('div', 'md aresult'); window.formatInto(r, t.result); box.append(el('h4', '', 'Result'), r); }
    const facts = [t.used.steps + (t.used.steps === 1 ? ' step' : ' steps'), t.used.requests + (t.used.requests === 1 ? ' request' : ' requests'), t.used.tokens ? t.used.tokens.toLocaleString() + ' tokens' : ''].filter(Boolean).join(', '), may = t.tools.filter((x) => x.on).map((x) => x.name), gone = t.tools.filter((x) => !x.on).map((x) => x.name);
    box.appendChild(el('p', 'dim', 'Used ' + facts + '. ' + (t.state === 'done' ? '' : may.length ? 'May use: ' + may.join(', ') + '. ' : 'May use no tools. ') + (gone.length && t.state !== 'done' ? 'Taken back since: ' + gone.join(', ') + '. ' : '') + (t.read.length ? 'Has read ' + t.read.join(' and ') + '.' : '')));
    const b = el('div', 'rowb'); if (t.state === 'running') b.appendChild(button('Stop', () => run('stop', { id: t.id }), 'astop')); else { if (t.more) b.appendChild(button('Continue', async () => { const r = await run('resume', { id: t.id }); if (r.error) note.textContent = r.error; }, 'on')); if (t.result) b.appendChild(button('Copy', (x) => copyPlain(t.result, x))); b.appendChild(button(sure === t.id ? 'Click again to delete it' : 'Delete', () => { if (sure === t.id) { sure = ''; run('remove', { id: t.id }); } else { sure = t.id; draw(); setTimeout(() => { if (sure === t.id) { sure = ''; draw(); } }, 4000); } }, 'danger')); }
    box.appendChild(b); return d;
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
  window.api.on('view', (v) => { if (v === 'tasks' || v === 'security') setView(v); });
})();
