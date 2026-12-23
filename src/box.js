// The sealed box for small programs the AI writes. Each run gets a new hidden page of its own in Chromium's sandbox: no preload, no Node, its own
// empty session in memory, a page rule that forbids every connection, a dead end as network, and a request filter that refuses everything.
// The program itself runs in a worker inside that page. After 5 seconds, or above 400 MB, the whole page is ended.
const path = require('path');
const PAGE = path.join(__dirname, '..', 'ui', 'box.html'), SECONDS = 5, MEMORY = 400 * 1024, OUT = 12000;
function createBox({ BrowserWindow, session, app, seconds = SECONDS }) {
  let count = 0, tested = null;
  async function once(code, docs, signal) {
    const ses = session.fromPartition('box-' + process.pid + '-' + ++count, { cache: false }); // no "persist:", so it is only in memory
    ses.setPermissionRequestHandler((_w, _p, cb) => cb(false)); ses.setPermissionCheckHandler(() => false); ses.on('will-download', (e) => e.preventDefault());
    const page = require('url').pathToFileURL(PAGE).href; ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !(d.url === page && d.resourceType === 'mainFrame') && !d.url.startsWith('blob:') }));
    await ses.setProxy({ mode: 'fixed_servers', proxyRules: 'http://127.0.0.1:9', proxyBypassRules: '<-loopback>' });
    const w = new BrowserWindow({ show: false, width: 200, height: 100, focusable: false, skipTaskbar: true, title: 'TorinAI box', webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, devTools: false, webviewTag: false, backgroundThrottling: false, spellcheck: false } });
    const wc = w.webContents; wc.setWindowOpenHandler(() => ({ action: 'deny' })); wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp'); let clock = null, watch = null, stop = null; const mine = () => { const pid = wc.isDestroyed() ? 0 : wc.getOSProcessId(); return app.getAppMetrics().find((x) => x.pid === pid); };
    try {
      await w.loadFile(PAGE); wc.on('will-navigate', (e) => e.preventDefault()); wc.on('will-frame-navigate', (e) => e.preventDefault());
      const end = new Promise((done) => {
        clock = setTimeout(() => done({ error: 'The program ran longer than ' + seconds + ' seconds and was stopped.' }), seconds * 1000);
        watch = setInterval(() => { const m = mine(); if (m && m.memory.workingSetSize > MEMORY) done({ error: 'The program used too much memory and was stopped.' }); }, 100);
        wc.on('render-process-gone', () => done({ error: 'The program used too much memory and was stopped.' })); stop = () => done({ error: 'Stopped.' }); if (signal) signal.addEventListener('abort', stop, { once: true });
      });
      const m = mine(), walls = !!m && m.sandboxed === true && m.integrityLevel === 'untrusted'; // what Windows itself says about this process
      // the program goes in as a quoted text; only box.html's own function is called
      const r = await Promise.race([end, wc.executeJavaScript(`go(${JSON.stringify(String(code))}, ${JSON.stringify(docs)})`).catch(() => ({ error: 'The program could not be started.' }))]);
      return { walls, out: typeof (r && r.out) === 'string' ? r.out.slice(0, OUT) : '', error: r && r.error ? String(r.error).slice(0, 300) : '' };
    } finally { clearTimeout(clock); clearInterval(watch); if (signal && stop) signal.removeEventListener('abort', stop); if (!w.isDestroyed()) w.destroy(); }
  }
  // before the first program: is the box really shut? If anything gets out, or cannot be tested, no program is run
  const TEST = `const r = []; const t = async (n, f) => { try { await f(); r.push(n + ' open'); } catch { r.push(n + ' shut'); } };
await t('web', () => fetch('https://example.com/')); await t('pc', () => fetch('http://127.0.0.1:9/')); await t('files', () => fetch('file:///C:/Windows/win.ini')); await t('import', () => importScripts('file:///C:/Windows/win.ini'));
await t('socket', () => new Promise((a, b) => { const s = new WebSocket('ws://127.0.0.1:9'); s.onopen = a; s.onerror = b; })); await t('node', () => { if (typeof require === 'undefined' && typeof process === 'undefined') throw 0; }); await t('app', () => { if (typeof api === 'undefined' && typeof window === 'undefined') throw 0; }); print(r.join(','));`;
  async function test() { const r = await once(TEST, []).catch(() => ({ out: '' })); tested = { at: Date.now(), ok: r.walls === true && r.out === ['web', 'pc', 'files', 'import', 'socket', 'node', 'app'].map((n) => n + ' shut').join(','), says: (r.walls ? 'sandboxed process,' : 'NOT a sandboxed process,') + r.out || r.error || '' }; return tested; }
  return {
    test, state: () => tested && { at: tested.at, ok: tested.ok },
    async run(code, docs, signal) { if (!tested || !tested.ok) await test(); if (!tested.ok) return { error: 'The sealed box did not pass its own test, so nothing was run.' }; return once(code, docs, signal); },
  };
}
module.exports = { createBox };
