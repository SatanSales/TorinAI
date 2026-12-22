// "Usage today" in Settings: what TorinAI itself counted.
(() => {
  const box = $('usagebox'); let data = null;
  const row = (label, value) => { const r = document.createElement('div'), a = document.createElement('span'), b = document.createElement('b'); r.className = 'urow'; a.textContent = label; b.textContent = value; r.append(a, b); box.appendChild(r); };
  function draw() {
    box.textContent = ''; if (!data) return;
    row('Requests sent', data.requests.toLocaleString()); row('Tokens', data.tokens.toLocaleString());
    row('Daily limit' + (data.limit ? ' (' + data.limit.toLocaleString() + (data.from === 'typed' ? ', yours' : '') + ')' : ''), data.spent ? 'used up' : data.limit ? data.left + '% left' : 'not known');
  }
  const load = () => window.api.getUsage().then((u) => { data = u; draw(); }).catch(() => {});
  window.api.on('usage', (u) => { data = u; draw(); });
  load(); setInterval(() => { if (!document.hidden) load(); }, 60000); // so it starts again at midnight by itself
})();
