// TorinAI: the original look (floating bar and full window) with Google AI Studio (Gemini) as the chat, using the person's own key.
// This app can only chat. There is no code in it that runs commands, sends keys, moves the mouse, opens files, captures the screen
// or loads web pages. The only network traffic is the chat engine in gemini.js, which talks to one Google address.
const { app, BrowserWindow, ipcMain, session, shell, Menu, Tray, screen, nativeImage, nativeTheme, safeStorage } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const { createStore } = require('./store');
const { createKeyStore } = require('./keystore');
const { createGemini, DEFAULT_MODEL } = require('./gemini');
const { createUsage } = require('./usage');

const ROOT = path.join(__dirname, '..');
const UI_FILE = path.join(ROOT, 'ui', 'bar.html');
const UI_URL = pathToFileURL(UI_FILE).href;
const KEY_PAGE = 'https://aistudio.google.com/apikey';
const BAR_W = 906, BAR_H = 410;
const iconPath = () => path.join(ROOT, 'assets', 'icon.png');
const BG = '#0f0b0c';
const TITLE = { desk: { color: '#5d403e', symbolColor: '#fff3e0' }, dark: { color: '#202020', symbolColor: '#f3f3f3' }, light: { color: '#f3f3f3', symbolColor: '#1b1b1b' } }; // the bar behind minimize / close, same as theme.css

function lockDownEverything(getUi) {
  app.on('web-contents-created', (_e, wc) => {
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('will-attach-webview', (e) => e.preventDefault());
    wc.on('will-navigate', (e) => { if (!e.url.startsWith(UI_URL)) e.preventDefault(); });
    wc.on('will-redirect', (e) => e.preventDefault());
  });
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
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
  let said = []; // this conversation's words, in memory only, so both windows show the same thing
  const note = (kind, text) => { said.push({ kind, text }); if (said.length > 200) said.shift(); };
  const fromChat = (m) => { if (m.state === 'done' && m.text) note('bot', m.text); if (m.state === 'fresh') said = []; send('chat', m); };
  const fromUi = (e) => uiContents().includes(e.sender) && e.senderFrame && String(e.senderFrame.url).startsWith(UI_URL);
  const on = (ch, fn) => ipcMain.on(ch, (e, ...a) => { if (!fromUi(e)) return; try { fn(...a); } catch {} });
  const handle = (ch, fn) => ipcMain.handle(ch, (e, ...a) => { if (!fromUi(e)) throw new Error('not allowed'); return fn(...a); });
  const isDark = () => { const t = store.get().theme; return t === 'system' ? nativeTheme.shouldUseDarkColors : t !== 'light'; };
  const look = () => (store.get().theme === 'desk' ? 'desk' : isDark() ? 'dark' : 'light');
  const showTheme = () => { send('theme', look()); if (work && !work.isDestroyed()) work.setTitleBarOverlay({ ...TITLE[look()], height: 46 }); };
  const sendTheme = () => { const t = store.get().theme; nativeTheme.themeSource = t === 'desk' ? 'dark' : t; showTheme(); };
  const status = () => ({ hasKey: keys.has(), encrypted: keys.encryptionAvailable(), model: store.get().model || DEFAULT_MODEL });

  // ---------- the two TorinAI windows (same interface file, two layouts) ----------
  const uiPrefs = { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, devTools: false, webSecurity: true, webviewTag: false, spellcheck: false };
  const guard = (w) => {
    const wc = w.webContents;
    wc.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && (i.key === 'F12' || (i.control && i.shift && /^[ijc]$/i.test(i.key)))) e.preventDefault(); });
    wc.on('devtools-opened', () => wc.closeDevTools());
    wc.on('did-finish-load', () => { sendTheme(); if (said.length) wc.send('chat', { state: 'history', items: said, busy: chat.isBusy() }); });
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
    bar.on('close', (e) => { if (!quitting) { e.preventDefault(); bar.hide(); } });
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
      const show = () => { if (work.isMinimized()) work.restore(); work.show(); work.focus(); if (bar && !bar.isDestroyed()) bar.hide(); work.webContents.send('shown'); if (view) work.webContents.send('view', view); };
      if (fresh && store.get().theme === 'desk') work.once('show', () => work.maximize());
      fresh ? work.once('ready-to-show', show) : show();
    } else {
      store.set({ uiMode: 'compact' });
      if (work && !work.isDestroyed()) work.hide();
      bar.show(); bar.focus(); bar.webContents.send('shown');
    }
  }

  const usage = createUsage({ store });
  const counted = { record: (x) => { usage.record(x); send('usage', usage.snapshot()); }, dayLimitHit: (x) => { usage.dayLimitHit(x); send('usage', usage.snapshot()); } };
  chat = createGemini({
    usage: counted,
    getKey: () => keys.get(), getModel: () => store.get().model, emit: fromChat,
    fetchImpl: options.fetchImpl, base: options.testBase, testBase: !!options.testBase,
  });

  const api = {
    async start() {
      lockDownEverything(() => uiContents());
      createBar();
      nativeTheme.on('updated', () => { if (store.get().theme === 'system') showTheme(); }); // "Match Windows" follows a change at once

      // only TorinAI's own screens may talk to the main process, and only with the messages below
      on('ask', (p) => {
        if (!p || typeof p !== 'object') return;
        if (chat.isBusy()) return send('chat', { state: 'busy' });
        const text = String(p.text || '').slice(0, 8000), images = Array.isArray(p.images) ? p.images.slice(0, 4) : [];
        note('user', text || '(picture)'); send('chat', { state: 'user', text: text || '(picture)', images });
        chat.ask(text, images);
      });
      on('new-chat', () => chat.newChat());
      on('cancel', () => chat.cancel());
      on('layout', (n, v) => setLayout(n === 'work' ? 'work' : 'compact', n === 'work' && v === 'settings' ? 'settings' : undefined));
      on('hide', () => { if (bar && bar.isVisible()) bar.hide(); });
      on('quit', () => { quitting = true; app.quit(); });
      on('size', (s) => { if (!bar || bar.isDestroyed() || !s) return; const w = Math.round(s.w), h = Math.round(s.h); if (Number.isFinite(w) && Number.isFinite(h) && w >= 40 && w <= 1400 && h >= 40 && h <= 900) placeBar(w, h); });
      let dragT = null;
      on('drag', (k) => {
        clearInterval(dragT);
        if (k !== 'start' || !bar || bar.isDestroyed()) { if (bar && !bar.isDestroyed()) { const b = bar.getBounds(); store.set({ barAnchor: { x: b.x, y: b.y } }); } return; }
        const c0 = screen.getCursorScreenPoint(), b0 = bar.getBounds(); let n = 0;
        dragT = setInterval(() => { if (!bar || bar.isDestroyed() || ++n > 6000) return clearInterval(dragT); const c = screen.getCursorScreenPoint(); bar.setPosition(b0.x + c.x - c0.x, b0.y + c.y - c0.y); }, 15);
      });
      // the one web address TorinAI can open, only after the person clicks the button for it
      on('open-keypage', () => { if (options.onOpenKeyPage) options.onOpenKeyPage(KEY_PAGE); else shell.openExternal(KEY_PAGE).catch(() => {}); });
      handle('settings-get', () => ({ theme: store.get().theme, version: require('../package.json').version, myLimit: store.get().myLimit, ...status() }));
      handle('settings-set', (p) => { store.set({ theme: p && p.theme, model: p && p.model, myLimit: p && p.myLimit }); sendTheme(); send('usage', usage.snapshot()); return { theme: store.get().theme, model: store.get().model || DEFAULT_MODEL, myLimit: store.get().myLimit }; });
      handle('usage-get', () => usage.snapshot());
      handle('key-save', async (k) => {
        if (typeof k !== 'string' || k.length > 300) return { ok: false, error: 'That does not look like a key.' };
        if (!keys.valid(k)) return { ok: false, error: 'That does not look like a Google AI Studio key (it starts with AQ. or AIza).' };
        const c = await chat.checkKey(k.trim());
        if (!c.ok) return { ok: false, error: c.error };
        const r = keys.save(k); if (r.ok) send('key', status());
        return { ...r, note: c.unverified ? c.error : '' };
      });
      handle('key-remove', () => { keys.remove(); chat.newChat(); send('key', status()); return status(); });

      tray = new Tray(nativeImage.createFromPath(iconPath()).resize({ width: 16, height: 16 }));
      tray.setToolTip('TorinAI');
      tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Compact bar', click: () => setLayout('compact') }, { label: 'Full window', click: () => setLayout('work') }, { type: 'separator' }, { label: 'Quit TorinAI', click: () => { quitting = true; app.quit(); } }]));
      tray.on('click', () => setLayout(store.get().uiMode === 'work' ? 'work' : 'compact'));

      bar.once('ready-to-show', () => { if (options.hidden) return; if (store.get().uiMode === 'work') setLayout('work'); else bar.show(); });
      return api;
    },
    setLayout,
    show() { setLayout(store.get().uiMode === 'work' ? 'work' : 'compact'); },
    stop() { quitting = true; store.flush(); },
    get bar() { return bar; }, get work() { return work; }, get chat() { return chat; }, store, keys,
  };
  return api;
}

module.exports = { createApp, UI_URL, UI_FILE, KEY_PAGE };
