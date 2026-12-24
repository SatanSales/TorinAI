// The live job at the top of the right panel of the full window: every step while something is opened or a task runs, with Stop. When nothing is
// being done it goes away, and Audio and Speed have the place to themselves.
(() => {
  if (!work) return; const { el, button } = window.utils, box = el('section'), list = el('ul'), row = el('div', 'rowb'), title = el('b', '', 'Doing now'); let quick = null, task = null, gone = null;
  box.id = 'jobs'; box.hidden = true; box.setAttribute('aria-live', 'polite'); box.append(title, list, row); $('rail').prepend(box);
  const MARK = { done: '✓', now: '●', stopped: '×' };
  function draw() {
    const j = task || quick; box.hidden = !j; window.audioPanel?.refresh(); if (!j) return; title.textContent = j.live ? 'Doing now' : j.steps.some((s) => s.state === 'stopped') ? 'Stopped' : 'Done';
    list.textContent = ''; for (const s of j.steps.slice(-8)) { const li = el('li'); li.dataset.s = s.state; li.append(el('i', '', MARK[s.state] || '○'), el('span', '', s.text)); list.append(li); }
    row.textContent = ''; if (j.live) row.append(button('Stop', () => (task ? window.agent.run('stop', { id: task.id }) : window.api.cancel()), 'astop')); if (task) row.append(button('Show the task', () => setView('tasks')));
  }
  window.api.on('job', (j) => { clearTimeout(gone); quick = j; draw(); if (!j.live) gone = setTimeout(() => { quick = null; draw(); }, 8000); });
  window.agent.onChange(() => {
    const s = window.agent.state, t = s && s.tasks.find((x) => x.id === s.active), was = !!task;
    task = t ? { id: t.id, live: true, steps: [{ text: t.goal.split('\n')[0].slice(0, 80), state: 'now' }, ...t.steps.map((x) => ({ text: String(x.say || window.agent.toolName(x.tool)).slice(0, 80), state: x.state === 'done' ? 'done' : ['refused', 'no', 'failed', 'stopped', 'error'].includes(x.state) ? 'stopped' : 'now' }))] } : null;
    if (task || was) draw();
  });
  window.jobs = { shown: () => !box.hidden };
})();
