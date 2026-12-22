// New versions of TorinAI. An installed copy looks at the project's own releases (the address is fixed in package.json), fetches a newer
// installer in the background, checks its SHA-512 fingerprint, and installs it when the person quits TorinAI or presses "Restart now".
// Nothing about the person is sent. A copy that runs from the code has nothing to update and never looks.
const FIRST = 20000, AGAIN = 6 * 3600000;
function createUpdates({ installed, load = () => require('electron-updater').autoUpdater, auto = () => true, tell = () => {}, first = FIRST, again = AGAIN }) {
  let up = null, s = { state: installed ? 'idle' : 'code', version: '', percent: 0 }, t1 = null, t2 = null;
  const set = (x) => { s = { ...s, ...x }; tell(s); };
  function ready() {
    if (up) return up; up = load(); up.logger = null; up.autoDownload = true; up.autoInstallOnAppQuit = true; up.allowDowngrade = false; up.allowPrerelease = false;
    const v = (i) => String((i && i.version) || '').slice(0, 30);
    up.on('update-available', (i) => set({ state: 'getting', version: v(i), percent: 0 }));
    up.on('download-progress', (p) => { const n = Math.floor((p && p.percent) || 0); if (n !== s.percent) set({ percent: n }); });
    up.on('update-not-available', () => set({ state: 'latest' })); up.on('update-downloaded', (i) => set({ state: 'ready', version: v(i), percent: 100 }));
    up.on('error', () => { if (s.state !== 'ready') set({ state: 'failed' }); });
    return up;
  }
  async function check() {
    if (!installed || ['checking', 'getting', 'ready'].includes(s.state)) return s; set({ state: 'checking' });
    try { const r = await ready().checkForUpdates(); if (r && r.downloadPromise) r.downloadPromise.catch(() => {}); if (!r && s.state === 'checking') set({ state: 'failed' }); } catch { if (s.state !== 'ready') set({ state: 'failed' }); }
    return s;
  }
  const byItself = () => { if (auto()) check(); };
  return {
    start() { if (!installed) return; t1 = setTimeout(byItself, first); t2 = setInterval(byItself, again); for (const t of [t1, t2]) if (t.unref) t.unref(); },
    check, get: () => s,
    install() { if (s.state === 'ready') up.quitAndInstall(true, true); }, // no questions, and TorinAI opens again by itself
    stop() { clearTimeout(t1); clearInterval(t2); },
  };
}
module.exports = { createUpdates };
