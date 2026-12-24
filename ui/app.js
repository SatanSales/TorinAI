// TorinAI's screen logic: the chat box, picture attaching, the answer area, layouts, settings and the key box. No commands, no tools.
// Everything that arrives from the AI is untrusted text and is only ever shown as text (see format.js). The key is typed into a box and sent to the main process; it is never shown again.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const work = new URLSearchParams(location.search).get('layout') === 'work';
const body = document.body, card = $('card');
const cmd = $('cmd'), log = $('log'), settings = $('settings'), statusEl = $('status'), thumbs = $('thumbs');
let stick = true, lastTop = 0; // follow the answer as it grows, unless the person scrolled up to read
let busy = false, pending = null, miniOn = false, hasKey = false, ready = false, attached = [];

// ---------- answer area ----------
const follow = () => { if (stick) log.scrollTop = log.scrollHeight; };
// the wheel moves the page smoothly in small steps; words that arrive during the first step must not pull it back down
let wheelUp = 0; log.addEventListener('wheel', (e) => { if (e.deltaY < 0 && log.scrollTop > 0) { wheelUp = Date.now(); stick = false; } else if (e.deltaY > 0) wheelUp = 0; }, { passive: true });
log.addEventListener('scroll', () => { const t = log.scrollTop, left = log.scrollHeight - t - log.clientHeight; if (left < 2 && Date.now() - wheelUp > 400) stick = true; else if (t < lastTop) stick = false; else if (left < 40) stick = true; lastTop = t; });
function addMsg(text, kind, pics) {
  const el = document.createElement('div'); el.className = 'msg ' + (kind || 'bot');
  if (pics && pics.length) { const box = document.createElement('div'); box.className = 'pics'; for (const p of pics) { const im = document.createElement('img'); im.alt = 'picture you sent'; im.src = p.url; box.appendChild(im); } el.appendChild(box); }
  if (el.classList.contains('bot')) setAnswer(el, String(text ?? '')); else el.appendChild(document.createTextNode(String(text ?? '')));
  log.appendChild(el); while (log.children.length > 200) log.firstChild.remove();
  if (kind === 'user') stick = true; 
  log.style.display = 'flex'; welcome(); follow(); fit(); return el;
}
// an answer: its words are kept as they came (for Copy) and shown neatly
function setAnswer(el, text) { el.raw = text; if (!el.md) { el.md = document.createElement('div'); el.md.className = 'md'; el.prepend(el.md); } window.formatInto(el.md, text); }
let drawing = false; // while it streams, redraw at most once per frame
function answerSoon(el, text) { el.raw = text; if (drawing) return; drawing = true; setTimeout(() => { drawing = false; if (el === pending) { setAnswer(el, el.raw); follow(); } }, 40); }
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
function clearLog() { log.textContent = ''; stick = true; if (!work) log.style.display = 'none'; pending = null; settled(); welcome(); fit(); }
// small buttons under a message
function actions(el, list) {
  const act = document.createElement('span'); act.className = 'act';
  for (const [label, run, title] of list) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (title) b.title = title; b.onclick = () => run(b); act.appendChild(b); }
  el.appendChild(act); follow();
}
function copyPlain(text, b) {
  let ok = false; const put = (e) => { e.preventDefault(); e.clipboardData.setData('text/plain', text); ok = true; };
  document.addEventListener('copy', put, { once: true }); document.execCommand('copy'); document.removeEventListener('copy', put);
  b.textContent = ok ? 'Copied' : 'Could not copy'; setTimeout(() => { b.textContent = 'Copy'; }, 1500);
}
const answerButtons = (el) => actions(el, [['Copy', (b) => copyPlain(el.raw, b), 'Copy this answer'], ['Read aloud', (b) => window.readAloud(el.md.innerText.replace(/^Copy$/gm, ''), b), 'Read this answer aloud']]);
const goSettings = () => { if (work) setView('settings'); else window.api.layout('work', 'settings'); };
// Settings opens with its sections closed; from a message about a key, that one is open
const goKeys = () => { if (work) { $('keygrp').open = true; setView('settings'); } else window.api.layout('work', 'keys'); };
let lastSent = null; // so "Try again" can send the same thing
function retry(b) { if (busy || !lastSent) return; b?.closest('.act')?.remove(); setBusy(true); window.api.ask(lastSent.text, lastSent.pics, true); }
function otherKey(b) { if (busy || !lastSent) return; window.api.useBackup(); retry(b); }
function lighter(b) { if (busy || !lastSent) return; window.api.useBackup('model'); retry(b); }
// a question that has no answer yet: it can be sent as it is, or, without a key, after one is added
let waiting = null;
function unanswered(el) { waiting = el; el.querySelector('.act')?.remove(); el.firstChild.textContent = hasKey ? 'Your question is still here, without an answer.' : 'TorinAI needs your API key before it can answer. Add it once in Settings. Your question stays here.'; actions(el, [hasKey ? ['Send it now', retry] : ['Add my key', goKeys]]); }
function settled() { waiting?.remove(); waiting = null; $('startchat').textContent = START; }
const START = $('startchat').textContent;

// ---------- the first thing you see: how to start ----------
const EXAMPLES = [
  ['Explain something simply', 'Explain this to me simply: ', 'M4 5.5c3-1 6-.6 8 1 2-1.600 5-2 8-1v13c-3-1-6-.6-8 1-2-1.600-5-2-8-1zM12 6.500v13'],
  ['Help me write a message', 'Help me write a friendly message to ', 'M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19zM13.500 7l3.500 3.500'],
  ['Remind me at 5', 'Remind me at 5 to ', 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l3 2'],
  ['Ask about a picture', null, 'M4 5h16v14H4zM4 16l4.500-4.500 4 4L15 13l5 4.500M15.500 9h.01']
];
// opening things works only when the person allowed it, so only then it is the first example
const OPENS = ['Open Spotify and Notepad', 'Open Spotify and Notepad', 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6'], canOpen = () => !!window.agent?.state?.tools.some((t) => t.id === 'open' && t.on);
const picture = (d) => { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.appendChild(p); return s; };
// a starter puts its first words in the box; the one about a picture opens the picture chooser
function startWith(start) { if (start === null) { $('attach').click(); return; } cmd.value = start; cmd.dispatchEvent(new Event('input')); cmd.focus(); cmd.setSelectionRange(start.length, start.length); }
function welcome() {
  const w = $('welcome'); w.textContent = '';
  const show = ready && ![...log.children].some((m) => !m.classList.contains('fresh')) && (!work || body.dataset.view === 'chat');
  w.hidden = !show; body.classList.toggle('welcoming', show); if (!show) return;
  const h = document.createElement('h2'), p = document.createElement('p'); w.append(h, p);
  // size and scale of the letters: the biggest that fit on one line (a letter is 8, 7 or 6 pixels wide, times the scale)
  const title = (t) => { const draw = (w) => { if (!work || !window.pixels || !body.classList.contains('desk')) return void (h.textContent = t); const [size, scale] = [[14, 3, 8], [12, 3, 7], [14, 2, 8], [12, 2, 7]].find(([, s, n]) => t.length * n * s <= w) || [11, 2]; window.pixels(h, t, { size, scale, lines: 2, center: true, weight: 600 }); }; window.welcomeTitle = draw; draw(h.clientWidth || 504); };
  const add = (label, run, cls, pic) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (pic) b.prepend(picture(pic)); if (cls) b.className = cls; b.onclick = run; w.appendChild(b); };
  if (!hasKey) { title('Welcome'); p.textContent = 'TorinAI needs a free key before it can answer (about a minute), or a model that runs on this PC (more private, but a large download). Which one?'; add('Free online key', goKeys, 'on'); add('Run on this PC', () => { window.openLocal?.(); goSettings(); }); window.fitWelcome?.(true); return; }
  title('What can I help with?'); p.textContent = work ? 'Type below, or start with one of these.' : 'Type above, or start with one of these.';
  for (const [label, start, pic] of canOpen() ? [OPENS, ...EXAMPLES.slice(1)] : EXAMPLES) add(label, () => startWith(start), '', pic);
  window.fitWelcome?.(true);
}
function needKey() {
  pending?.remove(); pending = null; setBusy(false); setStatus('approval');
  unanswered(addMsg('-', 'err'));
}
window.api.on('chat', (m) => {
  if (!m || typeof m !== 'object') return;
  if (!['update', 'busy', 'user'].includes(m.state)) for (const el of log.querySelectorAll('.msg.update')) if (/-wait$/.test(el.dataset.at)) el.remove(); // a note about waiting ends with the waiting
  if (m.state === 'user') {
    settled(); outbox = null;
    const pics = (Array.isArray(m.images) ? m.images : []).filter((i) => /^[A-Za-z0-9+/]+={0,2}$/.test(i.data)).map((i) => asPicture(i.data));
    lastSent = { text: pics.length && m.text === '(picture)' ? '' : m.text, pics: m.images || [] };
    addMsg(m.text, 'user', pics); pending = addMsg('Thinking…', 'bot pending'); setBusy(true);
  } else if (m.state === 'redo') { const l = [...log.children], i = l.findLastIndex((x) => x.classList.contains('user')); if (i >= 0) for (const x of l.slice(i)) x.classList.add('was'); // the newest question is answered anew; the old answer waits, hidden, until the new one is there
  } else if (m.state === 'undo') { const l = [...log.children], i = l.findLastIndex((x) => x.classList.contains('was')); for (const x of l.slice(i + 1)) x.remove(); for (const x of l) x.classList.remove('was'); pending = null; setBusy(false); addMsg(m.text + ' Your first answer is still here.', 'err'); follow();
  } else if (m.state === 'history') { clearLog(); setBusy(false); for (const h of m.items || []) { const el = addMsg(h.text, h.kind === 'user' ? 'user' : 'bot'); if (h.kind !== 'user') answerButtons(el); } if (m.busy) { pending = addMsg('Thinking…', 'bot pending'); setBusy(true); }
    const l = (m.items || []).at(-1); if (l && l.kind === 'user') { lastSent = { text: l.text === '(picture)' ? '' : l.text, pics: [] }; if (!m.busy) unanswered(addMsg('-', 'update')); } }
  else if (m.state === 'refused') { // it was not sent: back into the box with it, whole
    if (outbox) { putBack(outbox); outbox = null; } addMsg(m.text, 'err'); if (m.most) current.most = m.most; if (m.idle) setBusy(false); }
  else if (m.state === 'busy') { setBusy(true); }
  else if (m.state === 'update') { // a short note on what is being done, above the answer; it is not kept with the chat
    const at = m.id + '-' + m.block; let el = [...log.querySelectorAll('.msg.update')].find((x) => x.dataset.at === at);
    if (!el) { el = addMsg('', 'update'); el.dataset.at = at; if (pending) log.insertBefore(el, pending); }
    el.textContent = m.text; follow();
  } else if (m.state === 'answer') { if (!pending) pending = addMsg('', 'bot'); pending.className = 'msg bot'; answerSoon(pending, m.text); }
  else if (m.state === 'done') {
    if (pending && m.text) { pending.className = 'msg bot'; setAnswer(pending, m.text + (m.cut ? '\n\n[The answer was cut short at the length limit.]' : m.lost ? '\n\n[The connection was lost before the answer was finished. Say "go on" to get the rest.]' : '')); }
    else if (pending) { pending.remove(); addMsg(m.stopped ? 'Stopped.' : 'No answer came back. Try again.', 'err'); }
    if (pending && m.text) { answerButtons(pending); if (m.level) window.levelLine(pending, m.level); window.sourceLine(pending, m); if (Array.isArray(m.used) && m.used.length) window.usedLine(pending, m.used); }
    for (const x of log.querySelectorAll('.was')) x.remove(); pending = null; setBusy(false); follow();
  } else if (m.state === 'error') {
    pending?.remove(); pending = null; const el = addMsg(m.text || 'Something went wrong.', 'err'); setBusy(false);
    const fix = ['key', 'credit', 'model'].includes(m.kind);
    const list = fix ? [['Open Settings', goKeys]] : lastSent && m.kind && m.kind !== 'bad' && !m.daily ? [['Try again', retry]] : [];
    if (m.lighter && lastSent) list.unshift(['Try a lighter model', lighter, 'Send this again with another model of the same service, and keep using that one. You can change it back in Settings.']);
    if (m.backup && lastSent) list.unshift([m.backup === 'paid' ? 'Use my other key (paid)' : 'Use my other key', otherKey, 'Send this again with your other saved key, and keep using that one']);
    if (list.length) actions(el, list);
    if (m.kind === 'key') setStatus('approval');
  } else if (m.state === 'moved') { const el = addMsg(m.pc ? 'Your service could not answer just now, so the model on this PC is answering. It knows less.' : 'Your key could not answer, so another saved key is answering.', 'update'); if (pending) log.insertBefore(el, pending); }
  else if (m.state === 'aside') { pending?.remove(); pending = null; setBusy(false); } // answered by TorinAI itself
  else if (m.state === 'no-key') { needKey(); }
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
let reading = 0, sendSoon = false; const wasRead = () => { reading--; if (!reading && sendSoon) { sendSoon = false; setTimeout(submit, 0); } };
function addFiles(files) {
  for (const f of files) {
    if (attached.length + reading >= 4) { addMsg('You can send up to 4 pictures at a time.', 'err'); break; }
    if (!f.type.startsWith('image/') || f.type === 'image/svg+xml') { addMsg('Only PNG, JPEG, WebP and GIF pictures can be sent.', 'err'); continue; }
    reading++;
    readPicture(f).then((p) => { if (attached.length < 4) { attached.push(p); renderThumbs(); } wasRead(); })
      .catch(() => { sendSoon = false; reading--; addMsg('That picture could not be opened. Try a PNG or JPEG.', 'err'); });
  }
}
const asUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
async function readPicture(f) {
  let blob = f;
  if (!OK_TYPES.includes(f.type) || f.size > 3 * 1024 * 1024) { // phone photos are far bigger than needed
    const img = await createImageBitmap(f), k = Math.min(1, 2048 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); img.close();
    blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('empty'))), 'image/jpeg', .88));
  }
  const url = await asUrl(blob); return { url, data: url.slice(url.indexOf(',') + 1) };
}
$('attach').onclick = () => $('pick').click();
$('pick').onchange = () => { addFiles([...$('pick').files]); $('pick').value = ''; };
// the chat reads pictures only. Anything else is not dropped without a word: Tasks can read documents
function taken(files) {
  const pics = files.filter((f) => f.type.startsWith('image/')), rest = files.filter((f) => !f.type.startsWith('image/')); if (pics.length) addFiles(pics); if (!rest.length) return;
  const doc = rest.some((f) => /\.(txt|md|csv|json|xml|html|log|docx|pdf)$/i.test(f.name)), one = rest.length === 1 ? '"' + rest[0].name.slice(0, 80) + '"' : 'These files';
  const el = addMsg(doc ? one + ' cannot go into the chat, which takes only pictures. Tasks can read documents: press "Add documents" there and choose it.' : one + ' cannot be used here. The chat takes pictures, and Tasks can read documents such as PDF, Word and text files.', 'err');
  if (doc) actions(el, [['Open Tasks', () => { if (work) setView('tasks'); else window.api.layout('work', 'tasks'); }]]);
}
cmd.addEventListener('paste', (e) => { const fs = [...(e.clipboardData ? e.clipboardData.files : [])]; if (fs.length && (fs.some((f) => f.type.startsWith('image/')) || !e.clipboardData.getData('text/plain'))) { e.preventDefault(); taken(fs); } });
document.addEventListener('dragover', (e) => { if ([...(e.dataTransfer ? e.dataTransfer.types : [])].includes('Files')) { e.preventDefault(); body.classList.add('dragover'); } });
document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) body.classList.remove('dragover'); });
document.addEventListener('drop', (e) => { e.preventDefault(); body.classList.remove('dragover'); taken([...(e.dataTransfer ? e.dataTransfer.files : [])]); });

let outbox = null; // what was just sent, until the app has taken it
const asPicture = (data) => ({ data, url: 'data:image/' + (data.startsWith('/9j/') ? 'jpeg' : data.startsWith('R0lG') ? 'gif' : data.startsWith('UklG') ? 'webp' : 'png') + ';base64,' + data });
function putBack(d) { cmd.value = [d.text, cmd.value].filter((x) => x.trim()).join('\n\n'); attached = [...d.pics, ...attached].slice(0, 4); renderThumbs(); syncSend(); cmd.dispatchEvent(new Event('input')); }
// what is typed but not sent moves along when the person goes from the bar to the full window or back: no words means hand it over
window.api.on('draft', (d) => {
  if (d) return putBack({ text: String(d.text || ''), pics: (d.images || []).filter((i) => /^[A-Za-z0-9+/]+={0,2}$/.test(i.data)).map((i) => asPicture(i.data)) });
  if (!cmd.value.trim() && !attached.length) return; window.api.draft(cmd.value, attached); cmd.value = ''; attached = []; renderThumbs(); cmd.dispatchEvent(new Event('input'));
});
function submit() {
  if (reading && !busy) { sendSoon = true; return; } // a picture is still being read: the question goes off together with it
  const v = cmd.value.trim(); if ((!v && !attached.length) || busy) return;
  if (current.most && v.length > current.most) return void addMsg('That is ' + v.length.toLocaleString('en-US') + ' letters, and one message to this model can hold ' + current.most.toLocaleString('en-US') + '. Nothing was sent. Shorten it, or send it in parts.', 'err');
  const sent = attached; outbox = { text: v, pics: sent }; attached = []; cmd.value = ''; renderThumbs(); syncSend();
  setStatus('working');
  busy = true; body.classList.add('busy'); syncSend();
  grow();
  window.api.ask(v, sent);
}
// the box grows with what you type (the floating bar keeps one line in its fixed layout)
function grow() { if (!work) return; cmd.style.height = ''; if (cmd.scrollHeight > cmd.clientHeight + 2) cmd.style.height = Math.min(cmd.scrollHeight, 160) + 'px'; }
cmd.addEventListener('input', () => { syncSend(); grow(); });
cmd.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } else if (e.key === 'Escape') { if (busy) window.api.cancel(); else window.api.hide(); } });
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
window.refit = (h) => { if (work) return; if (h) window.api.size({ w: 906, h: Math.min(900, Math.max(h, window.innerHeight)) }); else fit(); };
function setMini(on) { miniOn = on; body.classList.toggle('mini', on); logoTitle(); fit(); }
const logoTitle = () => { $('logo').title = miniOn ? 'Click to open TorinAI' : 'TorinAI'; };
let moved = false; // a drag of the small logo must not count as a click
$('logo').onclick = () => { if (miniOn && !moved && !body.classList.contains('oncall')) setMini(false); };
$('logo').addEventListener('keydown', (e) => { if (miniOn && !body.classList.contains('oncall') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setMini(false); } });
window.pinMini = () => setMini(true);

// ---------- moving the floating bar by its picture ----------
if (!work) {
  card.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('input, button, select, textarea, #log, #settings, #thumbs, .pop, #sam')) return;
    window.api.drag('start'); moved = false; const sx = e.screenX, sy = e.screenY;
    const end = (u) => { moved = Math.abs(u.screenX - sx) + Math.abs(u.screenY - sy) > 4; window.api.drag('end'); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); };
    window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  });
}

// ---------- layouts ----------
const goLayout = (name) => window.api.layout(name);
$('expand').onclick = () => goLayout('work');
$('gear').onclick = goSettings;
$('stop').onclick = () => { window.api.cancel(); cmd.focus(); };
let setView = () => {}, shutDrawer = () => {}, toggleSide = () => {}, applySide = () => {};
document.addEventListener('keydown', (e) => {
  if (!e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'e') { e.preventDefault(); goLayout(work ? 'compact' : 'work'); }
  else if (k === 'k') { e.preventDefault(); if (work) setView('chat'); cmd.focus(); cmd.select(); }
  else if (k === ',') { e.preventDefault(); goSettings(); }
  else if (k === 'b' && work) { e.preventDefault(); toggleSide(); }
});
if (work) {
  card.classList.add('workcard'); body.classList.add('work', 'nousage'); body.classList.remove('mini'); body.dataset.view = 'chat';
  const make = (id) => { const d = document.createElement('div'); d.id = id; return d; };
  const main = make('main'), view = make('view'), dockBox = make('dock'), rail = make('rail');
  view.append($('welcome'), log, settings);
  dockBox.append(thumbs, $('row'));
  main.append($('head'), view, dockBox);
  rail.classList.add('empty');
  card.append($('side'), main, rail);
  const TITLES = { chat: 'Conversation', settings: 'Settings', utils: 'Utilities', tasks: 'Tasks', security: 'Security and Permissions', memory: 'Memory', planner: 'Planner', skills: 'Skills' };
  setView = (name) => {
    body.dataset.view = name; shutDrawer(); applySide();
    $('head').querySelector('h1').textContent = TITLES[name] || 'Conversation';
    document.querySelectorAll('#side [data-view]').forEach((b) => (b.dataset.view === name ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
    // folded, the page is marked on More; open, its own line shows under More even while the rest is closed
    $('morebtn').classList.toggle('here', !!$('morenavs').querySelector('[data-view="' + name + '"]'));
    settings.style.display = name === 'settings' ? 'flex' : 'none';
    welcome(); if (name === 'chat') log.scrollTop = log.scrollHeight; else if (name === 'settings') loadModels();
    if (window.drawUtilities) window.drawUtilities(); if (window.drawAgent) window.drawAgent(); if (window.drawMemory) window.drawMemory(); if (window.drawPlanner) window.drawPlanner(); if (window.drawSkills) window.drawSkills();
  };
  document.querySelectorAll('#side [data-view]').forEach((b) => (b.onclick = () => { if (b.dataset.view === 'utils') window.drawUtilities(true); setView(b.dataset.view); }));
  // ---------- the side bar: the pages used most, the others under More, which opens in place and stays as it was left. Folded, it is a slim
  // strip of icons in the same place and order, and the conversation gets the room. There, and in a narrow window, More opens a small menu ----------
  const kept = (k) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } }, keepIt = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch {} };
  const more = $('morebtn'), extra = $('morenavs'), menu = document.createElement('div'); menu.id = 'moremenu'; menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'More'); menu.hidden = true; card.append(menu);
  let collapsed = kept('torin-side'), spread = kept('torin-more'), drawer = false;
  const closeMore = (back) => { if (menu.hidden) return; menu.hidden = true; more.setAttribute('aria-expanded', 'false'); if (back) more.focus(); };
  const folded2 = () => body.classList.contains('collapsed');
  more.onclick = () => {
    if (!folded2()) { spread = !spread; keepIt('torin-more', spread); return applySide(); }
    if (!menu.hidden) return closeMore(true); menu.textContent = '';
    for (const from of extra.querySelectorAll('button')) {
      if (from.style.display === 'none' || from.hidden || (from.id === 'audiobtn' && window.innerWidth < 860)) continue; const b = document.createElement('button'), pressed = window.innerWidth >= 860 && from.getAttribute('aria-pressed'); b.type = 'button'; b.dataset.go = from.dataset.view || from.id; b.setAttribute('role', pressed ? 'menuitemcheckbox' : 'menuitem'); if (pressed) b.setAttribute('aria-checked', pressed); b.append(from.querySelector('svg').cloneNode(true), from.querySelector('.t').textContent);
      if (from.getAttribute('aria-current')) b.setAttribute('aria-current', 'page'); b.onclick = () => { closeMore(); from.click(); }; menu.append(b);
    }
    const low = window.innerWidth < 760, at = more.getBoundingClientRect(); if (low && saved.list.length) { const b = document.createElement('button'); b.type = 'button'; b.dataset.go = 'chats'; b.setAttribute('role', 'menuitem'); b.append(document.querySelector('#side [data-view="chat"] svg').cloneNode(true), 'Earlier chats'); b.onclick = () => { closeMore(); toggleSide(); }; menu.prepend(b); } menu.style.right = low ? '' : 'auto'; menu.style.left = low ? '' : at.right + 12 + 'px'; menu.style.bottom = low ? '' : 'auto'; menu.hidden = false; menu.style.top = low ? '' : Math.max(8, Math.min(at.top - 8, window.innerHeight - menu.offsetHeight - 8)) + 'px';
    more.setAttribute('aria-expanded', 'true'); menu.firstChild.focus();
  };
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#moremenu, #morebtn')) closeMore(); });
  document.addEventListener('keydown', (e) => {
    if (menu.hidden) return; if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); return closeMore(true); }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!step) return; e.preventDefault(); const l = [...menu.children]; l[(l.indexOf(document.activeElement) + step + l.length) % l.length].focus();
  }, true);
  applySide = () => {
    const small = window.innerWidth < 760; if (!small) drawer = false; const narrow = small && !drawer, c = narrow || (collapsed && !small), open = spread && !c; closeMore(); body.classList.toggle('drawer', drawer);
    body.classList.toggle('collapsed', c); body.classList.toggle('narrow', narrow);
    extra.classList.toggle('open', open); more.setAttribute('aria-expanded', String(open)); for (const b of [$('sidetoggle'), $('tburger')]) if (b) b.setAttribute('aria-expanded', String(!c));
  };
  // a narrow window has no room beside the conversation: there the whole bar, with the chats, slides over it until something is chosen
  shutDrawer = () => { if (!drawer) return false; drawer = false; applySide(); return true; };
  document.addEventListener('pointerdown', (e) => { if (drawer && !e.target.closest('#side, #tburger')) shutDrawer(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drawer) { e.preventDefault(); e.stopImmediatePropagation(); shutDrawer(); cmd.focus(); } }, true);
  toggleSide = () => { if (window.innerWidth < 760) { drawer = !drawer; applySide(); if (drawer) ($('chatlist').querySelector('.copen') || $('newconv')).focus(); return; } collapsed = !collapsed; keepIt('torin-side', collapsed); applySide(); };
  $('sidetoggle').onclick = toggleSide; window.addEventListener('resize', applySide); window.addEventListener('looked', applySide); applySide();
  $('newconv').onclick = () => { window.api.newChat(); setView('chat'); cmd.focus(); };
  // ---------- saved chats ----------
  const box = $('convs'), find = document.createElement('input'), items = document.createElement('div'); find.type = 'search'; find.id = 'findchat'; find.placeholder = 'Find a chat'; find.setAttribute('aria-label', 'Find a chat'); items.id = 'chatlist'; box.append(find, items);
  let saved = { list: [] };
  const when = (t) => { const d = new Date(t), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 7 ? 'This week' : d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }); };
  function drawChats() {
    const q = find.value.trim().toLowerCase(), hits = saved.list.filter((c) => !q || c.title.toLowerCase().includes(q) || c.find.includes(q)); let day = '';
    box.hidden = !saved.list.length && !saved.newer; find.hidden = saved.list.length < 2 && !q; items.textContent = '';
    const tell = (t) => { const n = document.createElement('div'); n.className = 'note'; n.setAttribute('role', 'status'); n.textContent = t; items.appendChild(n); };
    if (saved.newer) tell('Some of your saved data was written by a newer TorinAI. It is safe, but this version cannot open it and saves nothing there. Install the newer version again.');
    if (saved.near && !q) tell(saved.near >= 500 ? '500 chats are saved, which is the most. Each new one now removes the oldest. Delete some to keep the rest.' : saved.near + ' of 500 chats are saved. After that, each new one removes the oldest.');
    for (const c of hits) {
      const w = when(c.at); if (w !== day) { day = w; const h = document.createElement('h5'); h.textContent = w; items.appendChild(h); }
      const r = document.createElement('div'), b = document.createElement('button'), s = document.createElement('span'), x = document.createElement('button'); r.className = 'chatrow'; b.type = x.type = 'button'; b.className = 'copen'; s.textContent = c.title; b.title = c.title; b.appendChild(s);
      if (c.id === saved.current) b.setAttribute('aria-current', 'true');
      b.onclick = () => { window.api.openChat(c.id); setView('chat'); cmd.focus(); };
      x.className = 'cdel'; x.textContent = '×'; x.title = 'Delete this chat'; x.setAttribute('aria-label', 'Delete chat: ' + c.title);
      x.onclick = () => { if (x.textContent === '×') { x.textContent = 'Delete?'; r.classList.add('sure'); setTimeout(() => { x.textContent = '×'; r.classList.remove('sure'); }, 4000); } else window.api.deleteChat(c.id); };
      r.append(b, x); items.appendChild(r);
    }
    if (!hits.length && q) { const n = document.createElement('div'); n.className = 'note'; n.textContent = 'No chat has those words.'; items.appendChild(n); }
  }
  find.oninput = drawChats; const gotChats = (c) => { saved = c; drawChats(); }; window.api.on('chats', gotChats); window.api.getChats().then(gotChats).catch(() => {});
  $('compact').onclick = () => goLayout('compact');
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && body.dataset.view !== 'chat') setView('chat'); });
  cmd.placeholder = 'Ask anything…';
  setView('chat'); cmd.focus();
} else {
  settings.style.display = 'none';
}

// ---------- settings ----------
$('theme').onchange = async () => { await window.api.setSettings({ theme: $('theme').value }); };
$('getkey').onclick = () => window.api.openKeyPage('gemini');
let services = [], current = {};
const keyState = (text, cls) => { const s = $('keystate'); s.textContent = text; s.className = 'note' + (cls ? ' ' + cls : ''); };
const option = (sel, value, text) => { const o = document.createElement('option'); o.value = value; o.textContent = text; sel.appendChild(o); };
const nameOf = (id) => (current.saved || []).concat(services).find((s) => s.id === id)?.name || 'the service';
let folded = null;
function showKey(s) {
  // once something answers, the steps to add a key fold away; they open again when a key is missing or was lost. In between the person decides
  const done = !!s.hasKey && !(s.locked && s.locked.length); if (done !== folded) { folded = done; $('keysteps').open = !done; $('keysteps').firstElementChild.textContent = s.hasKey ? 'Add another key' : 'Add a key'; }
  current = s; hasKey = !!s.hasKey; if (!ready) $('keygrp').open = !done; else if (!done) $('keygrp').open = true; ready = true; applySide();
  // without a key nothing can answer yet: what needs one is not offered
  body.classList.toggle('nokey', !hasKey); for (const id of ['backupmore', 'spentmore', 'measuremore']) $(id).hidden = !hasKey; $('searchmore').hidden = !hasKey && !s.search;
  if (hasKey && statusEl.dataset.s === 'approval') setStatus('ready');
  $('delkey').textContent = s.chosen === 'local' ? 'Stop using the model on this PC' : 'Remove saved key';
  keyState(hasKey ? s.service === 'local' ? 'You are all set. TorinAI is using a model on this PC (' + s.model + ').' : 'You are all set. TorinAI is using your ' + nameOf(s.service) + ' key' + (s.encrypted ? '.' : ', for this session only (Windows encryption is not available).') : s.locked && s.locked.length ? '' : 'No key yet.', hasKey ? 'good' : s.locked && s.locked.length ? 'bad' : '');
  if (s.locked && s.locked.length) $('keystate').textContent += (hasKey ? ' ' : '') + 'Windows can no longer unlock your saved ' + s.locked.join(' and ') + ' key. This happens after a new PC or a new Windows account. Paste it again.';
  const using = $('using'); using.textContent = ''; for (const k of s.saved || []) option(using, k.id, k.name); using.value = s.chosen || s.service; if (hasKey && s.chosen && s.chosen !== s.service) $('keystate').textContent = 'Your ' + nameOf(s.chosen) + ' key cannot answer right now, so TorinAI is using ' + (s.service === 'local' ? 'the model on this PC.' : 'your ' + nameOf(s.service) + ' key.'); $('backup').value = s.backup || 'ask'; drawCan(s.can); drawSpent(); $('usingrow').hidden = (s.saved || []).length < 2;
  $('delkey').hidden = !hasKey; $('startchat').hidden = true; $('searchstate').textContent = s.search ? 'A search key is saved. Web research can search the whole web.' : 'No search key. Web research uses Wikipedia.'; $('delsearch').hidden = !s.search;
  fillModels([]); if (work && body.dataset.view === 'settings') loadModels();
  if (s.myLimit) $('mylimit').value = s.myLimit;
  if (waiting) unanswered(waiting);
  welcome(); fit();
}
// what is known about the chosen model; what is not known is said too
function drawCan(c) {
  const k = $('modelcan'); if (!hasKey || !c) { k.textContent = ''; return; } const say = (v, yes, no, what) => (v === true ? yes : v === false ? no : 'not known yet if it can ' + what), usd = (n) => '$' + (n < 0.01 && n > 0 ? n.toFixed(4) : n.toFixed(2));
  k.textContent = 'This model: ' + [say(c.tools, 'can use tools', 'cannot use tools, so Tasks need another model', 'use tools'), say(c.pictures, 'can read pictures', 'cannot read pictures', 'read pictures'), c.size ? 'holds about ' + Math.round(c.size * 0.75).toLocaleString('en-US') + ' words at once' : 'its size is not known', c.in === undefined ? '' : c.in + c.out === 0 ? 'costs nothing' : 'costs ' + usd(c.in) + ' for a million tokens in and ' + usd(c.out) + ' out'].filter(Boolean).join(', ') + '.';
}
async function drawSpent() {
  const box = $('spentbox'), l = await window.api.getServices().catch(() => []); box.textContent = ''; const line = (x) => x.r.toLocaleString('en-US') + (x.r === 1 ? ' request, ' : ' requests, ') + x.t.toLocaleString('en-US') + ' tokens', cost = (x, kind) => (x.u ? (x.c ? 'at least $' + x.c.toFixed(4) : kind === 'free' ? 'free plan' : 'cost not known') : x.c ? 'about $' + x.c.toFixed(4) : 'no cost');
  if (!l.length) { const p = document.createElement('div'); p.className = 'note'; p.textContent = 'Nothing used yet.'; box.appendChild(p); }
  for (const s of l) for (const [k, t] of [['today', 'today'], ['month', '30 days']]) { const r = document.createElement('div'), a = document.createElement('span'), b = document.createElement('b'); r.className = 'urow'; a.textContent = s.name + ', ' + t; b.textContent = line(s[k]) + ', ' + cost(s[k], s.cost); r.append(a, b); box.appendChild(r); }
}
$('backup').onchange = () => window.api.setSettings({ backup: $('backup').value }); $('spentmore').ontoggle = () => { if ($('spentmore').open) drawSpent(); };
$('savekey').onclick = async () => {
  const v = $('keybox').value.trim(); if (!v) return keyState('Paste your key first.', 'bad');
  keyState('Checking your key…'); $('savekey').disabled = true;
  try {
    const r = await window.api.saveKey(v, $('service').value, $('serviceurl').value);
    if (r.ok) {
      $('keybox').value = ''; $('service').value = ''; pickService(); if (r.search) { $('searchmore').open = true; keyState('Web search key saved' + (r.saved === 'session' ? ', for this session only.' : '.') + ' Switch on Web research under Security & Permissions to use it.', 'good'); $('savekey').disabled = false; return; }
      keyState('Key saved for ' + r.name + (r.saved === 'session' ? ', for this session only.' : '.') + (r.note ? ' ' + r.note : ' You are ready to chat.'), 'good'); $('startchat').hidden = false; $('startchat').textContent = waiting && lastSent ? 'Send my question now' : START;
    } else { keyState(r.error || 'The key was not saved.', 'bad'); $('keysteps').open = true; if (r.ask) { $('keymore').open = true; $('service').focus(); } }
  } catch { keyState('The key was not saved.', 'bad'); }
  $('savekey').disabled = false;
};
$('startchat').onclick = () => { setView('chat'); if (waiting && hasKey) retry(); cmd.focus(); };
function pickService() { const id = $('service').value, s = services.find((x) => x.id === id); $('urlrow').hidden = id !== 'custom'; $('getother').hidden = !(s && s.page); }
$('service').onchange = pickService;
$('getother').onclick = () => window.api.openKeyPage($('service').value);
$('getsearch').onclick = () => window.api.openKeyPage('search'); $('delsearch').onclick = async () => showKey(await window.api.removeKey('search'));
$('using').onchange = async () => { await window.api.setSettings({ service: $('using').value }); };
let sure = false;
$('delkey').onclick = async () => {
  const b = $('delkey');
  if (!sure) { sure = true; b.textContent = 'Click again to remove the key'; setTimeout(() => { sure = false; b.textContent = 'Remove saved key'; }, 5000); return; }
  sure = false; b.textContent = 'Remove saved key'; showKey(await window.api.removeKey());
};
$('keybox').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('savekey').click(); } });
// the model list comes from the service itself, so it is always current
function fillModels(list) {
  const sel = $('modelpick'); sel.textContent = ''; const all = [...new Set([current.model, ...list].filter(Boolean))];
  for (const m of all) option(sel, m, m); option(sel, '', 'Type a name…'); sel.value = current.model || ''; $('modelrow').hidden = true;
}
async function loadModels() { if (!hasKey) return; const id = current.chosen; const r = await window.api.getModels().catch(() => ({ list: [] })); if (id === current.chosen) { fillModels(r.list); if (r.can) drawCan(r.can); } }
const setModel = async (m) => { const r = await window.api.setSettings({ model: m }); current.model = r.model; const list = [...$('modelpick').options].map((o) => o.value).filter(Boolean); fillModels(list); };
$('modelpick').onchange = () => { const m = $('modelpick').value; if (m) setModel(m); else { $('modelrow').hidden = false; $('model').value = ''; $('model').focus(); } };
$('model').onchange = () => { if ($('model').value.trim()) setModel($('model').value.trim()); };
$('callson').onchange = () => window.api.setSettings({ calls: $('callson').checked });
$('lookon').onchange = () => window.api.lookup('set', $('lookon').checked);
$('savechats').onchange = () => window.api.setSettings({ saveChats: $('savechats').checked });
let sureAll = false;
$('clearchats').onclick = () => { const b = $('clearchats'), back = () => { sureAll = false; b.textContent = 'Delete all saved chats'; }; if (!sureAll) { sureAll = true; b.textContent = 'Click again to delete them all for good'; setTimeout(back, 5000); return; } back(); window.api.clearChats(); };
$('mylimit').onchange = async () => { const r = await window.api.setSettings({ myLimit: Math.max(0, Math.floor(Number($('mylimit').value) || 0)) }); $('mylimit').value = r.myLimit || ''; };
window.api.on('key', showKey);
window.api.on('view', (v) => { if (work && (v === 'guide' || v === 'utils')) { const go = () => window.utils.open(v === 'guide' ? 'guide' : 'power'); if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true }); } if (work && (v === 'settings' || v === 'keys')) { if (v === 'keys') $('keygrp').open = true; setView('settings'); if (!hasKey) setTimeout(() => $('keybox').focus(), 50); } });
$('quit').onclick = () => window.api.quit();
window.api.getSettings().then((s) => { $('theme').value = s.theme; $('callson').checked = s.calls === true; $('savechats').checked = s.saveChats && s.encrypted; if (!s.encrypted) { $('savechats').disabled = true; $('chatnote').textContent = 'Chats cannot be saved, because Windows encryption is not available for this account.'; } window.appVersion = s.version; services = s.services || []; for (const x of services) option($('service'), x.id, x.name + (x.cost ? ' (' + (x.cost === 'free' ? 'has a free plan' : 'paid') + ')' : '')); showKey(s); window.dispatchEvent(new Event('settings')); if (work && !s.hasKey && body.dataset.view !== 'utils') setView('settings'); }).catch(() => {});
// the look: html[data-theme] drives every colour, body.desk says it is one of the four pixel themes. A change fades over; the first one does not
const LOOKS = { desk: 'autumn', gilded: 'gilded', winter: 'winter', emerald: 'emerald' };
function applyLook(t) {
  const art = t in LOOKS; document.documentElement.dataset.theme = LOOKS[t] || t; body.dataset.look = t;
  body.classList.toggle('light', t === 'light'); body.classList.toggle('desk', art); for (const n of ['gilded', 'winter', 'emerald']) body.classList.toggle(n, t === n);
  window.particles?.set(LOOKS[t] || ''); if (work) applySide(); welcome(); fit(); window.dispatchEvent(new Event('looked'));
}
// the pictures of the other themes are opened as soon as someone reaches for the list, so the first change does not wait for them
if (work) { let kept = null; const open = () => { if (kept) return; kept = [...['winter', 'gilded', 'emerald'].map((n) => n + '-wordmark.png'), ...['autumn', 'winter', 'gilded', 'emerald'].flatMap((n) => ['lake', 'audio', 'guide', 'files', 'windows', 'clip'].map((p) => 'scene/' + n + '-' + p + '.webp'))].map((p) => { const i = new Image(); i.src = '../assets/' + p; i.decode().catch(() => {}); return i; }); }; for (const e of ['pointerenter', 'focus']) $('theme').addEventListener(e, open); }
window.api.on('theme', (t) => {
  const fade = body.dataset.look && body.dataset.look !== t && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!fade) return applyLook(t);
  const v = document.startViewTransition(() => applyLook(t)); for (const p of [v.ready, v.finished]) p.catch(() => {}); // a window hidden halfway just skips the fade
});
if (work) { let t = null; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if (!$('welcome').hidden && body.classList.contains('desk')) welcome(); }, 120); }); }
window.api.on('shown', () => { fit(); requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; }); cmd.focus(); });
fit();
