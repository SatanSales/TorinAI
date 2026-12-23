// TorinAI: the original look (floating bar and full window) with an AI service of the person's choice as the chat, using their own key.
// In a chat the AI can only chat. In a task (agent.js) it may ask for a short fixed list of tools, each switched on by the person. Nothing it writes can run
// commands, press keys, move the mouse, open files the person did not pick or look at the screen. What the PERSON can
// do with buttons: dictate, control the music (nowplaying.js), talk to it on a voice call, and start a Live guide call in which the AI sees one window they picked and can put a mark
// on the screen (guide.js, marks.js). No web pages are loaded. The only network traffic is gemini.js and guide.js, which talk to the AI service the person has a key for,
// and updates.js, which fetches new versions of TorinAI.
const { app, BrowserWindow, ipcMain, session, shell, Menu, Tray, Notification, screen, nativeImage, nativeTheme, safeStorage, dialog, clipboard, ClipboardItem } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const { createStore } = require('./store');
const { createKeyStore } = require('./keystore');
const { createGemini, DEFAULT_MODEL } = require('./gemini');
const { createUsage } = require('./usage');
const { createModels } = require('./models');
const { createChats } = require('./chats');
const { createUtils, KNOWN } = require('./utils');
const { createFiles } = require('./files');
const { createLayouts } = require('./layouts');
const { createClips, createBoard } = require('./clips');
const { createHelper } = require('./helper');
const { createNowPlaying } = require('./nowplaying');
const { allowSound, openWindows } = require('./capture');
const { createGuide } = require('./guide');
const { createMarks } = require('./marks');
const { createUpdates } = require('./updates');
const { createAgent } = require('./agent');
const { createMeasure } = require('./measure');
const { createBox } = require('./box');
const { createNet } = require('./net');

const ROOT = path.join(__dirname, '..');
const UI_FILE = path.join(ROOT, 'ui', 'bar.html');
const UI_URL = pathToFileURL(UI_FILE).href;
const { LIVE, PROVIDERS, SEARCH, byId, detect, tidyKey, cleanUrl, pickModel, okModel, voiceService, backupFor } = require('./providers');
const KEY_PAGE = byId('gemini').page;
const BAR_W = 906, BAR_H = 410;
const iconPath = () => path.join(ROOT, 'assets', 'icon.png');
const BG = '#0f0b0c';
const TITLE = { desk: { color: '#1b1314', symbolColor: '#fff3e0' }, gilded: { color: '#131214', symbolColor: '#fff3e0' }, winter: { color: '#131b2c', symbolColor: '#f0f6ff' }, emerald: { color: '#0b1d1a', symbolColor: '#e6fff2' }, dark: { color: '#202020', symbolColor: '#f3f3f3' }, light: { color: '#f3f3f3', symbolColor: '#1b1b1b' } }; // the bar behind minimize / close, same as polish.css

function lockDownEverything(getUi, may) {
  app.on('web-contents-created', (_e, wc) => {
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('will-attach-webview', (e) => e.preventDefault());
    wc.on('will-navigate', (e) => { if (!e.url.startsWith(UI_URL)) e.preventDefault(); });
    wc.on('will-redirect', (e) => e.preventDefault());
  });
  // only TorinAI's own screens may use the microphone (never a camera) and hear the PC's sound for the bars, and only after the person allowed that utility; everything else is refused
  const ours = (wc) => !!wc && getUi().includes(wc);
  const soundOnly = (d) => { const t = (d && (d.mediaTypes || [d.mediaType])) || []; return t.length > 0 && t.every((x) => x === 'audio'); };
  session.defaultSession.setPermissionRequestHandler((wc, p, cb, d) => cb(ours(wc) && ((p === 'display-capture' && (may.sound() || may.call())) || (p === 'media' && soundOnly(d) && (may.mic() || may.call() || may.talk())))));
  session.defaultSession.setPermissionCheckHandler((wc, p, _o, d) => ours(wc) && p === 'media' && soundOnly(d) && (may.mic() || may.call() || may.talk()));
  allowSound(session.defaultSession, (frame) => !!frame && may.sound() && getUi().some((wc) => wc.mainFrame === frame), may.shared);
  session.defaultSession.on('will-download', (e) => e.preventDefault());
  app.on('certificate-error', (e, _wc, _url, _err, _cert, cb) => { e.preventDefault(); cb(false); });
  app.on('select-client-certificate', (e) => e.preventDefault());
  app.on('login', (e) => e.preventDefault());
  Menu.setApplicationMenu(null);
}

function createApp(options = {}) {
  const store = options.store || createStore(options.dataDir || app.getPath('userData'));
  const keys = options.keyStore || createKeyStore({ store, safe: safeStorage });
  let bar = null, work = null, chat = null, tray = null, quitting = false;
  const ui = () => [bar, work].filter((w) => w && !w.isDestroyed());
  const uiContents = () => ui().map((w) => w.webContents);
  const send = (ch, data) => { for (const w of ui()) w.webContents.send(ch, data); };
  const chats = createChats({ dir: options.dataDir || app.getPath('userData'), safe: options.safe || safeStorage });
  let last = null; // the question that is being answered, for a second try with another key
  let said = [], current = chats.newId(), tried = [], quiet = false, typed = ''; // this conversation's words, shown in both windows; tried = services that just could not answer; quiet = no memories in this chat
  const chatList = () => ({ list: chats.list(), current, on: store.get().saveChats && chats.available() });
  const keep = () => { if (store.get().saveChats) { chats.put(current, said, quiet); send('chats', chatList()); } };
  const note = (kind, text) => { said.push({ kind, text }); if (said.length > 200) said.shift(); };
  const memoryNow = () => send('memory', { chat: !quiet, count: agent.memory.count() }), afresh = (q) => { quiet = q === true; agent.memory.drop(); memoryNow(); };
  const fromChat = (m) => {
    const { hope, ...rest } = m; m = rest; // a wish of the AI to remember something: only a question for the person comes of it
    if (m.state === 'done' && m.text) { note('bot', m.text); tried = []; keep(); learn(); }
    if (m.state === 'error' && last && stepIn(m.kind)) { send('chat', { state: 'moved' }); const l = last; setImmediate(() => { if (last === l && !chat.isBusy()) chat.ask(l.text, l.images); }); return; }
    if (m.state === 'fresh') { said = []; current = chats.newId(); send('chats', chatList()); afresh(); }
    if (m.state === 'error' && ['quota', 'busy', 'credit', 'key', 'model', 'long'].includes(m.kind)) { const b = backupFor(savedIds(), [...tried, active()]); if (b) m = { ...m, backup: b.cost === 'paid' ? 'paid' : 'free' }; }
    send('chat', m);
    if (hope && m.state === 'done') { const r = agent.memory.offer(hope, { via: 'suggested', chat: current, typed }); if (r) send('memory', { ask: r }); }
  };
  const savedIds = () => PROVIDERS.filter((p) => keys.has(p.id)).map((p) => p.id);
  let playing = null; // the last thing heard from Windows, for a window that starts to look later
  const media = createNowPlaying({ onState: (s) => { playing = s; send('media', s); }, start: options.mediaStart });
  const utils = createUtils({ dir: options.dataDir || app.getPath('userData'), safe: options.safe || safeStorage });
  // what the bigger utilities can do; each needs its own permission, checked on every call
  const parent = () => ui().find((w) => w.isVisible()), of = (id) => utils.all()[id].settings;
  const pickFiles = options.pickFiles || (async (k) => { const r = await dialog.showOpenDialog(parent(), { title: 'Choose for TorinAI', filters: [k], properties: k.many ? ['openFile', 'multiSelections'] : ['openFile'] }); return r.canceled ? [] : r.filePaths; });
  const pickFolder = options.pickFolder || (async () => { const r = await dialog.showOpenDialog(parent(), { title: 'Where should the new files go?', properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? '' : r.filePaths[0]; });
  const tools = {
    files: createFiles({ choose: pickFiles, chooseFolder: pickFolder, helper: options.paper || createHelper('paper'), picture: nativeImage, showInFolder: options.showInFolder || ((p) => shell.showItemInFolder(p)), where: () => of('files').where }),
    windows: createLayouts({ helper: options.windowHelper || createHelper('windows') }),
    clip: createClips({ dir: options.dataDir || app.getPath('userData'), safe: options.safe || safeStorage, board: options.board || createBoard({ clipboard, ClipboardItem }), picture: nativeImage, on: () => utils.can('clip', 'clipboard'), setting: (k) => of('clip')[k], changed: () => send('utility', utils.brief('clip')) }),
  };
  // ---------- the Live guide: a call that sees one window the person picked (guide.js), with marks on the screen (marks.js) ----------
  let offered = [], sharing = null; // the windows in the last list, and the one picked, handed out once
  // the floating bar holds the call (microphone, voice, pictures); the full window only learns that one is running
  const toBar = (m) => { if (bar && !bar.isDestroyed()) bar.webContents.send('guide', m); if (work && !work.isDestroyed() && ['begin', 'end'].includes(m.state)) work.webContents.send('guide', m); };
  const marks = options.marks || createMarks({ BrowserWindow, screen, track: createHelper('guide'), finder: createHelper('guide'), onGone: () => guide.stop('The window you shared was closed, so the call ended.') });
  const guide = createGuide({ getKey: () => keys.get(LIVE.id), emit: toBar, socket: options.socket, over: () => { sharing = null; marks.stop(); if (bar && !bar.isDestroyed() && work && !work.isDestroyed() && work.isVisible()) bar.hide(); }, turn: () => marks.clearOld(), point: (p) => { if (of('guide').mark !== false) marks.point(p); } });
  tools.guide = {
    stop: () => guide.stop(),
    async run(op, a) {
      if (!keys.has(LIVE.id)) return { error: 'The Live guide needs a Google key. The free one is enough. Add it in Settings.', setup: true };
      if (op === 'windows') { offered = await (options.openWindows || openWindows)([...ui(), ...BrowserWindow.getAllWindows().filter((w) => w.getTitle() === 'TorinAI sharing')].map((w) => w.getMediaSourceId())); return { windows: offered }; }
      if (op !== 'start') return { error: 'That did not work.' };
      const w = offered.find((x) => x.id === (a && a.id)); if (!w) return { error: 'Choose the window again.' }; if (guide.active()) return { error: 'A call is already running.' };
      sharing = { id: w.id, name: w.name }; setLayout('compact'); const r = guide.start({ goal: a.goal, name: w.name }); if (r.ok) marks.start(Number(w.id.split(':')[1]) || 0); else sharing = null; return r;
    },
  };
  // a plain voice call: nothing is shared and nothing is marked. The strip appears over whatever is open, without taking the keyboard.
  function call() {
    if (guide.active()) return { error: 'A call is already running.' };
    if (keys.has(LIVE.id) && !store.get().calls) return { ask: true };
    const r = guide.start({ talk: true });
    if (r.ok && !bar.isVisible()) { bar.setOpacity(0); bar.showInactive(); setTimeout(() => { if (!bar.isDestroyed()) bar.setOpacity(1); }, 300); }
    return r;
  }
  const oneWindow = (frame) => { if (!sharing || !guide.active() || !bar || frame !== bar.webContents.mainFrame) return null; const s = sharing; sharing = null; return s; };
  const fromUi = (e) => uiContents().includes(e.sender) && e.senderFrame && String(e.senderFrame.url).startsWith(UI_URL);
  const on = (ch, fn) => ipcMain.on(ch, (e, ...a) => { if (!fromUi(e)) return; try { fn.call(e.sender, ...a); } catch {} });
  const handle = (ch, fn) => ipcMain.handle(ch, (e, ...a) => { if (!fromUi(e)) throw new Error('not allowed'); return fn(...a); });
  const isDark = () => { const t = store.get().theme; return t === 'system' ? nativeTheme.shouldUseDarkColors : t !== 'light'; };
  const pixel = (t) => ['desk', 'gilded', 'winter', 'emerald'].includes(t); // the four picture themes
  const look = () => { const t = store.get().theme; return pixel(t) ? t : isDark() ? 'dark' : 'light'; };
  const showTheme = () => { send('theme', look()); if (work && !work.isDestroyed()) work.setTitleBarOverlay({ ...TITLE[look()], height: 46 }); };
  const sendTheme = () => { const t = store.get().theme; nativeTheme.themeSource = pixel(t) ? 'dark' : t; showTheme(); };
  // ---------- another key steps in by itself, only if the person switched that on in Settings (the conversation then goes to another company) ----------
  const parked = new Map(), REST = { busy: 5 * 60000, quota: 60 * 60000 }, chosen = () => { const s = store.get().service; return keys.has(s) ? s : (PROVIDERS.find((p) => keys.has(p.id)) || { id: s }).id; };
  const spare = (not) => { const how = store.get().backup, ids = savedIds().filter((id) => how === 'any' || byId(id).cost === 'free'); return how === 'ask' ? null : backupFor(ids, [...not, ...[...parked].filter(([, t]) => t > Date.now()).map(([id]) => id)]); };
  const active = () => { const s = chosen(); if (store.get().backup === 'ask' || !(parked.get(s) > Date.now())) return s; const b = spare([s]); return b ? b.id : s; };
  // true when a service that could not answer was set aside and another one is there
  const stepIn = (kind) => { const now = active(); if (!['quota', 'busy', 'credit', 'key', 'model', 'tools'].includes(kind) || !spare([now])) return false; parked.set(now, Date.now() + (REST[kind] || 6 * 3600000)); send('key', status()); return true; };
  const turn = async (x) => { let before = 0; for (;;) { const r = await chat.step(x); before += r.requests || 0; if (r.ok) learn(); if (r.ok || !stepIn(r.kind)) return { ...r, requests: before }; } };
  const modelOf = (id) => (id === 'gemini' ? store.get().model || DEFAULT_MODEL : (store.get().models || {})[id] || byId(id).model || '');
  const setModel = (id, m) => { if (id === 'gemini') store.set({ model: m }); else if (okModel(m)) store.set({ models: { ...(store.get().models || {}), [id]: m } }); facts.keep(id, modelOf(id)); };
  const facts = createModels({ store }), looking = new Set(); // what a model can do is asked once in each run, together with its list
  const learn = () => { const id = active(); if (looking.has(id) || facts.looked(id) || !keys.has(id)) return; looking.add(id); chat.listModels(keys.get(id), id, store.get().customUrl).then(() => send('key', status())).catch(() => {}); };
  const status = () => ({ hasKey: keys.has(active()), encrypted: keys.encryptionAvailable(), model: modelOf(chosen()), can: facts.of(chosen(), modelOf(chosen())), backup: store.get().backup, chosen: chosen(), locked: keys.locked().map((id) => byId(id).name), voice: !!voiceService(savedIds(), active()), search: keys.has(SEARCH.id), service: active(), saved: PROVIDERS.filter((p) => keys.has(p.id)).map((p) => ({ id: p.id, name: p.id === 'custom' ? 'Another service (' + store.get().customUrl + ')' : p.name })) });

  // ---------- the two TorinAI windows (same interface file, two layouts) ----------
  const uiPrefs = { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, devTools: false, webSecurity: true, webviewTag: false, spellcheck: false };
  const guard = (w) => {
    const wc = w.webContents;
    wc.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && (i.key === 'F12' || (i.control && i.shift && /^[ijc]$/i.test(i.key)))) e.preventDefault(); });
    w.on('hide', () => wc.send('hidden'));
    // a screen that crashed comes back by itself, with the conversation; after three times in a minute it is left alone
    let falls = []; wc.on('render-process-gone', (_e, d) => { if (quitting || d.reason === 'clean-exit') return; guide.stop('The call was cut off. You can start it again.'); falls = [...falls.filter((t) => Date.now() - t < 60000), Date.now()]; if (falls.length < 4) setTimeout(() => { if (!quitting && !w.isDestroyed()) wc.reload(); }, 300); });
    wc.on('devtools-opened', () => wc.closeDevTools());
    wc.on('did-finish-load', () => { sendTheme(); if (said.length) wc.send('chat', { state: 'history', items: said, busy: chat.isBusy() }); if (w !== bar && guide.active()) wc.send('guide', { state: 'begin' }); });
    // right-click: copy and paste, nothing else
    wc.on('context-menu', (_e, p) => {
      const items = p.isEditable ? [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] : p.selectionText ? [{ role: 'copy' }] : [];
      if (items.length) Menu.buildFromTemplate(items).popup({ window: w });
    });
  };
  function placeBar(w, h) {
    if (!bar || bar.isDestroyed()) return;
    const a = store.get().barAnchor || (() => { const wa = screen.getPrimaryDisplay().workArea; return { x: Math.round(wa.x + (wa.width - w) / 2), y: wa.y + 16 }; })();
    const d = screen.getDisplayNearestPoint({ x: a.x, y: a.y }).workArea;
    const x = Math.max(d.x, Math.min(a.x, d.x + d.width - w)), y = Math.max(d.y, Math.min(a.y, d.y + d.height - h));
    bar.setBounds({ x, y, width: w, height: h });
  }
  function createBar() {
    bar = new BrowserWindow({ width: BAR_W, height: BAR_H, frame: false, transparent: true, resizable: false, alwaysOnTop: true, skipTaskbar: true, show: false, title: 'TorinAI', icon: iconPath(), webPreferences: uiPrefs });
    bar.setAlwaysOnTop(true, 'floating'); placeBar(BAR_W, BAR_H); guard(bar);
    bar.loadFile(UI_FILE);
    bar.on('close', (e) => { if (!quitting) { e.preventDefault(); guide.stop(); bar.hide(); } });
  }
  function createWork() {
    const saved = store.get().workBounds;
    const fits = saved && screen.getAllDisplays().some((d) => saved.x < d.workArea.x + d.workArea.width - 80 && saved.x + saved.width > d.workArea.x + 80 && saved.y >= d.workArea.y - 8 && saved.y < d.workArea.y + d.workArea.height - 80);
    work = new BrowserWindow({ ...(fits ? saved : { width: 1120, height: 760 }), minWidth: 560, minHeight: 460, show: false, title: 'TorinAI', icon: iconPath(), backgroundColor: BG, titleBarStyle: 'hidden', titleBarOverlay: { ...TITLE[look()], height: 46 }, webPreferences: uiPrefs });
    guard(work);
    work.loadFile(UI_FILE, { query: { layout: 'work' } });
    const keep = () => { if (work && !work.isDestroyed() && !work.isMinimized() && !work.isMaximized()) store.set({ workBounds: work.getBounds() }); };
    work.on('resized', keep); work.on('moved', keep);
    work.on('close', (e) => { if (!quitting) { e.preventDefault(); setLayout('compact'); } });
  }
  function setLayout(name, view) {
    if (name === 'work') {
      store.set({ uiMode: 'work' });
      const fresh = !work || work.isDestroyed(); if (fresh) createWork();
      const show = () => { if (work.isMinimized()) work.restore(); work.show(); work.focus(); if (bar && !bar.isDestroyed() && !guide.active()) bar.hide(); work.webContents.send('shown'); if (view) work.webContents.send('view', view); };
      if (fresh && pixel(store.get().theme)) work.once('show', () => work.maximize());
      fresh ? work.once('ready-to-show', show) : show();
    } else {
      store.set({ uiMode: 'compact' });
      if (work && !work.isDestroyed()) work.hide();
      bar.show(); bar.focus(); bar.webContents.send('shown');
    }
  }

  const usage = createUsage({ store });
  const counted = { services: () => usage.services(), record: (x) => { usage.record(x); send('usage', usage.snapshot()); }, dayLimitHit: (x) => { usage.dayLimitHit(x); send('usage', usage.snapshot()); } };
  chat = createGemini({
    usage: counted, facts,
    getKey: (id) => keys.get(id), getModel: () => store.get().model, getService: () => ({ id: active(), url: store.get().customUrl, model: modelOf(active()) }), onModel: (id, m) => { setModel(id, m); send('key', status()); }, emit: fromChat,
    along: (text) => (quiet ? null : agent.memory.along(text)), fetchImpl: options.fetchImpl, base: options.testBase, testBase: !!options.testBase,
  });

  // a Windows notification, only when no window of TorinAI is in front; a click on it opens the page it is about. In the app it is shown as a line too
  function tell({ title, body, view, id }) {
    const front = ui().some((w) => w.isVisible() && w.isFocused()); send('planner', { alert: { title, body, view, id } }); if (front) return;
    if (options.notify) return options.notify({ title, body, open: () => setLayout('work', view) }); if (!Notification.isSupported()) return; const n = new Notification({ title, body, icon: iconPath() }); shownNotes.add(n); n.on('click', () => setLayout('work', view)); for (const e of ['click', 'close', 'failed']) n.on(e, () => shownNotes.delete(n)); n.show();
  }
  const shownNotes = new Set(); // kept until they close, or the click would get lost

  // tasks: the AI may ask for a few fixed tools the person switched on. The rules are in permissions.js and broker.js, not in the AI
  const agent = createAgent({ dir: options.dataDir || app.getPath('userData'), safe: options.safe || safeStorage, chats, turn, room: () => Math.min(120000, chat.room()), ready: () => keys.has(active()), pickFiles, pickFolder, helper: options.paper || createHelper('paper'), trash: options.trash || ((f) => shell.trashItem(f)), box: options.box || createBox({ BrowserWindow, session, app }), net: options.net || createNet(), searchKey: () => keys.get(SEARCH.id), changed: (s) => send('agent', s), remembered: () => memoryNow(), planned: (s) => send('planner', { now: s }), skilled: () => send('skills', {}), notify: tell, tick: options.tick, homes: ['home', 'exe'].map((x) => { try { return x === 'exe' ? path.dirname(app.getPath('exe')) : ''; } catch { return ''; } }).concat([process.env.SystemRoot, process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.ProgramData, app.getPath('appData')]) });

  // goes straight to the chosen service, never to a spare one: a mixed result would say nothing
  const measure = createMeasure({ dir: options.dataDir || app.getPath('userData'), safe: options.safe || safeStorage, turn: (x) => chat.step(x), box: agent.box, who: () => ({ service: active(), name: byId(active()).name, model: modelOf(active()) }), version: require('../package.json').version, can: (id) => agent.may(id), ready: () => keys.has(active()), busy: () => !!agent.engine.active(), log: (t) => agent.note(t), changed: (s) => send('measure', s), rest: options.rest });
  const updates = createUpdates({ installed: options.installed !== undefined ? options.installed : app.isPackaged, load: options.updater, auto: () => store.get().autoUpdate, tell: (u) => send('update', u), first: options.updateFirst });

  const api = {
    async start() {
      lockDownEverything(() => uiContents(), { sound: () => utils.can('audio', 'media'), mic: () => utils.can('voice', 'microphone'), call: () => utils.can('guide', 'call') && guide.active(), talk: () => store.get().calls && guide.talking(), shared: oneWindow });
      createBar();
      nativeTheme.on('updated', () => { if (store.get().theme === 'system') showTheme(); }); // "Match Windows" follows a change at once

      // only TorinAI's own screens may talk to the main process, and only with the messages below
      on('ask', (p) => {
        if (!p || typeof p !== 'object') return;
        if (chat.isBusy()) return send('chat', { state: 'busy' });
        const text = String(p.text || '').slice(0, 8000), images = Array.isArray(p.images) ? p.images.slice(0, 4) : [];
        if (p.again && said.length && said[said.length - 1].kind === 'user') said.pop(); // the same question once more
        const wish = !p.again && !images.length ? agent.plan.heard(text) : null;
        note('user', text || '(picture)'); send('chat', { state: 'user', text: text || '(picture)', images });
        if (wish) { last = { text, images }; send('chat', { state: 'aside' }); send('planner', { ask: wish }); return; } // "remind me to ..." is answered here, without the AI
        typed = text; if (!p.again) { const r = agent.memory.asked(text, current); if (r) send('memory', { ask: r }); }
        last = { text, images }; chat.ask(text, images);
      });
      on('new-chat', () => { last = null; chat.newChat(); });
      on('cancel', () => { last = null; chat.cancel(); });
      on('use-backup', () => { const b = backupFor(savedIds(), [...tried, active()]); if (!b || chat.isBusy()) return; tried.push(active()); store.set({ service: b.id }); send('key', status()); });
      const watching = new Set(); // which of the two windows shows what is playing; the helper runs while at least one does
      on('media', function (p) { if (p && p.do === 'off') { watching.delete(this.id); if (!watching.size) media.off(); } else if (!utils.can('audio', 'media')) return; else if (p && p.do === 'on') { if (watching.size && playing) this.send('media', playing); watching.add(this.id); media.on(); } else media.send(p); });
      on('chat-open', (id) => {
        const c = chats.get(id); if (!c || id === current) return;
        chat.load(c.items); said = c.items.slice(); current = c.id; tried = []; afresh(c.quiet);
        send('chat', { state: 'history', items: said, busy: false }); send('chats', chatList());
      });
      on('chat-delete', (id) => { chats.remove(id); if (id === current) chat.newChat(); else send('chats', chatList()); });
      on('chats-clear', () => { chats.clear(); chat.newChat(); });
      handle('chats-get', () => chatList());
      handle('utilities-get', () => Object.fromEntries(Object.entries(utils.all()).map(([id, u]) => [id, { ...utils.brief(id), data: u.data }])));
      handle('utility-set', (p) => { const r = p && utils.set(p.id, p.patch); if (!r) return null; if (p.patch.allow) for (const [k, v] of Object.entries(p.patch.allow)) agent.note((v === true ? 'You allowed ' : 'You took back ') + k + ' for the utility ' + p.id); if (!utils.can('audio', 'media')) media.off(); if (!guide.talking() && !utils.can('guide', 'call')) guide.stop(); if (p.id === 'clip') { if (p.patch.reset === true) tools.clip.wipe(); tools.clip.sync(); } send('utility', r); return r; });
      handle('utility-run', async (p) => { const id = p && Object.prototype.hasOwnProperty.call(tools, p.id) ? p.id : ''; if (!id || !utils.can(id, KNOWN[id][0])) return { error: 'This is not allowed yet. Allow it in the settings of this utility.' }; return tools[id].run(String(p.op), p.args); });
      handle('agent', (p) => agent.run(p && String(p.op), p && p.args));
      // memories: what the person presses on the Memory page and on the questions in a chat. The AI has no way in here
      handle('memory', async (p) => {
        const op = p && String(p.op), a = (p && p.args) || {}; if (op === 'get') return { chat: !quiet, count: agent.memory.count() };
        if (op === 'chat') { quiet = a.on !== true; if (said.some((x) => x.kind === 'bot')) keep(); memoryNow(); return { ok: true }; }
        const r = await agent.memory.run(op, a); if (op === 'answer' && !r.offer) send('memory', { closed: String(a.id), saved: r.saved === true, error: r.error || '' }); return r;
      });
      // the Planner: what the person presses there. The AI has no way in here
      handle('planner', async (p) => {
        const op = p && String(p.op), a = p && p.args; if (op && op.startsWith('sort-')) return agent.sorter.run(op.slice(5), a);
        const r = await agent.plan.run(op, a, op === 'job-save' && a && Array.isArray(a.docs) ? agent.docsOf(a.docs) : undefined); if (op === 'reminder-save' && r.ok && a.chat === true) { note('bot', 'Reminder saved: ' + String(a.text).slice(0, 300) + ' (' + r.words + ')'); keep(); } return r;
      });
      handle('measure', (p) => measure.run(p && String(p.op), p && p.args));
      handle('skills', async (p) => agent.skills.run(p && String(p.op), p && p.args));
      agent.plan.start(); tools.clip.sync();
      handle('transcribe', async (wav) => {
        if (!utils.can('voice', 'microphone')) return { ok: false, error: 'Voice typing is not allowed yet. Press the microphone button to allow it.' };
        const p = voiceService(savedIds(), active());
        if (!p) return { ok: false, setup: true, error: 'Voice typing needs a key from a service that understands speech. The free Google key in Settings can do it.' };
        return chat.transcribe(wav, p, keys.get(p.id));
      });
      on('layout', (n, v) => setLayout(n === 'work' ? 'work' : 'compact', n === 'work' && ['settings', 'guide', 'tasks', 'security', 'memory', 'planner', 'skills'].includes(v) ? v : undefined));
      on('hide', () => { if (bar && bar.isVisible() && !guide.active()) bar.hide(); }); // the strip of a running call always stays in sight
      handle('call-start', () => call());
      on('guide-in', (p) => {
        if (!p || !guide.active()) return;
        if (p.do === 'audio') guide.audio(p.data); else if (p.do === 'frame') guide.frame(p.data); else if (p.do === 'size') marks.size(p.data); else if (p.do === 'changed') { if (of('guide').speak !== false) guide.changed(); }
        else if (p.do === 'pause') { guide.pause(p.data === true); marks.pause(p.data === true); } else if (p.do === 'gone') guide.stop('The window you shared was closed, so the call ended.'); else if (p.do === 'stop') guide.stop(typeof p.data === 'string' ? p.data.slice(0, 200) : '');
      });
      on('quit', () => { quitting = true; app.quit(); });
      on('size', (s) => { if (!bar || bar.isDestroyed() || !s) return; const w = Math.round(s.w), h = Math.round(s.h); if (Number.isFinite(w) && Number.isFinite(h) && w >= 40 && w <= 1400 && h >= 40 && h <= 900) placeBar(w, h); });
      let dragT = null;
      on('drag', (k) => {
        clearInterval(dragT);
        if (k !== 'start' || !bar || bar.isDestroyed()) { if (bar && !bar.isDestroyed()) { const b = bar.getBounds(); store.set({ barAnchor: { x: b.x, y: b.y } }); } return; }
        const c0 = screen.getCursorScreenPoint(), b0 = bar.getBounds(); let n = 0;
        dragT = setInterval(() => { if (!bar || bar.isDestroyed() || ++n > 6000) return clearInterval(dragT); const c = screen.getCursorScreenPoint(); bar.setPosition(b0.x + c.x - c0.x, b0.y + c.y - c0.y); }, 15);
      });
      // the services' own key pages are the only web addresses TorinAI can open, from a fixed list, only after the person clicks the button for it
      on('open-keypage', (id) => { const page = (id === SEARCH.id ? SEARCH : byId(id) || byId('gemini')).page; if (!page) return; if (options.onOpenKeyPage) options.onOpenKeyPage(page); else shell.openExternal(page).catch(() => {}); });
      handle('settings-get', () => ({ theme: store.get().theme, version: require('../package.json').version, myLimit: store.get().myLimit, saveChats: store.get().saveChats, calls: store.get().calls, services: PROVIDERS.map((p) => ({ id: p.id, name: p.name, cost: p.cost, page: !!p.page })), ...status() }));
      handle('settings-set', (p) => { store.set({ theme: p && p.theme, myLimit: p && p.myLimit, saveChats: p && p.saveChats, autoUpdate: p && p.autoUpdate, calls: p && p.calls, backup: p && p.backup }); if (p && p.backup) { parked.clear(); send('key', status()); } if (p && typeof p.calls === 'boolean') { send('guide', { state: 'allowed', on: p.calls }); if (!p.calls && guide.talking()) guide.stop(); } if (p && typeof p.saveChats === 'boolean') send('chats', chatList()); if (p && p.model) { setModel(chosen(), String(p.model).trim()); send('key', status()); } if (p && p.service && keys.has(p.service)) { store.set({ service: p.service }); tried = []; parked.clear(); send('key', status()); } sendTheme(); send('usage', usage.snapshot()); return { theme: store.get().theme, model: modelOf(chosen()), myLimit: store.get().myLimit }; });
      handle('models-get', async () => { const id = chosen(), l = await chat.listModels(keys.get(id), id, store.get().customUrl); facts.keep(id, modelOf(id)); return { list: l, can: facts.of(id, modelOf(id)) }; });
      handle('update-get', () => ({ ...updates.get(), auto: store.get().autoUpdate }));
      on('update-do', (what) => { if (what === 'install') updates.install(); else updates.check(); });
      updates.start();
      handle('usage-get', () => usage.snapshot());
      handle('usage-services', () => Object.entries(usage.services()).map(([id, x]) => ({ name: byId(id).name, cost: byId(id).cost, ...x })));
      handle('key-save', async (p) => {
        const k = tidyKey(p && p.key), chosen = p && byId(p.service) ? p.service : '';
        if (k.length < 8 || k.length > 400 || /\s/.test(k)) return { ok: false, error: 'That does not look like a key. Copy the whole key and paste it again.' };
        if (SEARCH.key.test(k)) { const c = await agent.web.check(k); if (!c.ok) return c; const r = keys.save(k, SEARCH.id); store.flush(); send('key', status()); return { ...r, name: SEARCH.name, search: true }; } // not an AI key: the wider web search for tasks
        const id = chosen || detect(k);
        if (!id) return { ok: false, ask: true, error: 'Several services use keys that look like this one. Choose the service it came from in the list above, then press Check and save again.' };
        const url = id === 'custom' ? cleanUrl(p.url) : '';
        if (id === 'custom' && !url) return { ok: false, error: 'Type the address of the service first. It starts with https:// and usually ends in /v1.' };
        if (!keys.valid(k, id)) return { ok: false, error: 'That does not look like a key from ' + byId(id).name + '. Copy the whole key, or choose another service.' };
        const c = await chat.checkKey(k, id, url);
        if (!c.ok) return { ok: false, error: c.error };
        const best = id === 'gemini' ? '' : pickModel(byId(id), await chat.listModels(k, id, url));
        const r = keys.save(k, id); if (!r.ok) return r;
        if (id === 'custom') store.set({ customUrl: url });
        if (best && (id === 'custom' || !(store.get().models || {})[id])) setModel(id, best);
        store.set({ service: id }); parked.clear(); facts.keep(id, modelOf(id)); store.flush(); send('key', status());
        return { ...r, name: byId(id).name, note: c.unverified ? c.error : '', model: modelOf(id) };
      });
      handle('key-remove', (what) => { if (what === SEARCH.id) { keys.remove(SEARCH.id); send('key', status()); return status(); } keys.remove(chosen()); store.flush(); if (!keys.has(LIVE.id)) guide.stop(); chat.newChat(); send('key', status()); return status(); });

      tray = new Tray(nativeImage.createFromPath(iconPath()).resize({ width: 16, height: 16 }));
      tray.setToolTip('TorinAI');
      tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Compact bar', click: () => setLayout('compact') }, { label: 'Full window', click: () => setLayout('work') }, { type: 'separator' }, { label: 'Quit TorinAI', click: () => { quitting = true; app.quit(); } }]));
      tray.on('click', () => setLayout(store.get().uiMode === 'work' ? 'work' : 'compact'));

      bar.once('ready-to-show', () => { if (options.hidden) return; if (store.get().uiMode === 'work') setLayout('work'); else bar.show(); });
      return api;
    },
    setLayout,
    show() { setLayout(store.get().uiMode === 'work' ? 'work' : 'compact'); },
    stop() { quitting = true; measure.stop(); agent.stop(); store.flush(); chats.flush(); utils.stop(); media.off(); updates.stop(); for (const t of Object.values(tools)) t.stop(); },
    get bar() { return bar; }, get work() { return work; }, get chat() { return chat; }, store, keys, chats, utils, tools, guide, marks, agent,
  };
  return api;
}

module.exports = { createApp, UI_URL, UI_FILE, KEY_PAGE };
