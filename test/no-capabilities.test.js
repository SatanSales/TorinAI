// Proof by inspection that the dangerous code is GONE, not hidden: no command execution, no automation, no browser engine for web pages,
// no file access except one tiny settings file, one network address, one bridge for TorinAI's own screens.
const test = require('node:test'); const assert = require('node:assert');
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const walk = (d, out = []) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { if (['node_modules', 'dist', 'test', '.git'].includes(f.name)) continue; const p = path.join(d, f.name); f.isDirectory() ? walk(p, out) : out.push(p); } return out; };
const all = walk(root);
const code = all.filter((f) => /\.(js|html|css|json)$/.test(f) && !/package-lock/.test(f));
const text = (f) => fs.readFileSync(f, 'utf8');
const rel = (f) => path.relative(root, f).replace(/\\/g, '/');
const rd = (p) => text(path.join(root, p));

test('the application is these files and no others', () => {
  const files = all.filter((f) => !/\.(png|ico)$/.test(f)).map(rel).sort();
  assert.deepStrictEqual(files, ['.gitattributes', '.gitignore', 'HANDOFF.md', 'README.md', 'package.json', 'src/gemini.js', 'src/keystore.js', 'src/main.js', 'src/preload.js', 'src/providers.js', 'src/start.js', 'src/store.js', 'src/usage.js', 'ui/app.js', 'ui/background.js', 'ui/bar.html', 'ui/chat.css', 'ui/desk.js', 'ui/deskbar.js', 'ui/theme.css', 'ui/usage.js']);
});
test('no way to run commands, start programs, open files, capture the screen or press keys', () => {
  const banned = /child_process|\bspawn\b|\bexecFile?\b|\bfork\(|require\(['"]os['"]\)|require\(['"]net['"]\)|require\(['"]https?['"]\)|\beval\(|new Function|powershell|cmd\.exe|SendKeys|keybd_event|SendInput|SetCursorPos|mouse_event|\.ps1|bridge\.ps1|clipboard(?!Data)|desktopCapturer|globalShortcut|autoUpdater|\.openPath|showItemInFolder|\bwebUtils\b|getPathForFile|setLoginItemSettings|powerSaveBlocker|protocol\.(handle|register)|\.debugger|WebContentsView|BrowserView|loadURL|webRequest|executeJavaScript|insertCSS|session\.fromPartition/i;
  for (const f of code) { const m = banned.exec(text(f)); assert.ok(!m, `${rel(f)} contains "${m && m[0]}"`); }
});
test('files are touched in exactly one place: the settings file (look, window position, model name, the encrypted key)', () => {
  const users = code.filter((f) => /require\(['"]fs['"]\)/.test(text(f))).map(rel);
  assert.deepStrictEqual(users, ['src/store.js']);
  const s = rd('src/store.js');
  assert.ok(/readFileSync\(file/.test(s) && /writeFileSync\(file/.test(s) && !/readdir|unlink|rm\(|rmdir|copyFile|rename/.test(s));
  assert.deepStrictEqual([...s.matchAll(/^ {2}(\w+): \(v\) =>/gm)].map((m) => m[1]).sort(), ['barAnchor', 'customUrl', 'keyEnc', 'keyring', 'model', 'models', 'myLimit', 'service', 'theme', 'uiMode', 'usage', 'workBounds']);
});
test('the only network code is gemini.js; each key goes only to its own service, in a header', () => {
  const net = code.filter((f) => /\bfetch\(|net\.fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|net\.request|doFetch/.test(text(f))).map(rel);
  assert.deepStrictEqual(net, ['src/gemini.js']);
  const g = rd('src/gemini.js');
  const { PROVIDERS } = require('../src/providers'); const site = (u) => new URL(u).hostname.split('.').slice(-2).join('.');
  for (const p of PROVIDERS.filter((x) => x.id !== 'custom')) for (const u of [p.base, p.check, p.list].filter(Boolean)) { assert.ok(u.startsWith('https://'), u); assert.ok([p.id === 'xai' ? 'x.ai' : p.id === 'gemini' ? 'googleapis.com' : p.id === 'together' ? 'together.xyz' : p.id === 'huggingface' ? 'huggingface.co' : p.id + '.' + site(u).split('.')[1]].includes(site(u)), p.id + ' ' + u); }
  assert.ok(!/[?&]key=/.test(g + rd('src/providers.js')), 'key goes in a header, never the web address');
  assert.strictEqual((g.match(/doFetch\(/g) || []).length, (g.match(/redirect: 'error'/g) || []).length, 'no redirects are followed');
  const noPrompt = (g + rd('src/providers.js')).replace(/const SYSTEM = '[^\n]*\n/, '').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  assert.ok(!/\btools\b|functionDeclarations|toolConfig|codeExecution|google_search|googleSearch|urlContext|fileData|files\.upload|cachedContent/.test(noPrompt), 'no tools of any kind are offered to the model');
  assert.ok(!/console\.|\blog\(/.test(g), 'nothing is logged');
});
test('the only things that can be opened outside the window are the services\' key pages, from a fixed list, after a click', () => {
  const uses = code.flatMap((f) => (text(f).match(/shell\.\w+\(/g) || []).map((u) => rel(f) + ':' + u));
  assert.deepStrictEqual(uses, ['src/main.js:shell.openExternal(']);
  const m = rd('src/main.js'); assert.ok(/const page = \(byId\(id\) \|\| byId\('gemini'\)\)\.page;/.test(m) && /shell\.openExternal\(page\)/.test(m));
  for (const p of require('../src/providers').PROVIDERS) assert.ok(p.id === 'custom' ? !p.page : p.page.startsWith('https://'), p.id);
});
test('service names appear only in providers.js, no stored keys other than the person\'s own encrypted one, no key-shaped text', () => {
  const names = /groq|openrouter|nvidia|cloudflare|cohere|mistral|magnitude|ollama|opencode|anthropic|openai|whisper|kokoro|piper|llama|bearer|authorization|oauth|bing/i;
  const keys = /AIza[0-9A-Za-z_-]{30,}|AQ\.[0-9A-Za-z_-]{30,}|gsk_[0-9A-Za-z]{20,}|sk-or-[0-9A-Za-z-]{10,}|nvapi-[0-9A-Za-z_-]{10,}|\bsk-[0-9A-Za-z_-]{20,}|\bgh[pousr]_[0-9A-Za-z]{20,}|eyJ[0-9A-Za-z_-]{15,}\.[0-9A-Za-z_-]{15,}/;
  for (const f of code.filter((x) => !/theme\.css$/.test(x))) { const t = text(f); const m = rel(f) === 'src/providers.js' ? null : names.exec(t); assert.ok(!m, `${rel(f)} mentions "${m && m[0]}"`); assert.ok(!keys.test(t), `${rel(f)} has key-shaped text`); }
  assert.strictEqual(code.filter((f) => /safeStorage/.test(text(f).split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n'))).map(rel).join(), 'src/main.js', 'encryption is set up in one place');
  const pj = JSON.parse(rd('package.json')); assert.ok(!pj.dependencies && !pj.optionalDependencies && Object.keys(pj.devDependencies || {}).join() === 'electron', 'electron is the only package');
});
test('window settings: sandbox on, isolation on, node off, no webview, no devtools, no remote pages', () => {
  const joined = code.map(text).join('\n');
  assert.ok(!/nodeIntegration\s*:\s*true|sandbox\s*:\s*false|contextIsolation\s*:\s*false|webSecurity\s*:\s*false|webviewTag\s*:\s*true|allowRunningInsecureContent\s*:\s*true|enableRemoteModule|nodeIntegrationInSubFrames\s*:\s*true|devTools\s*:\s*true|--remote-debugging|--inspect|appendSwitch|setCertificateVerifyProc|ignore-certificate/i.test(joined));
  const main = rd('src/main.js');
  assert.strictEqual((main.match(/preload:/g) || []).length, 1); assert.strictEqual((main.match(/new BrowserWindow\(/g) || []).length, 2, 'only TorinAI\'s two own windows exist');
  assert.ok(/uiPrefs = \{ preload: path\.join\(__dirname, 'preload\.js'\), sandbox: true, contextIsolation: true, nodeIntegration: false, devTools: false/.test(main));
  assert.ok(!/https?:\/\//.test(rd('ui/bar.html').replace(/<meta[^>]*>/g, '')), 'no web page is ever loaded into a window');
});
test('the bridge: send a message with pictures, new chat, stop, layout, window controls, theme, the key box, one fixed link; no call returns the key', () => {
  const names = [...rd('src/preload.js').matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]).sort();
  assert.deepStrictEqual(names, ['ask', 'cancel', 'drag', 'getModels', 'getSettings', 'getUsage', 'hide', 'layout', 'newChat', 'on', 'openKeyPage', 'quit', 'removeKey', 'saveKey', 'setSettings', 'size']);
  const main = rd('src/main.js');
  assert.strictEqual((main.match(/ipcMain\.on\(/g) || []).length, 1); assert.strictEqual((main.match(/ipcMain\.handle\(/g) || []).length, 1);
  assert.ok(/ipcMain\.on\(ch, \(e, \.\.\.a\) => \{ if \(!fromUi\(e\)\) return;/.test(main) && /ipcMain\.handle\(ch, \(e, \.\.\.a\) => \{ if \(!fromUi\(e\)\) throw/.test(main));
  assert.ok(/fromUi = \(e\) => uiContents\(\)\.includes\(e\.sender\) && e\.senderFrame && String\(e\.senderFrame\.url\)\.startsWith\(UI_URL\)/.test(main));
  const returns = [...main.matchAll(/handle\('([\w-]+)', [^\n]*/g)].map((m) => m[0]).join('\n');
  assert.ok(!/return keys\.get\(|=> keys\.get|getKey/.test(returns), 'no handler returns the key');
  assert.ok(/status = \(\) => \(\{ hasKey: keys\.has\(active\(\)\), encrypted: keys\.encryptionAvailable\(\), model/.test(main), 'the screen only learns whether a key exists');
  assert.ok(!/send\([^)]*keys\.get/.test(main));
});
test('text that comes from the AI is only shown as text', () => {
  const ui = rd('ui/app.js') + rd('ui/deskbar.js') + rd('ui/desk.js') + rd('ui/usage.js');
  for (const bad of ['insertAdjacentHTML', 'document.write', 'outerHTML']) assert.ok(!ui.includes(bad), bad);
  const a = rd('ui/app.js');
  assert.ok(!/innerHTML/.test(a) && !/innerHTML/.test(rd('ui/usage.js')), 'no innerHTML');
  assert.ok(/pending\.textContent = m\.text/.test(a) && /el\.appendChild\(document\.createTextNode/.test(a));
  assert.ok(!/document\.cookie|localStorage\.setItem\('(key|apikey)/i.test(a), 'the key is never stored by the screen');
});
test('TorinAI\'s own page loads only its own files (strict CSP: no outside connections, no outside pictures)', () => {
  const html = rd('ui/bar.html');
  assert.ok(/default-src 'none'/.test(html) && /script-src 'self'/.test(html) && /img-src 'self' data:/.test(html) && !/unsafe-eval|onclick=|connect-src/.test(html.replace(/<meta[^>]*>/g, '')));
  assert.ok(/<input id="keybox" type="password"/.test(html), 'the key box hides what is typed');
});
test('the old controls are gone from the screen: no microphone, live voice, mode, provider, browser panel, quick commands, tasks, workflows, reminders, usage', () => {
  const h = rd('ui/bar.html');
  for (const id of ['mic', 'live', 'mode', 'prov', 'tools', 'bbtn', 'bpanel', 'hub', 'steps', 'suggest', 'heard', 'approve']) assert.ok(!new RegExp(`id="${id}"`).test(h), id);
  for (const view of ['tasks', 'workflows', 'reminders', 'usage']) assert.ok(!new RegExp(`data-view="${view}"`).test(h), view);
});
