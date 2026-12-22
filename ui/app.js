// TorinAI's screen logic: the chat box, picture attaching, the answer area, layouts, settings and the key box. No commands, no tools.
// Everything that arrives from the AI is untrusted text and is only ever shown with textContent. The key is typed into a box and sent to the main process; it is never shown again.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const work = new URLSearchParams(location.search).get('layout') === 'work';
const body = document.body, card = $('card');
const cmd = $('cmd'), log = $('log'), settings = $('settings'), statusEl = $('status'), thumbs = $('thumbs');
let stick = true, lastTop = 0; // follow the answer as it grows, unless the person scrolled up to read
let busy = false, pending = null, miniOn = false, hasKey = false, attached = [];

// ---------- answer area ----------
const follow = () => { if (stick) log.scrollTop = log.scrollHeight; };
log.addEventListener('scroll', () => { const t = log.scrollTop; if (log.scrollHeight - t - log.clientHeight < 40) stick = true; else if (t < lastTop) stick = false; lastTop = t; });
function addMsg(text, kind, pics) {
  const el = document.createElement('div'); el.className = 'msg ' + (kind || 'bot');
  if (pics && pics.length) { const box = document.createElement('div'); box.className = 'pics'; for (const p of pics) { const im = document.createElement('img'); im.alt = 'picture you sent'; im.src = p.url; box.appendChild(im); } el.appendChild(box); }
  el.appendChild(document.createTextNode(String(text ?? '')));
  log.appendChild(el); while (log.children.length > 200) log.firstChild.remove();
  if (kind === 'user') stick = true;
  log.style.display = 'flex'; follow(); fit(); return el;
}
function setBusy(b) {
  busy = b; body.classList.toggle('busy', b);
  setStatus(b ? 'working' : 'ready');
  syncSend();
}
function setStatus(s) {
  const word = { ready: 'Ready', working: 'Thinking', approval: 'Needs you' }[s] || 'Ready';
  statusEl.dataset.s = s; statusEl.textContent = word;
}
const syncSend = () => { $('send').disabled = busy || (!cmd.value.trim() && !attached.length); };
function clearLog() { log.textContent = ''; stick = true; if (!work) log.style.display = 'none'; pending = null; fit(); }
function needKey() {
  pending?.remove(); pending = null; setBusy(false); setStatus('approval');
  const el = addMsg('TorinAI needs your API key before it can answer. Add it once in Settings.', 'err');
  const act = document.createElement('span'); act.className = 'act';
  const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Add my key';
  b.onclick = () => { if (work) setView('settings'); else window.api.layout('work', 'settings'); };
  act.appendChild(b); el.appendChild(act);
}
window.api.on('chat', (m) => {
  if (!m || typeof m !== 'object') return;
  if (m.state === 'user') {
    const pics = (Array.isArray(m.images) ? m.images : []).filter((i) => /^[A-Za-z0-9+/]+={0,2}$/.test(i.data)).map((i) => ({ url: 'data:image/' + (i.data.startsWith('/9j/') ? 'jpeg' : i.data.startsWith('R0lG') ? 'gif' : i.data.startsWith('UklG') ? 'webp' : 'png') + ';base64,' + i.data }));
    addMsg(m.text, 'user', pics); pending = addMsg('Thinking…', 'bot pending'); setBusy(true);
  } else if (m.state === 'history') { clearLog(); for (const h of m.items || []) addMsg(h.text, h.kind === 'user' ? 'user' : 'bot'); if (m.busy) { pending = addMsg('Thinking…', 'bot pending'); setBusy(true); } }
  else if (m.state === 'busy') { setBusy(true); }
  else if (m.state === 'answer') { if (!pending) pending = addMsg('', 'bot'); pending.className = 'msg bot'; pending.textContent = m.text; follow(); }
  else if (m.state === 'done') {
    if (pending && m.text) { pending.className = 'msg bot'; pending.textContent = m.text; if (m.cut) pending.textContent += '\n\n[The answer was cut short at the length limit.]'; }
    else if (pending) { pending.remove(); addMsg(m.stopped ? 'Stopped.' : 'No answer came back. Try again.', 'err'); }
    pending = null; setBusy(false); follow();
  } else if (m.state === 'error') {
    pending?.remove(); pending = null; addMsg(m.text || 'Something went wrong.', 'err'); setBusy(false);
    if (m.kind === 'key') setStatus('approval');
  } else if (m.state === 'no-key') { needKey(); }
  else if (m.state === 'fresh') { clearLog(); addMsg('New conversation.', 'fresh'); setBusy(false); }
});

// ---------- pictures: chosen with the button, pasted, or dropped; read here, sent only when the person presses Send ----------
const OK_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
function renderThumbs() {
  thumbs.textContent = '';
  attached.forEach((p, i) => {
    const d = document.createElement('div'); d.className = 'th';
    const im = document.createElement('img'); im.src = p.url; im.alt = 'picture ' + (i + 1);
    const x = document.createElement('button'); x.type = 'button'; x.textContent = '×'; x.title = 'Remove this picture'; x.setAttribute('aria-label', 'Remove picture ' + (i + 1));
    x.onclick = () => { attached.splice(i, 1); renderThumbs(); };
    d.append(im, x); thumbs.appendChild(d);
  });
  thumbs.classList.toggle('on', attached.length > 0); syncSend(); fit();
}
let reading = 0;
function addFiles(files) {
  for (const f of files) {
    if (attached.length + reading >= 4) { addMsg('You can send up to 4 pictures at a time.', 'err'); break; }
    if (!OK_TYPES.includes(f.type)) { addMsg('Only PNG, JPEG, WebP and GIF pictures can be sent.', 'err'); continue; }
    if (f.size > 6 * 1024 * 1024) { addMsg('That picture is bigger than 6 MB.', 'err'); continue; }
    const r = new FileReader(); reading++; r.onloadend = () => { reading--; };
    r.onload = () => { const url = String(r.result); const data = url.slice(url.indexOf(',') + 1); if (attached.length < 4) { attached.push({ url, data }); renderThumbs(); } };
    r.readAsDataURL(f);
  }
}
$('attach').onclick = () => $('pick').click();
$('pick').onchange = () => { addFiles([...$('pick').files]); $('pick').value = ''; };
cmd.addEventListener('paste', (e) => { const fs = [...(e.clipboardData ? e.clipboardData.files : [])].filter((f) => f.type.startsWith('image/')); if (fs.length) { e.preventDefault(); addFiles(fs); } });
document.addEventListener('dragover', (e) => { if ([...(e.dataTransfer ? e.dataTransfer.types : [])].includes('Files')) { e.preventDefault(); body.classList.add('dragover'); } });
document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) body.classList.remove('dragover'); });
document.addEventListener('drop', (e) => { e.preventDefault(); body.classList.remove('dragover'); addFiles([...(e.dataTransfer ? e.dataTransfer.files : [])].filter((f) => f.type.startsWith('image/'))); });

function submit() {
  const v = cmd.value.trim(); if ((!v && !attached.length) || busy) return;
  const sent = attached; attached = []; cmd.value = ''; renderThumbs(); syncSend();
  setStatus('working');
  busy = true; body.classList.add('busy'); syncSend();
  window.api.ask(v, sent);
}
cmd.addEventListener('input', syncSend);
cmd.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submit(); } else if (e.key === 'Escape') { if (busy) window.api.cancel(); else window.api.hide(); } });
$('send').onclick = () => { submit(); cmd.focus(); };
syncSend(); setStatus('ready');
// ---------- sizing of the floating bar ----------
function fit() {
  requestAnimationFrame(() => {
    if (work) return;
    if (body.classList.contains('mini')) { const r = card.getBoundingClientRect(); window.api.size({ w: Math.ceil(r.width) + 6, h: Math.ceil(r.height) + 8 }); }
    else window.api.size({ w: 906, h: body.classList.contains('desk') ? 410 : Math.ceil(card.getBoundingClientRect().height) + 8 }); // the plain looks are only as tall as they need to be
  });
}
function setMini(on) { miniOn = on; body.classList.toggle('mini', on); logoTitle(); fit(); }
const logoTitle = () => { $('logo').title = miniOn ? 'Click to open TorinAI' : 'TorinAI'; };
let moved = false; // a drag of the small logo must not count as a click
$('logo').onclick = () => { if (miniOn && !moved) setMini(false); };
$('logo').addEventListener('keydown', (e) => { if (miniOn && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setMini(false); } });
window.pinMini = () => setMini(true);

// ---------- moving the floating bar by its picture ----------
if (!work) {
  card.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('input, button, select, textarea, #log, #settings, #thumbs, .pop, #bdash')) return;
    window.api.drag('start'); moved = false; const sx = e.screenX, sy = e.screenY;
    const end = (u) => { moved = Math.abs(u.screenX - sx) + Math.abs(u.screenY - sy) > 4; window.api.drag('end'); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); };
    window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  });
}

// ---------- layouts ----------
const goLayout = (name) => window.api.layout(name);
$('expand').onclick = () => goLayout('work');
const openSettings = () => window.api.layout('work', 'settings');
$('gear').onclick = openSettings;
$('stop').onclick = () => { window.api.cancel(); cmd.focus(); };
let setView = () => {}, toggleSide = () => {};
document.addEventListener('keydown', (e) => {
  if (!e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'e') { e.preventDefault(); goLayout(work ? 'compact' : 'work'); }
  else if (k === 'k') { e.preventDefault(); if (work) setView('chat'); cmd.focus(); cmd.select(); }
  else if (k === ',') { e.preventDefault(); if (work) setView('settings'); else openSettings(); }
  else if (k === 'b' && work) { e.preventDefault(); toggleSide(); }
});
if (work) {
  card.classList.add('workcard'); body.classList.add('work', 'nousage'); body.classList.remove('mini'); body.dataset.view = 'chat';
  const make = (id) => { const d = document.createElement('div'); d.id = id; return d; };
  const main = make('main'), view = make('view'), dockBox = make('dock'), rail = make('rail');
  view.append(log, settings);
  dockBox.append(thumbs, $('row'));
  main.append($('head'), view, dockBox);
  rail.classList.add('empty');
  card.append($('side'), main, rail);
  const TITLES = { chat: 'Conversation', settings: 'Settings' };
  setView = (name) => {
    body.dataset.view = name;
    $('head').querySelector('h1').textContent = TITLES[name] || 'Conversation';
    document.querySelectorAll('#side [data-view]').forEach((b) => (b.dataset.view === name ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
    settings.style.display = name === 'settings' ? 'flex' : 'none';
    if (name === 'chat') log.scrollTop = log.scrollHeight;
  };
  document.querySelectorAll('#side [data-view]').forEach((b) => (b.onclick = () => setView(b.dataset.view)));
  let collapsed = false; try { collapsed = localStorage.getItem('torin-side') === '1'; } catch {}
  const applySide = () => { const c = collapsed || window.innerWidth < 760; body.classList.toggle('collapsed', c); $('sidetoggle').setAttribute('aria-expanded', String(!c)); };
  toggleSide = () => { collapsed = !body.classList.contains('collapsed'); try { localStorage.setItem('torin-side', collapsed ? '1' : '0'); } catch {} if (!collapsed && window.innerWidth < 760) body.classList.remove('collapsed'); else applySide(); };
  $('sidetoggle').onclick = toggleSide; window.addEventListener('resize', applySide); applySide();
  $('newconv').onclick = () => { window.api.newChat(); setView('chat'); cmd.focus(); };
  $('compact').onclick = () => goLayout('compact');
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && body.dataset.view !== 'chat') setView('chat'); });
  cmd.placeholder = 'Ask anything…';
  setView('chat'); cmd.focus();
} else {
  settings.style.display = 'none';
}

// ---------- settings ----------
$('theme').onchange = async () => { await window.api.setSettings({ theme: $('theme').value }); };
$('getkey').onclick = () => window.api.openKeyPage();
const keyState = (text, cls) => { const s = $('keystate'); s.textContent = text; s.className = 'note' + (cls ? ' ' + cls : ''); };
function showKey(s) {
  hasKey = !!s.hasKey;
  if (hasKey && statusEl.dataset.s === 'approval') setStatus('ready');
  keyState(hasKey ? 'A key is saved' + (s.encrypted ? ' (encrypted by Windows).' : ' for this session only (Windows encryption is not available).') : 'No key yet. Get a free one, paste it above, then press Check and save.', hasKey ? 'good' : '');
  if (s.model) $('model').value = s.model;
  if (s.myLimit) $('mylimit').value = s.myLimit;
}
$('savekey').onclick = async () => {
  const v = $('keybox').value.trim(); if (!v) return keyState('Paste your key first.', 'bad');
  keyState('Checking with Google…'); $('savekey').disabled = true;
  try { const r = await window.api.saveKey(v); $('keybox').value = ''; if (r.ok) { keyState('Key saved' + (r.saved === 'session' ? ' for this session only.' : ' (encrypted by Windows).') + (r.note ? ' ' + r.note : ''), 'good'); hasKey = true; } else keyState(r.error || 'The key was not saved.', 'bad'); }
  catch { keyState('The key was not saved.', 'bad'); }
  $('savekey').disabled = false;
};
let sure = false;
$('delkey').onclick = async () => {
  const b = $('delkey');
  if (!sure) { sure = true; b.textContent = 'Click again to remove the key'; setTimeout(() => { sure = false; b.textContent = 'Remove saved key'; }, 5000); return; }
  sure = false; b.textContent = 'Remove saved key'; showKey(await window.api.removeKey()); clearLog();
};
$('keybox').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('savekey').click(); } });
$('model').onchange = async () => { const r = await window.api.setSettings({ model: $('model').value }); $('model').value = r.model; };
$('mylimit').onchange = async () => { const r = await window.api.setSettings({ myLimit: Math.max(0, Math.floor(Number($('mylimit').value) || 0)) }); $('mylimit').value = r.myLimit || ''; };
window.api.on('key', showKey);
window.api.on('view', (v) => { if (work && v === 'settings') { setView('settings'); if (!hasKey) setTimeout(() => $('keybox').focus(), 50); } });$('quit').onclick = () => window.api.quit();
window.api.getSettings().then((s) => { $('theme').value = s.theme; window.appVersion = s.version; showKey(s); window.dispatchEvent(new Event('settings')); if (work && !s.hasKey) setView('settings'); }).catch(() => {});
window.api.on('theme', (t) => { body.classList.toggle('light', t === 'light'); body.classList.toggle('desk', t === 'desk'); fit(); });
window.api.on('shown', () => { fit(); requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; }); cmd.focus(); });
fit();
