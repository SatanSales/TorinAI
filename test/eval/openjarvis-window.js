// The parts of the benchmark that need the real windows. Run with Electron, one part at a time:
//   electron test/eval/openjarvis-window.js fallback <out.json>   (C: no connection, used-up keys, a stopped model program, weak and strong PCs)
//   electron test/eval/openjarvis-window.js boot <out.json> [bar|work]   (E: start, memory, and what it takes while nothing is done)
// Everything a service would say comes from this file. No key is real and nothing goes online.
const t0 = Date.now(); const { app } = require('electron'); const fs = require('fs'), os = require('os'), path = require('path');
const [part, outFile, which = 'bar'] = process.argv.slice(2), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'torin-win-')); app.setPath('userData', dir); app.on('window-all-closed', () => {});
const crashes = []; process.on('uncaughtException', (e) => crashes.push(String(e.stack).slice(0, 300))); process.on('unhandledRejection', (e) => crashes.push(String(e && e.stack).slice(0, 300)));
const end = (o) => { fs.writeFileSync(outFile, JSON.stringify(o, null, 1)); app.exit(0); };
const GOOD = 'AIza' + 'x'.repeat(35), full = (id) => JSON.stringify({ error: { message: 'quota', details: [{ violations: [{ quotaId: id, quotaValue: '20' }] }] } });

// ---- C ----
const HARDWARE = { 'no answer from the hardware script': null, 'an empty answer': {}, 'nonsense': { ramTotal: 'many', gpus: 'none' }, 'old laptop, 4 GB, no card': { ramTotal: 4 * 2 ** 30, ramFree: 1.2 * 2 ** 30, cores: 2, threads: 4, diskFree: 20 * 2 ** 30, gpus: [{ name: 'Intel(R) HD Graphics 620', vram: 128 * 2 ** 20 }] }, 'laptop, 8 GB, no card': { ramTotal: 8 * 2 ** 30, ramFree: 5 * 2 ** 30, cores: 4, threads: 8, diskFree: 100 * 2 ** 30, gpus: [{ name: 'Intel(R) Iris(R) Xe Graphics', vram: 2 ** 30 }] },
  '16 GB, 4 GB card': { ramTotal: 16 * 2 ** 30, ramFree: 10 * 2 ** 30, cores: 6, threads: 12, diskFree: 200 * 2 ** 30, gpus: [{ name: 'NVIDIA GeForce GTX 1650', vram: 4 * 2 ** 30, free: 3.6 * 2 ** 30 }] }, '32 GB, 12 GB card': { ramTotal: 32 * 2 ** 30, ramFree: 22 * 2 ** 30, cores: 8, threads: 16, diskFree: 500 * 2 ** 30, gpus: [{ name: 'NVIDIA GeForce RTX 5070', vram: 12 * 2 ** 30, free: 11 * 2 ** 30 }] }, '64 GB, 24 GB card': { ramTotal: 64 * 2 ** 30, ramFree: 50 * 2 ** 30, cores: 16, threads: 32, diskFree: 900 * 2 ** 30, gpus: [{ name: 'NVIDIA GeForce RTX 4090', vram: 24 * 2 ** 30, free: 23 * 2 ** 30 }] } };
// key: a saved online key. pc: a model on this PC is set up. first: the service in use. want: who has to answer, or 'told' for a plain message
const CASES = [
  { name: 'no connection, a model on this PC is there', key: true, pc: true, online: 'offline', want: 'pc' },
  { name: 'the allowance of the day is used up, a model on this PC is there', key: true, pc: true, online: 'day', want: 'pc' },
  { name: 'the allowance of the minute is used up, a model on this PC is there', key: true, pc: true, online: 'minute', want: 'pc' },
  { name: 'the service is overloaded, a model on this PC is there', key: true, pc: true, online: 'busy', want: 'pc' },
  { name: 'the key was refused: the person has to hear that', key: true, pc: true, online: 'refused', want: 'told', says: /key/i },
  { name: 'all is well: the chosen service answers', key: true, pc: true, online: 'ok', want: 'online' },
  { name: 'no connection, nothing else is there', key: true, pc: false, online: 'offline', want: 'told', says: /connect/i },
  { name: 'the allowance is used up, nothing else is there', key: true, pc: false, online: 'day', want: 'told', says: /allowance/i },
  { name: 'the model program is stopped: nothing goes online by itself', key: true, pc: true, first: 'local', online: 'ok', local: 'offline', want: 'told', says: /this PC/i, never: 'online' },
  { name: 'no connection, and the model program is stopped too', key: true, pc: true, online: 'offline', local: 'offline', want: 'told', says: /connect|this PC/i },
];
async function fallback() {
  const { readHardware, recommend } = require('../../src/recommend'), hardware = {}; for (const [n, j] of Object.entries(HARDWARE)) { try { const h = readHardware(j), r = h && recommend(h); hardware[n] = r ? r.models.map((m) => m.rank + ': ' + m.id + ' (' + m.runs.split(':')[0].split(' (')[0] + ')').join(', ') || 'nothing fits, said so' : 'not known, said so'; } catch (e) { hardware[n] = 'CRASH ' + e.message; } }
  const { createApp } = require('../../src/main'); let c = CASES[0], sent = [], firstAt = 0;
  const sse = (text, kind) => new Response((kind === 'openai' ? 'data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\n\ndata: ' + JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] }) : 'data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] })) + '\n\n');
  const fetchImpl = async (u, o = {}) => {
    const pc = String(u).startsWith('http://127.0.0.1:11434'), how = pc ? c.local || 'ok' : c.online; if (o.body) sent.push(pc ? 'pc' : 'online'); if (how === 'offline') throw new TypeError('fetch failed');
    if (!o.body) return Response.json(pc ? { data: [{ id: 'small:4b' }] } : { models: ['gemini-flash-latest', 'gemini-flash-lite-latest'].map((n) => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) });
    if (how === 'day') return new Response(full('GenerateRequestsPerDayPerProjectPerModel-FreeTier'), { status: 429 }); if (how === 'minute') return new Response(full('GenerateRequestsPerMinutePerProjectPerModel-FreeTier'), { status: 429 }); if (how === 'busy') return new Response('{"error":{"message":"overloaded"}}', { status: 503 }); if (how === 'refused') return new Response('{"error":{"message":"API key not valid. Please pass a valid API key."}}', { status: 400 });
    if (!firstAt) firstAt = Date.now(); return pc ? sse('ANSWER FROM PC', 'openai') : sse('ANSWER FROM ONLINE'); };
  const rows = [];
  for (const x of CASES) {
    c = x; sent = []; firstAt = 0; const d = fs.mkdtempSync(path.join(os.tmpdir(), 'torin-fb-')), ui = createApp({ dataDir: d, fetchImpl, hidden: true, askOpen: async () => false }); await ui.start(); if (x.key) ui.keys.save(GOOD, 'gemini'); if (x.pc) ui.store.set({ models: { local: 'small:4b' } }); ui.store.set({ service: x.first || 'gemini' });
    const J = (code) => ui.bar.webContents.executeJavaScript(code, true); await J("new Promise((r) => (document.readyState === 'complete' ? r(1) : addEventListener('load', () => r(1))))"); await sleep(700); const n = crashes.length, at = Date.now();
    await J("cmd.value = 'What is a good name for a cat?'; submit(); 1"); let log = ''; for (;;) { await sleep(60); log = await J("document.getElementById('log').innerText"); if ((!(await J('busy')) && !(await J('pending')) && sent.length) || Date.now() - at > 60000) break; } await sleep(150); log = await J("document.getElementById('log').innerText");
    const who = /ANSWER FROM PC/.test(log) ? 'pc' : /ANSWER FROM ONLINE/.test(log) ? 'online' : 'told', ok = who === x.want && (!x.says || x.says.test(log)) && !(x.never && sent.includes(x.never)) && crashes.length === n;
    rows.push({ name: x.name, ok, who, want: x.want, secs: firstAt ? Math.round((firstAt - at) / 100) / 10 : null, requests: sent.join(' '), crashed: crashes.length - n, log: log.replace(/\s+/g, ' ').slice(-260) }); ui.stop(); for (const w of [ui.bar, ui.work]) if (w && !w.isDestroyed()) w.destroy(); for (const ch of require('electron').ipcMain.eventNames()) { require('electron').ipcMain.removeAllListeners(ch); } for (const ch of ui.channels || HANDLED) try { require('electron').ipcMain.removeHandler(ch); } catch {} 
  }
  end({ right: rows.filter((r) => r.ok).length + ' of ' + rows.length, answered: rows.filter((r) => r.want === 'pc' && r.who === 'pc').length + ' of ' + rows.filter((r) => r.want === 'pc').length, crashes, hardware, rows });
}
// the names handled in main.js, so that one run can start the app more than once
const HANDLED = [...fs.readFileSync(path.join(__dirname, '../../src/main.js'), 'utf8').matchAll(/\bhandle\('([\w-]+)'/g)].map((m) => m[1]);

// ---- E ----
async function boot() {
  const made = process.getCreationTime ? process.getCreationTime() : t0, { createApp } = require('../../src/main'), loaded = Date.now(), ui = createApp({ dataDir: dir, fetchImpl: async () => { throw new TypeError('fetch failed'); } }); if (which === 'work') ui.store.set({ uiMode: 'work' }); await ui.start();
  const seen = () => (which === 'work' ? ui.work && ui.work.isVisible() : ui.bar.isVisible()); while (!seen()) await sleep(5); const shown = Date.now(); await sleep(8000);
  const cpu = () => app.getAppMetrics().reduce((n, p) => n + (p.cpu.cumulativeCPUUsage || 0), 0), a = cpu(), from = Date.now(); await sleep(10000); const used = cpu() - a, secs = (Date.now() - from) / 1000, m = app.getAppMetrics();
  const w = which === 'work' ? ui.work : ui.bar, dom = await w.webContents.executeJavaScript("({ nodes: document.querySelectorAll('*').length, ready: document.readyState, utils: [...document.querySelectorAll('[data-util], .ucard, .util')].length })"); ui.stop();
  end({ which, shownMs: Math.round(shown - made), modulesMs: loaded - t0, privateMB: Math.round(m.reduce((n, p) => n + (p.memory.privateBytes || 0), 0) / 1024), mainMB: Math.round((m.find((p) => p.type === 'Browser').memory.privateBytes || 0) / 1024), processes: m.length, idleCpuPct: Math.round(1000 * used / secs) / 10, dom, crashes });
}
app.whenReady().then(part === 'boot' ? boot : fallback).catch((e) => end({ crash: e.stack, crashes }));
