// "Run a model on this PC" in the key section of Settings. Everything shown comes from the main process and is put on the screen as text only.
// Nothing is installed here. "Set up TorinAI" shows the size first and downloads only after another press; the other buttons open a fixed web page,
// copy a command, or choose a model that is already there.
(() => {
  const box = document.getElementById('localbox'), check = document.getElementById('localcheck'), group = document.getElementById('localmore');
  if (!box || !check) return;
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
  const button = (label, run, cls) => { const b = el('button', label, cls); b.type = 'button'; b.onclick = run; return b; };
  const row = (dl, name, value) => { dl.append(el('dt', name), el('dd', value)); };
  const gb = (n) => (n ? 'about ' + n + ' GB' : 'none');

  function machine(r) {
    const h = r.hardware, dl = el('dl', undefined, 'localfacts');
    row(dl, 'Processor', `${h.cpu} (${h.cores} cores, ${h.threads} threads, ${h.arch})`);
    row(dl, 'Memory', `${h.ram} GB, ${h.ramFree} GB free just now`);
    for (const g of h.gpus) row(dl, 'Graphics', [g.name, g.family, g.vram ? g.vram + ' GB' + (g.free === null ? '' : ', ' + g.free + ' GB free') : '', g.own && g.api ? 'can speed up models (' + g.api + ')' : 'not used for models', g.driver && 'driver ' + g.driver].filter(Boolean).join(', '));
    if (!h.gpus.length) row(dl, 'Graphics', 'no graphics card found');
    if (h.many) row(dl, 'Note', 'More than one graphics card. The figures below count only the largest one.');
    row(dl, 'Free disk', `${h.disk} GB on ${h.drive}`);
    row(dl, 'Windows', h.os);
    row(dl, 'Counted as usable', `${r.usable.vram} GB graphics memory and ${r.usable.ram} GB memory, with room left for Windows and other programs`);
    return dl;
  }

  function steps(r, m) {
    const ol = el('ol', undefined, 'steps');
    for (const t of [
      `Install ${r.runtime.name} for Windows (a separate free program) from its download page, and let it start.`,
      `In ${r.runtime.name}'s settings, set the context length to ${r.context / 1024}k. Without this, long chats are cut off without a word.`,
      `Open Terminal from the Start menu and run:  ${m.pull}  (this downloads ${m.download} GB).`,
      'Come back here and press "Use this model".',
    ]) ol.append(el('li', t));
    return ol;
  }

  // pressed before the download has finished: it looks again every few seconds and switches by itself. Another press, on any card, or a new check ends the wait
  let wanted = 0;
  async function use(m, said, c) {
    const mine = ++wanted, until = Date.now() + 3600000; said.textContent = 'Looking for it on this PC…';
    for (;;) {
      const x = await window.api.local('use', m.id).catch(() => null);
      if (mine !== wanted || !c.isConnected) return;
      if (x && x.ok) { said.textContent = 'Done. TorinAI now answers with this model, on this PC.'; return; }
      said.textContent = x && x.wait && Date.now() < until ? x.error + ' TorinAI is waiting and will switch by itself when the download is there.' : (x && x.error) || 'That did not work.';
      if (!x || !x.wait || Date.now() >= until) return;
      await new Promise((r) => setTimeout(r, 5000));
      if (mine !== wanted || !c.isConnected) return;
    }
  }

  function card(r, m) {
    const c = el('div', undefined, 'localcard'), dl = el('dl', undefined, 'localfacts'), said = el('div', '', 'note');
    said.setAttribute('role', 'status');
    c.append(el('h4', `${m.rank}: ${m.name}`), el('div', m.why, 'note'));
    row(dl, 'Publisher', m.by);
    row(dl, 'Parameters', m.params);
    row(dl, 'Compression', m.quant);
    row(dl, 'File format', m.format);
    row(dl, 'Download', `${m.download} GB. A large download: check your connection and free space.`);
    row(dl, 'Memory used', gb(m.ram));
    row(dl, 'Graphics memory used', gb(m.vram));
    row(dl, 'Speed (estimate)', m.speed);
    row(dl, 'Runs', m.runs);
    row(dl, 'Strengths', m.strengths);
    row(dl, 'Good for', m.good);
    row(dl, 'Weaknesses', m.weak);
    row(dl, 'Pictures', m.pictures ? 'can read them' : 'cannot read them');
    row(dl, 'Works with TorinAI', `yes, through ${r.runtime.name}, which you need as well`);
    row(dl, 'Official page', m.page);
    row(dl, 'Download page', m.get);
    row(dl, 'Model identifier', m.id);
    const buttons = el('div', undefined, 'rowb');
    buttons.append(
      button('Open official page', () => window.api.openKeyPage(`local|${m.id}|page`)),
      button('Open download page', () => window.api.openKeyPage(`local|${m.id}|get`)),
      button('Copy model identifier', async () => { await window.api.local('copy', m.id); said.textContent = 'Copied: ' + m.id; }),
      button('Use this model', () => use(m, said, c), 'on'),
    );
    c.append(dl, steps(r, m), buttons, said);
    return c;
  }

  // ---------- one button ----------
  const go = document.getElementById('setupgo'), sbox = document.getElementById('setupbox'), size = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : Math.max(1, Math.round(n / 1e6)) + ' MB'); let poll = 0, line = null;
  const saySetup = (text, ...buttons) => { sbox.textContent = ''; line = el('div', text, 'note'); sbox.append(line); if (buttons.length) { const r = el('div', undefined, 'rowb'); r.append(...buttons); sbox.append(r); } };
  async function lookSetup() {
    const mine = ++poll; saySetup('Looking at this PC…'); const p = await window.api.local('setup-look').catch(() => null); if (mine !== poll) return;
    if (!p || p.error) return saySetup((p && p.error) || 'This PC could not be checked. Try again.');
    if (!p.program) { saySetup('One free program comes first: ' + p.runtime + ', which runs the model. Install it from its own page. TorinAI sees by itself when it is ready.', button('Open its download page', () => window.api.openKeyPage('local|runtime'), 'on')); setTimeout(async () => { while (mine === poll && sbox.isConnected) { const q = await window.api.local('setup-look').catch(() => null); if (mine !== poll) return; if (q && q.program) return lookSetup(); await new Promise((r) => setTimeout(r, 5000)); } }, 5000); return; }
    const start = async () => { go.disabled = true; saySetup('Starting…', button('Stop', () => window.api.local('setup-stop'))); const r = await window.api.local('setup-start', p.id).catch(() => null); go.disabled = false; if (r && r.ok) return saySetup('Ready. Press the phone button and say: open Calculator.'); if (r && r.runtime) return saySetup(r.error + ' Microsoft gives it away. Get it, open the file, then press Try again. What was already downloaded is kept.', button('Get it from Microsoft', () => window.api.openKeyPage('local|windows'), 'on'), button('Try again', lookSetup)); saySetup((r && r.error) || 'That did not work.', button('Try again', lookSetup)); };
    if (!p.need.length) return start();
    saySetup('This needs ' + size(p.bytes) + ' (' + p.need.map((n) => ({ model: 'the model ' + p.name, speech: 'understanding speech', voice: 'a natural voice' })[n.what] + ', ' + size(n.bytes)).join('; ') + '). It is free and stays on this PC.', button('Download ' + size(p.bytes), start, 'on'), button('Not now', () => { poll++; sbox.textContent = ''; }));
  }
  // ---------- faster writing ----------
  const fbox = document.getElementById('fastbox'); let fline = null;
  const sayFast = (text, ...buttons) => { fbox.textContent = ''; fline = el('div', text, 'note'); fbox.append(fline); if (buttons.length) { const r = el('div', undefined, 'rowb'); r.append(...buttons); fbox.append(r); } };
  async function lookFast() {
    const f = await window.api.local('fast-look').catch(() => null); if (!f || (!f.can && !f.on)) { fbox.textContent = ''; return; }
    if (f.on) return sayFast(f.can && f.made ? 'Faster writing is on. If it ever fails, the model answers the usual way.' : 'Faster writing is on, but something it needs is missing, so the model answers the usual way.', button('Turn off faster writing', async () => { sayFast('Turning off…'); const r = await window.api.local('fast-off').catch(() => null); if (r && r.error) sayFast(r.error); else lookFast(); }));
    const start = async () => { sayFast('Starting…', button('Stop', () => window.api.local('fast-stop'))); const r = await window.api.local('fast-on').catch(() => null); if (r && r.ok) return lookFast(); sayFast((r && r.error) || 'That did not work.', button('Try again', lookFast)); };
    sayFast('Faster writing: long answers come about a quarter sooner, short ones about the same. ' + (f.made ? 'Its file is already here.' : 'It downloads ' + size(f.bytes) + ' and takes ' + size(f.disk) + ' on this drive.'), button('Turn on faster writing', start));
  }
  group.addEventListener('toggle', () => { if (group.open && !fbox.contains(document.activeElement)) lookFast(); });
  go.onclick = lookSetup; window.api.on('setup', (x) => { if (x.fast) { if (fline) fline.textContent = x.text + (x.total ? ' ' + size(x.done) + ' of ' + size(x.total) : '…'); return; } if (line) line.textContent = x.text + (x.text === 'Downloading' ? ' ' + size(x.done) + ' of ' + size(x.total) + ' (' + Math.min(99, Math.floor(100 * x.done / x.total)) + '%)' : ' everything…'); });

  check.onclick = async () => {
    check.disabled = true; box.textContent = 'Looking at this PC…';
    const r = await window.api.local('check').catch(() => null);
    check.disabled = false; box.textContent = '';
    if (!r || !r.ok) { box.append(el('div', (r && r.error) || 'This PC could not be checked.', 'note')); return; }
    box.append(machine(r));
    if (!r.models.length) box.append(el('div', 'This PC does not have enough free memory or disk space for any model in the list. An online key is the better choice here.', 'note'));
    else if (r.models.length < 3) box.append(el('div', `Only ${r.models.length} of the models in the list are worth suggesting for this PC.`, 'note'));
    for (const m of r.models) box.append(card(r, m));
    const last = el('div', undefined, 'rowb');
    last.append(button(`Open ${r.runtime.name} download page`, () => window.api.openKeyPage('local|runtime')));
    box.append(last, el('div', `The list of models was checked on ${r.checked}; newer ones may exist. Speeds and memory are worked out from this PC's figures, not measured.`, 'note'));
  };

  // from the welcome card: open this part of Settings, also when the click was in the floating bar
  const show = () => { try { localStorage.removeItem('torin-local'); } catch {} group.open = true; document.getElementById('keygrp').open = true; setTimeout(() => group.scrollIntoView({ block: 'start' }), 80); };
  window.openLocal = () => { if (document.body.classList.contains('work')) show(); else try { localStorage.setItem('torin-local', String(Date.now())); } catch {} };
  const waiting = () => { let at = 0; try { at = Number(localStorage.getItem('torin-local')); } catch {} if (Date.now() - at < 10000) show(); };
  window.api.on('view', (v) => { if (v === 'settings') waiting(); });
  // a full window that was only just made may have been told before this script was there
  if (document.body.classList.contains('work')) window.addEventListener('load', waiting, { once: true });
})();
