// Under an answer: the Wikipedia page it came from with the sentence that proves it, or a button to look it up. Asks once whether TorinAI may look
// facts up by itself.
(() => {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; }, button = (x, f) => { const b = el('button', '', x); b.type = 'button'; b.onclick = f; return b; };
  const again = async (n) => { const r = await window.api.lookup('again'); if (r && r.error) n.textContent = r.error; };
  const newest = () => { for (const b of document.querySelectorAll('.srcnote .lookit, .lookask')) b.remove(); for (const o of document.querySelectorAll('.looklink')) o.replaceWith(o.textContent); }; // only the newest answer can be looked up or opened
  // three clear states, each with its own word, sign and colour, so that a plausible answer is not taken for a checked one
  const STATES = { backed: ['✓', 'Supported by the source'], unsure: ['?', 'Source found, but not certain'], none: ['–', 'Not checked'] };
  const line = (state, more) => { const n = el('small', 'srcnote is-' + state), b = el('b', 'srcstate'), i = el('i', '', STATES[state][0]); i.setAttribute('aria-hidden', 'true'); b.append(i, STATES[state][1]); n.append(b); if (more) n.append(el('span', '', more)); return n; };
  window.sourceLine = (msg, m) => {
    newest(); if (/^o\d/.test(String(m.id))) return; const l = m.look || {}; let n;
    if (l.url) { n = line(l.state === 'backed' ? 'backed' : 'unsure', l.why || ''); const p = el('span', '', 'Wikipedia: '), b = button(l.title, () => window.api.lookup('open')); b.className = 'looklink'; b.title = 'Open this page in your browser'; p.append(b); n.append(p); if (l.quote) n.append(el('q', '', l.quote)); n.title = 'Sent to Wikipedia: ' + l.words; msg.append(n); return; }
    if (Array.isArray(m.used) && m.used.length && !l.miss) return; // the line about memories says where it came from
    n = line('none', l.miss ? (l.failed ? 'Wikipedia did not answer. This is from the model’s own knowledge.' : 'Wikipedia did not show it. This is from the model’s own knowledge.') : 'This is from the model’s own knowledge.'); if (l.words) n.title = 'Sent to Wikipedia: ' + l.words;
    if (l.can && !l.offer) { const b = button('Look it up', () => again(n)); b.className = 'lookit'; b.title = 'Sends a few words of your question to Wikipedia and answers again'; n.append(b); } msg.append(n);
    if (l.offer) { const a = el('div', 'lookask'); a.setAttribute('role', 'group'); a.append(el('p', '', 'TorinAI can check facts like this on Wikipedia before it answers. Only a few words of your question go there.')); const r = el('div', 'rowb'), set = async (on) => { await window.api.lookup('set', on); a.remove(); if (on) again(n); }; r.append(button('Look things up', () => set(true)), button('No, thanks', () => set(false))); a.append(r); msg.append(a); }
  };
  const box = document.getElementById('lookon'), take = (s) => { if (s && s.lookup && box) box.checked = s.lookup === 'on'; }; window.api.on('key', take); window.api.getSettings().then(take);
})();
