// The real thing, for GitHub's own throwaway computer only: installs an OLD TorinAI, lets it find the NEW installer on a pretend release page on that
// computer, lets it update itself, and checks that the new version runs and the settings are still there.
//   node test/harness/update-check.js <folder with the old installer> <folder with the new installer and latest.yml>
if (!process.env.GITHUB_ACTIONS) { console.log('This installs programs, so it runs only on GitHub.'); process.exit(1); }
const { execFileSync, spawn } = require('child_process'); const fs = require('fs'), path = require('path'), http = require('http');
const [old, fresh] = process.argv.slice(2).map((d) => path.resolve(d)), home = path.join(process.env.LOCALAPPDATA, 'Programs', 'torinai'), exe = path.join(home, 'TorinAI.exe'), WANT = require('../../package.json').version;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), say = (t) => console.log(new Date().toISOString().slice(11, 19), t), fail = (t) => { console.error('FAILED: ' + t); process.exit(1); };
const until = async (what, f, ms) => { const e = Date.now() + ms; for (;;) { let v = null; try { v = await f(); } catch {} if (v) return v; if (Date.now() > e) fail(what); await sleep(1000); } };
const running = () => /TorinAI\.exe/i.test(execFileSync('tasklist', ['/FI', 'IMAGENAME eq TorinAI.exe']).toString());
const end = async () => { try { execFileSync('taskkill', ['/F', '/T', '/IM', 'TorinAI.exe'], { stdio: 'ignore' }); } catch {} await until('TorinAI did not close', () => !running(), 20000); };
let id = 0; async function ask(code) { // speaks to TorinAI's own screen
  const list = await (await fetch('http://127.0.0.1:9444/json')).json(), t = list.find((x) => x.type === 'page' && /bar\.html/.test(x.url)); if (!t) return null;
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  const r = await new Promise((res) => { const n = ++id; ws.onmessage = (m) => { const j = JSON.parse(m.data); if (j.id === n) res(j); }; ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression: code, awaitPromise: true, returnByValue: true } })); setTimeout(() => res(null), 5000); }); ws.close(); return r && r.result && r.result.result ? r.result.result.value : null;
}
const open = () => { const p = spawn(exe, ['--remote-debugging-port=9444'], { detached: true, stdio: 'ignore' }); p.unref(); };
(async () => {
  const asked = []; http.createServer((q, s) => { const f = path.join(fresh, path.basename(decodeURIComponent(q.url.split('?')[0]))); asked.push(q.url.split('?')[0]); if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-length': fs.statSync(f).size }); fs.createReadStream(f).pipe(s); }).listen(8099, '127.0.0.1');
  execFileSync(path.join(old, 'TorinAI-Setup.exe'), ['/S'], { timeout: 180000 }); await until('the old version was not installed', () => fs.existsSync(exe), 60000); await sleep(3000); await end(); say('old version installed');
  const feed = path.join(home, 'resources', 'app-update.yml'), was = fs.readFileSync(feed, 'utf8'); if (!/owner: SatanSales/.test(was) || !/repo: TorinAI/.test(was)) fail('the installed copy does not point at the project');
  fs.writeFileSync(feed, 'provider: generic\nurl: http://127.0.0.1:8099\nupdaterCacheDirName: torinai-updater\n');
  open(); const v0 = await until('the old version did not start', () => ask('window.appVersion'), 60000); if (v0 === WANT) fail('the old version is not old'); say('running ' + v0); await ask("window.api.setSettings({ theme: 'light' }).then(() => 1)");
  await until('it did not find and fetch the new version by itself; asked for ' + asked.join(), async () => (await ask('window.api.getUpdate().then((u) => u.state)')) === 'ready', 120000); say('new version fetched by itself');
  if (!/New version|new version/.test(await ask("document.getElementById('log').textContent"))) fail('the person was not told');
  await ask("window.api.update('install'), 1"); await until('the new version was not installed', () => fs.readFileSync(path.join(home, 'resources', 'app.asar')).includes(`"version": "${WANT}"`) || fs.readFileSync(path.join(home, 'resources', 'app.asar')).includes(`"version":"${WANT}"`), 120000); say('installed'); await until('TorinAI did not open again by itself', running, 60000); say('opened again by itself');
  await sleep(3000); await end(); open(); const v1 = await until('the new version did not start', () => ask('window.appVersion'), 60000), th = await ask('window.api.getSettings().then((s) => s.theme)'); if (v1 !== WANT) fail('still version ' + v1); if (th !== 'light') fail('the settings were lost'); say('running ' + v1 + ', settings kept'); await end(); console.log('UPDATE WORKS'); process.exit(0);
})().catch((e) => fail(e.stack));
