// Proof by inspection: in a chat the AI can only chat, and in a task it can only ask for the few fixed tools in src/capabilities.js. Nothing it writes
// can reach a command, an existing file, the keyboard or the screen. What the PERSON can do (microphone, music buttons) each lives in one small file.
const test = require('node:test'); const assert = require('node:assert');
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const walk = (d, out = []) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { if (['node_modules', 'dist', 'dist-old', 'test', '.git'].includes(f.name)) continue; const p = path.join(d, f.name); f.isDirectory() ? walk(p, out) : out.push(p); } return out; };
const all = walk(root);
const code = all.filter((f) => /\.(js|html|css|json)$/.test(f) && !/package-lock/.test(f) && !/[\\/]ui[\\/]vendor[\\/]/.test(f)); // the drawing library is checked by its exact checksum instead
const text = (f) => fs.readFileSync(f, 'utf8');
const rel = (f) => path.relative(root, f).replace(/\\/g, '/');
const rd = (p) => text(path.join(root, p));

test('the application is these files and no others', () => {
  const files = all.filter((f) => !/\.(png|webp|webm|ico)$|package-lock\.json$/.test(f)).map(rel).sort();
  assert.deepStrictEqual(files, ['.gitattributes', '.github/workflows/installer.yml', '.gitignore', 'HANDOFF.md', 'README.md', 'native/guide.ps1', 'native/media.ps1', 'native/paper.ps1', 'native/windows.ps1', 'package.json', 'src/agent.js', 'src/archive.js', 'src/audit.js', 'src/box.js', 'src/broker.js', 'src/calendar.js', 'src/capabilities.js', 'src/capture.js', 'src/chats.js', 'src/clips.js', 'src/engine.js', 'src/files.js', 'src/gemini.js', 'src/guide.js', 'src/helper.js', 'src/hidden.js', 'src/keep.js', 'src/keystore.js', 'src/layouts.js', 'src/main.js', 'src/marks.js', 'src/measure.js', 'src/memory.js', 'src/models.js', 'src/net.js', 'src/nowplaying.js', 'src/pdf.js', 'src/permissions.js', 'src/planner.js', 'src/preload.js', 'src/providers.js', 'src/recall.js', 'src/report.js', 'src/schedule.js', 'src/skills.js', 'src/sorter.js', 'src/start.js', 'src/store.js', 'src/tools.js', 'src/updates.js', 'src/usage.js', 'src/utils.js', 'src/vault.js', 'src/web.js', 'ui/agent.css', 'ui/agent.js', 'ui/app.js', 'ui/audio.js', 'ui/background.js', 'ui/bar.html', 'ui/box.html', 'ui/call.js', 'ui/chat.css', 'ui/desk.js', 'ui/deskbar.js', 'ui/diff.js', 'ui/dock-avatar.js', 'ui/ear.js', 'ui/edge.html', 'ui/format.js', 'ui/glass.css', 'ui/hudmedia.js', 'ui/mark.html', 'ui/measure.js', 'ui/memory.js', 'ui/motion.js', 'ui/palette.css', 'ui/particles.js', 'ui/pixels.js', 'ui/planner.js', 'ui/polish.css', 'ui/reader.html', 'ui/report.html', 'ui/rich.js', 'ui/samurai.css', 'ui/scene.css', 'ui/security.js', 'ui/skills.js', 'ui/space/gate.js', 'ui/space/gates.js', 'ui/space/scene.js', 'ui/space/sky.js', 'ui/space/weather.js', 'ui/theme.css', 'ui/updates.js', 'ui/usage.js', 'ui/utilities.js', 'ui/utils/audio.js', 'ui/utils/clip.js', 'ui/utils/files.js', 'ui/utils/guide.js', 'ui/utils/voice.js', 'ui/utils/windows.js', 'ui/vendor/three.LICENSE.txt', 'ui/vendor/three.core.js', 'ui/vendor/three.module.js', 'ui/voice.js']);
});
test('the drawing library is the published three 0.188.0, unchanged, and only the scene of the full window uses it', () => {
  const sum = (f) => require('crypto').createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex');
  assert.strictEqual(sum('ui/vendor/three.core.js'), 'd1b39908842386771ba74ea324af1e0e9778f9c3667a95fb2e4bef07038519a7'); assert.strictEqual(sum('ui/vendor/three.module.js'), '39285d39d35cc2200d6f702a4ecdd72289ee905fdc47efee823b3b254221e25d');
  assert.deepStrictEqual(code.filter((f) => /vendor\//.test(text(f))).map(rel), ['ui/space/gate.js', 'ui/space/scene.js', 'ui/space/sky.js', 'ui/space/weather.js']);
  assert.deepStrictEqual(code.filter((f) => /space\/scene\.js'/.test(text(f))).map(rel), ['ui/particles.js']); assert.ok(/if \(work\) import\('\.\/space\/scene\.js'\)/.test(rd('ui/particles.js')), 'the floating bar never loads the scene');
  const a = rd('ui/dock-avatar.js'); assert.ok(!/innerHTML|https?:|FileLoader|vendor|webgl|\bapi\.(?!on\('chat'|newChat\(\))/i.test(a), 'the pill draws, looks, starts a new chat and presses buttons that already exist'); for (const c of ['idle', 'waking', 'working', 'making', 'milestone']) for (const t of ['autumn', 'winter', 'gilded', 'emerald']) assert.ok(fs.existsSync(path.join(root, 'assets/samurai', c + '-' + t + '.webm')), c + '-' + t);
  assert.ok(/getContext\('2d'\)/.test(a) && /#sam \{[^}]*-webkit-app-region: no-drag/.test(rd('ui/samurai.css')));
  for (const n of ['gate', 'scene', 'sky', 'weather']) assert.ok(!/window\.api|localStorage|innerHTML|https?:|TextureLoader|FileLoader|ImageLoader/.test(rd('ui/space/' + n + '.js')), n + ' only draws');
  assert.ok(/^(\/\/.*\n)+export const GATES = \{\n(  [a-z]+: 'data:image\/png;base64,[A-Za-z0-9+\/=]+',\n)+\};\n$/.test(rd('ui/space/gates.js')), 'the painted gates are pictures and nothing else');
  for (const t of ['autumn', 'gilded', 'winter', 'emerald']) for (const p of ['lake', 'audio', 'bar', 'guide', 'files', 'windows', 'clip']) assert.ok(fs.existsSync(path.join(root, 'assets/scene', t + '-' + p + '.webp')), t + '-' + p);
});
test('no way to run commands, start programs, open files, capture the screen or press keys', () => {
  const banned = /child_process|\bspawn\b|\bexecFile?\b|\bfork\(|require\(['"]os['"]\)|require\(['"]net['"]\)|require\(['"]https?['"]\)|\beval\(|new Function|powershell|cmd\.exe|SendKeys|keybd_event|SendInput|SetCursorPos|mouse_event|\.ps1|bridge\.ps1|clipboard(?!Data)|desktopCapturer|globalShortcut|autoUpdater|\.openPath|showItemInFolder|\bwebUtils\b|getPathForFile|setLoginItemSettings|powerSaveBlocker|protocol\.(handle|register)|\.debugger|WebContentsView|BrowserView|loadURL|webRequest|executeJavaScript|insertCSS|session\.fromPartition/i;
  const allowed = { 'src/box.js': /webRequest|executeJavaScript|session\.fromPartition/g, 'src/net.js': /require\('https'\)|require\('net'\)/g, 'src/updates.js': /autoUpdater/g, 'src/capture.js': /desktopCapturer/g, 'src/nowplaying.js': /child_process|\bspawn\b|powershell|\.ps1/gi, 'src/helper.js': /child_process|\bspawn\b|powershell|\.ps1/gi, 'src/clips.js': /clipboard/gi, 'src/utils.js': /clipboard/g, 'src/files.js': /showItemInFolder/g, 'src/main.js': /clipboard|showItemInFolder/gi, 'ui/utilities.js': /clipboard/g, 'ui/utils/clip.js': /clipboard/gi };
  for (const f of code) assert.ok(!/navigator\s*\.\s*clipboard|clipboard\s*\.\s*read(?!Text\(\)\.catch|\(\)\) if)/.test(text(f)), rel(f) + ' reads the clipboard another way');
  for (const f of code) { const m = banned.exec(text(f).replace(allowed[rel(f)] || /$^/, '')); assert.ok(!m, `${rel(f)} contains "${m && m[0]}"`); }
});
test('the music helper is one fixed script that takes five fixed words; nothing else can be started', () => {
  const n = rd('src/nowplaying.js'), { word } = require('../src/nowplaying');
  assert.strictEqual((n.match(/spawn\(/g) || []).length, 1); assert.ok(/spawn\(SHELL, \['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT\]/.test(n) && !/shell:/.test(n));
  for (const bad of [null, {}, { do: 'exit' }, { do: 'toggle\nseek 1' }, { do: 'run', n: 'calc' }]) assert.strictEqual(word(bad), '');
  assert.strictEqual(word({ do: 'vol', n: '9; calc' }), 'vol 0'); assert.strictEqual(word({ do: 'vol', n: 900 }), 'vol 100'); assert.strictEqual(word({ do: 'seek', n: 12.4 }), 'seek 12');
  const s = rd('native/media.ps1'); assert.ok(!/Invoke-Expression|\biex\b|Start-Process|Invoke-WebRequest|Net\.|Set-Content|Out-File|Remove-Item|SendKeys|keybd_event|DllImport|Registry/i.test(s));
});
test('only the one window picked for a call can be seen, handed out once, never a whole screen; sound only for TorinAI\'s own screens; never a camera', () => {
  const c = rd('src/capture.js'), m = rd('src/main.js');
  assert.ok(/const w = shared\(req\.frame\); if \(w\) cb\(\{ video: w \}\); else if \(isOurs\(req\.frame\)\) cb\(\{ video: req\.frame, audio: 'loopback' \}\); else cb\(\{\}\)/.test(c)); assert.ok(/t\.every\(\(x\) => x === 'audio'\)/.test(m) && /cb\(ours\(wc\) &&/.test(m));
  for (const f of code) assert.ok(!/api\.screenshot|id="shot"/.test(text(f)) && (rel(f) === 'src/capture.js' || !/desktopCapturer/.test(text(f))), rel(f));
  assert.ok(/types: \['window'\]/.test(c) && !/'screen'/.test(c), 'whole screens are never offered');
  assert.ok(/if \(!sharing \|\| !guide\.active\(\) \|\| !bar \|\| frame !== bar\.webContents\.mainFrame\) return null; const s = sharing; sharing = null; return s;/.test(m));
  assert.ok(!/screenshot|transcribe|media\./.test(rd('src/gemini.js').replace(/const SYSTEM = [^\n]*/, '').replace(/async function transcribe|listModels, transcribe/g, '')), 'the chat engine cannot reach them');
});
test('personal things need the person\'s permission, checked in the main process', () => {
  const m = rd('src/main.js'); assert.ok(/p === 'display-capture' && \(may\.sound\(\) \|\| may\.call\(\)\)/.test(m) && (m.match(/soundOnly\(d\) && \(may\.mic\(\) \|\| may\.call\(\) \|\| may\.talk\(\)\)/g) || []).length === 2 && /if \(!utils\.can\('voice', 'microphone'\)\) return/.test(m) && /!utils\.can\('audio', 'media'\)\) return; else if \(p && p\.do === 'on'\)/.test(m));
  assert.ok(/call: \(\) => utils\.can\('guide', 'call'\) && guide\.active\(\)/.test(m) && /if \(!guide\.talking\(\) && !utils\.can\('guide', 'call'\)\) guide\.stop\(\)/.test(m));
  assert.ok(/talk: \(\) => store\.get\(\)\.calls && guide\.talking\(\)/.test(m) && /if \(keys\.has\(LIVE\.id\) && !store\.get\(\)\.calls\) return \{ ask: true \}/.test(m) && /calls: false, known: null, backup: 'ask' \}\)/.test(rd('src/store.js')), 'a voice call uses the microphone only after a yes, and only while it runs');
  for (const n of ['files', 'windows', 'clip', 'audio', 'voice', 'guide']) assert.ok(!/window\.api|localStorage|setInterval\([^)]*\);?\s*$|\beval\b|new Function/m.test(rd('ui/utils/' + n + '.js')), n + ' reaches only its own things');
  assert.deepStrictEqual(Object.keys(require('../src/utils').KNOWN).sort(), fs.readdirSync(path.join(root, 'ui/utils')).map((f) => f.replace('.js', '')).sort(), 'every utility is registered');
});
test('the file workshop opens only picked files, never deletes or writes over; the Windows helpers are three fixed scripts', () => {
  const f = rd('src/files.js'), h = rd('src/helper.js'); assert.ok(!/unlink|rmSync|rmdir|copyFile|readdir|appendFile/.test(f) && (f.match(/writeFileSync\(/g) || []).length === 1 && /writeFileSync\(p, data, \{ flag: 'wx' \}\)/.test(f)); assert.ok(!/require\('(fs|child_process|electron)'\)/.test(rd('src/pdf.js') + rd('src/archive.js') + rd('src/hidden.js') + rd('src/layouts.js') + rd('src/clips.js')));
  assert.strictEqual((h.match(/spawn\(/g) || []).length, 1); assert.ok(/spawn\(SHELL, \['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', fileOf\(name\)\]/.test(h) && !/shell:/.test(h) && /SCRIPTS = Object\.freeze\(\{ paper: 'paper\.ps1', windows: 'windows\.ps1', guide: 'guide\.ps1' \}\)/.test(h));
  assert.ok(!/SetWindowPos|ShowWindow|InvokePattern|SetFocus|SetValue|GetCurrentPattern|ValuePattern/.test(rd('native/guide.ps1')), 'the guide helper only looks');
  for (const s of ['paper', 'windows', 'guide']) assert.ok(!/Invoke-Expression|\biex\b|Start-Process|Invoke-WebRequest|Net\.|Set-Content|Out-File|Remove-Item|SendKeys|SendInput|keybd_event|mouse_event|PostMessage|SendMessage|Terminate|Stop-Process|OpenAsync\('?ReadWrite/i.test(rd('native/' + s + '.ps1')), s);
  assert.ok(/!utils\.can\(id, KNOWN\[id\]\[0\]\)\) return \{ error/.test(rd('src/main.js')));
});
test('files are touched in four places: the settings file, the encrypted vault, files the person picked, and new files the person allowed; the box reads one file of its own', () => {
  const users = code.filter((f) => /require\(['"]fs['"]\)/.test(text(f))).map(rel);
  assert.deepStrictEqual(users, ['src/box.js', 'src/files.js', 'src/keep.js', 'src/skills.js', 'src/sorter.js', 'src/store.js', 'src/vault.js']); assert.deepStrictEqual(rd('src/box.js').match(/fs\.\w+\([^)]*\)/g), ["fs.readFileSync(FORMAT, 'utf8')"]);
  const kp = rd('src/keep.js'); assert.ok(!/unlink|rmSync|rm\(|rmdir|rename|copyFile|readdir|appendFile|chmod/.test(kp) && (kp.match(/writeFileSync\(/g) || []).length === 1 && /flag: 'wx'/.test(kp), 'tasks only create new files, and never delete or write over');
  const h = rd('src/vault.js'); assert.ok(!/unlink|rm\(|rmdir|copyFile|readdir/.test(h) && (h.match(/writeFileSync\(/g) || []).length === 1 && /writeFileSync\(file \+ '\.new', safe\.encryptString\(/.test(h), 'chats are only ever written encrypted');
  const s = rd('src/store.js');
  // every touch of the disk in store.js, exactly: read it, write next to it, swap it in, keep one copy, set a damaged one aside
  assert.deepStrictEqual([...s.matchAll(/fs\.(\w+)\(([^,)]*(?:, (?:file \+ '\.bak'|file))?)/g)].map((m) => m[1] + ' ' + m[2]).sort(), ["copyFileSync file, file + '.bak'", 'existsSync file', 'mkdirSync dir', 'readFileSync f', 'renameSync file', "renameSync file + '.new', file", "writeFileSync file + '.new'"]);
  assert.deepStrictEqual([...s.matchAll(/^ {2}(\w+): \(v\) =>/gm)].map((m) => m[1]).sort(), ['autoUpdate', 'backup', 'barAnchor', 'calls', 'customUrl', 'keyEnc', 'keyring', 'known', 'model', 'models', 'myLimit', 'saveChats', 'service', 'theme', 'uiMode', 'usage', 'workBounds']);
});
test('web research: one file fetches, only https to checked public addresses, without cookies; keys and permissions are out of its reach', () => {
  const n = rd('src/net.js'), w = rd('src/web.js'); assert.deepStrictEqual(code.filter((f) => /https\.request|require\('(https|dns|tls)'\)/.test(text(f))).map(rel), ['src/net.js']); assert.strictEqual((n.match(/https\.request\(/g) || []).length, 1); assert.ok(/lookup: checked/.test(n) && !/rejectUnauthorized|cookie:|maxRedirects/i.test(n) && !/require\('(fs|electron|child_process)'\)/.test(n + w + rd('src/report.js')));
  assert.deepStrictEqual(code.filter((f) => /createNet\(/.test(text(f))).map(rel), ['src/main.js', 'src/net.js']); assert.ok(/createNet\(\)/.test(rd('src/main.js')), 'the app uses the real rules'); assert.deepStrictEqual(code.filter((f) => /net\.(page|ask)\(/.test(text(f))).map(rel), ['src/planner.js', 'src/web.js']); assert.deepStrictEqual(rd('src/planner.js').match(/net\.\w+\([^,]+/g), ['net.page(f.url', 'net.page(url'], 'the planner opens only calendar links of the person');
  const { SEARCH } = require('../src/providers'); assert.ok(SEARCH.url.startsWith('https://api.tavily.com/') && SEARCH.check.startsWith('https://api.tavily.com/') && SEARCH.page.startsWith('https://app.tavily.com/')); assert.strictEqual((w.match(/getKey\(\)/g) || []).length, 3); assert.ok(/net\.ask\(SEARCH\.url, \{ method: 'POST', headers: \{ 'content-type': 'application\/json', \.\.\.SEARCH\.auth\(key\)/.test(w));
  assert.deepStrictEqual(code.filter((f) => /tavily/i.test(text(f))).map(rel), ['src/providers.js', 'ui/bar.html'], 'its name is only in the key section'); const h = rd('ui/bar.html'), a = h.indexOf('id="keygrp"'), b = h.indexOf('<summary>Look</summary>'); assert.ok(h.search(/tavily/i) > a && h.lastIndexOf('Tavily') < b);
  for (const f of ['reader', 'report', 'box']) { const p = rd('ui/' + f + '.html'), s = /<script>([\s\S]*?)<\/script>/.exec(p)[1]; assert.ok(p.includes("'sha256-" + require('crypto').createHash('sha256').update(s).digest('base64') + "'") && /default-src 'none'/.test(p) && !/script-src[^;]*unsafe|connect-src (?!'none')|img-src|https?:/.test(p), f); assert.ok(!/innerHTML|\.src\b|href/.test(s), f + ' shows words only'); }
});
test('the only network code is gemini.js, guide.js and net.js; each key goes only to its own service, in a header', () => {
  const net = code.filter((f) => /\bfetch\(|net\.fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|net\.request|doFetch/.test(text(f))).map(rel);
  assert.deepStrictEqual(net, ['src/box.js', 'src/gemini.js', 'src/guide.js']); assert.ok(!/net\.fetch|doFetch|require\('(net|https?)'\)/.test(rd('src/box.js')), 'the box only holds the words with which it tests that its own walls are shut');
  const gu = require('../src/guide'), { LIVE } = require('../src/providers'); assert.ok(LIVE.url.startsWith('wss://generativelanguage.googleapis.com/') && !/[?&]key=/.test(LIVE.url + rd('src/guide.js')) && /\{ 'x-goog-api-key': getKey\(\) \}/.test(rd('src/guide.js')) && !/console\.|\blog\(|require\('(fs|electron|child_process)'\)/.test(rd('src/guide.js')));
  assert.deepStrictEqual(gu.TOOLS.flatMap((t) => Object.keys(t).concat(t.functionDeclarations.map((f) => f.name))), ['functionDeclarations', 'point_at', 'nothing_new'], 'on a call the AI can only talk, show a mark, or say nothing'); assert.ok(/me\.talk \? \{\} : \{ tools: TOOLS \}/.test(rd('src/guide.js')) && /if \(!c \|\| c\.talk \|\| c\.paused/.test(rd('src/guide.js')), 'a plain voice call has no tools and no pictures');
  const g = rd('src/gemini.js');
  const { PROVIDERS } = require('../src/providers'); const site = (u) => new URL(u).hostname.split('.').slice(-2).join('.');
  for (const p of PROVIDERS.filter((x) => x.id !== 'custom')) for (const u of [p.base, p.check, p.list].filter(Boolean)) { assert.ok(u.startsWith('https://'), u); assert.ok([p.id === 'xai' ? 'x.ai' : p.id === 'gemini' ? 'googleapis.com' : p.id === 'together' ? 'together.xyz' : p.id === 'huggingface' ? 'huggingface.co' : p.id + '.' + site(u).split('.')[1]].includes(site(u)), p.id + ' ' + u); }
  assert.ok(!/[?&]key=/.test(g + rd('src/providers.js')), 'key goes in a header, never the web address');
  assert.strictEqual((g.match(/doFetch\(/g) || []).length, (g.match(/redirect: 'error'/g) || []).length, 'no redirects are followed');
  const step = g.slice(g.indexOf('  async function step('), g.indexOf('  // writes down a short recording')), pv = rd('src/providers.js'), forTasks = pv.slice(pv.indexOf('function toolQuestion('), pv.indexOf('// live voice calls that can also see')); assert.ok(step.length > 1000 && forTasks.length > 1000);
  const noPrompt = (g.replace(step, '') + pv.replace(forTasks, '').replace(/module\.exports[^\n]*/, '')).replace(/const SYSTEM = '[^\n]*\n/, '').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  assert.ok(!/\btools\b|functionDeclarations|toolConfig|codeExecution|google_search|googleSearch|urlContext|fileData|files\.upload|cachedContent/.test(noPrompt), 'no tools of any kind are offered to the model in a chat'); assert.ok(!/codeExecution|google_search|googleSearch|urlContext|fileData|files\.upload|cachedContent/.test(step + forTasks), 'and in a task only TorinAI\'s own');
  assert.ok(/system: SUM, turns: \[\{ role: 'user', text \}\], tools: \[\]/.test(step), 'a summary has no tools'); for (const p of PROVIDERS) { const q = JSON.stringify(require('../src/providers').toolQuestion(p, 'https://x', { model: 'm', system: 's', turns: [{ role: 'user', text: 'x' }], tools: [], plain: true })); assert.ok(!/"tools"|functionDeclarations/.test(q), p.id); }
  for (const p of PROVIDERS) { const q = JSON.stringify(require('../src/providers').question(p, 'https://x', { model: 'm', system: 's', history: [{ role: 'user', parts: [{ text: 'hi' }] }] })); assert.ok(!/tools|functionDeclarations/.test(q), p.id); }
  assert.ok(!/console\.|\blog\(/.test(g), 'nothing is logged');
});
test('the only things that can be opened outside the window are the services\' key pages, from a fixed list, after a click', () => {
  const uses = code.flatMap((f) => (text(f).match(/shell\.\w+\(/g) || []).map((u) => rel(f) + ':' + u));
  assert.deepStrictEqual(uses, ['src/main.js:shell.showItemInFolder(', 'src/main.js:shell.trashItem(', 'src/main.js:shell.openExternal(']);
  const m = rd('src/main.js'); assert.ok(/const page = \(id === SEARCH\.id \? SEARCH : byId\(id\) \|\| byId\('gemini'\)\)\.page;/.test(m) && /shell\.openExternal\(page\)/.test(m));
  for (const p of require('../src/providers').PROVIDERS) assert.ok(p.id === 'custom' ? !p.page : p.page.startsWith('https://'), p.id);
});
test('service names appear only in providers.js, no stored keys other than the person\'s own encrypted one, no key-shaped text', () => {
  const names = /groq|openrouter|nvidia|cloudflare|cohere|mistral|magnitude|ollama|opencode|anthropic|openai|whisper|kokoro|piper|llama|bearer|authorization|oauth|bing/i;
  const keys = /AIza[0-9A-Za-z_-]{30,}|AQ\.[0-9A-Za-z_-]{30,}|gsk_[0-9A-Za-z]{20,}|sk-or-[0-9A-Za-z-]{10,}|nvapi-[0-9A-Za-z_-]{10,}|\bsk-[0-9A-Za-z_-]{20,}|\bgh[pousr]_[0-9A-Za-z]{20,}|eyJ[0-9A-Za-z_-]{15,}\.[0-9A-Za-z_-]{15,}/;
  for (const f of code.filter((x) => !/theme\.css$/.test(x))) { const t = text(f); const m = rel(f) === 'src/providers.js' ? null : names.exec(t); assert.ok(!m, `${rel(f)} mentions "${m && m[0]}"`); assert.ok(!keys.test(t), `${rel(f)} has key-shaped text`); }
  assert.strictEqual(code.filter((f) => /safeStorage/.test(text(f).split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n'))).map(rel).join(), 'src/main.js', 'encryption is set up in one place');
  const pj = JSON.parse(rd('package.json')); assert.ok(/^\{"electron-updater":"\d+\.\d+\.\d+"\}$/.test(JSON.stringify(pj.dependencies)) && !pj.optionalDependencies && Object.keys(pj.devDependencies || {}).join() === 'electron', 'electron and the exact updater are the only packages');
  assert.deepStrictEqual(pj.build.publish, { provider: 'github', owner: 'SatanSales', repo: 'TorinAI', releaseType: 'release' }, 'new versions come from one fixed place');
  const u = rd('src/updates.js'); assert.ok(!/setFeedURL|https?:|token|process\.env/i.test(u) && /allowDowngrade = false/.test(u) && code.filter((f) => /electron-updater/.test(text(f))).map(rel).join() === 'package.json,src/updates.js');
});
test('window settings: sandbox on, isolation on, node off, no webview, no devtools, no remote pages', () => {
  const joined = code.map(text).join('\n');
  assert.ok(!/nodeIntegration\s*:\s*true|sandbox\s*:\s*false|contextIsolation\s*:\s*false|webSecurity\s*:\s*false|webviewTag\s*:\s*true|allowRunningInsecureContent\s*:\s*true|enableRemoteModule|nodeIntegrationInSubFrames\s*:\s*true|devTools\s*:\s*true|--remote-debugging|--inspect|appendSwitch|setCertificateVerifyProc|ignore-certificate/i.test(joined));
  const main = rd('src/main.js');
  assert.strictEqual((main.match(/preload:/g) || []).length, 1); assert.strictEqual((main.match(/new BrowserWindow\(/g) || []).length, 2, 'only TorinAI\'s two own windows exist');
  const k = rd('src/marks.js'); assert.strictEqual((k.match(/new BrowserWindow\(/g) || []).length, 1); assert.ok(/focusable: false/.test(k) && /setIgnoreMouseEvents\(true\)/.test(k) && /javascript: false/.test(k) && !/preload/.test(k), 'the marks are pictures: no clicks, no focus, no scripts'); for (const p of ['edge', 'mark']) assert.ok(!/<script|https?:/.test(rd('ui/' + p + '.html')));
  assert.ok(/uiPrefs = \{ preload: path\.join\(__dirname, 'preload\.js'\), sandbox: true, contextIsolation: true, nodeIntegration: false, devTools: false/.test(main));
  assert.ok(!/https?:\/\//.test(rd('ui/bar.html').replace(/<meta[^>]*>/g, '')), 'no web page is ever loaded into a window');
});
test('the bridge: send a message with pictures, new chat, stop, layout, window controls, theme, the key box, one fixed link; no call returns the key', () => {
  const names = [...rd('src/preload.js').matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]).sort();
  assert.deepStrictEqual(names, ['agent', 'ask', 'call', 'cancel', 'clearChats', 'deleteChat', 'drag', 'getChats', 'getModels', 'getServices', 'getSettings', 'getUpdate', 'getUsage', 'getUtilities', 'guide', 'hide', 'layout', 'measure', 'media', 'memory', 'newChat', 'on', 'openChat', 'openKeyPage', 'planner', 'quit', 'removeKey', 'runUtility', 'saveKey', 'setSettings', 'setUtility', 'size', 'skills', 'transcribe', 'update', 'useBackup']);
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
  const ui = rd('ui/app.js') + rd('ui/deskbar.js') + rd('ui/desk.js') + rd('ui/usage.js') + rd('ui/format.js') + rd('ui/audio.js') + rd('ui/voice.js') + rd('ui/call.js');
  for (const bad of ['insertAdjacentHTML', 'document.write', 'outerHTML']) assert.ok(!ui.includes(bad), bad);
  const a = rd('ui/app.js');
  for (const f of ['app', 'call', 'updates', 'usage', 'format', 'audio', 'voice', 'pixels', 'utilities', 'agent', 'security', 'memory', 'planner', 'skills', 'measure', ...['files', 'windows', 'clip', 'audio', 'voice', 'guide'].map((n) => 'utils/' + n)]) assert.ok(!/innerHTML|\.href|createElement\('(a|script|iframe)'/.test(rd('ui/' + f + '.js')), 'no innerHTML or links in ' + f);
  assert.ok(/window\.formatInto\(el\.md, text\)/.test(a) && /el\.appendChild\(document\.createTextNode/.test(a));
  assert.ok(!/document\.cookie|localStorage\.setItem\('(key|apikey)/i.test(a), 'the key is never stored by the screen');
});
test('TorinAI\'s own page loads only its own files (strict CSP: no outside connections, no outside pictures)', () => {
  const html = rd('ui/bar.html');
  assert.ok(/default-src 'none'/.test(html) && /script-src 'self'/.test(html) && /img-src 'self' data:/.test(html) && !/unsafe-eval|onclick=|connect-src/.test(html.replace(/<meta[^>]*>/g, '')));
  assert.ok(/<input id="keybox" type="password"/.test(html), 'the key box hides what is typed');
});
test('tasks: the AI reaches a tool only through the gatekeeper, no tool can start a program or read a file on its own, and only a click gives permission', () => {
  const e = rd('src/engine.js'), b = rd('src/broker.js'), a = rd('src/agent.js'), t = rd('src/tools.js'), x = rd('src/box.js'), m = rd('src/main.js');
  assert.deepStrictEqual(code.filter((f) => /\btool\.run\(/.test(text(f))).map(rel), ['src/broker.js'], 'one place runs tools'); assert.deepStrictEqual(code.filter((f) => /createTools\(/.test(text(f))).map(rel), ['src/agent.js', 'src/measure.js', 'src/tools.js']); assert.ok(!/\.run\(/.test(e), 'the engine cannot run one itself');
  for (const n of ['agent', 'audit', 'broker', 'capabilities', 'calendar', 'engine', 'memory', 'permissions', 'planner', 'recall', 'report', 'schedule', 'tools', 'web']) assert.ok(!/require\('(fs|electron|child_process|net|https?|vm|worker_threads)'\)|process\.(env|binding)/.test(rd('src/' + n + '.js')), n);
  assert.ok(!/perms\.(propose|confirm|setAlways|lower|off|allOff)/.test(e + b + t), 'nothing on the AI\'s side can change a permission'); assert.strictEqual((a.match(/perms\.confirm\(/g) || []).length, 1); assert.ok(/hasOwnProperty\.call\(OPS, op\)/.test(a));
  assert.deepStrictEqual(Object.keys(require('../src/tools').createTools({})).sort(), require('../src/capabilities').TOOLS.map((q) => q.id).sort(), 'every tool is explained, and nothing else exists');
  assert.strictEqual((x.match(/new BrowserWindow\(/g) || []).length, 1); assert.ok(/sandbox: true/.test(x) && /contextIsolation: true/.test(x) && /nodeIntegration: false/.test(x) && !/preload:/.test(x) && !/ipcMain/.test(x), 'the box has no way to the app'); assert.ok(/handle\('agent'/.test(m) && !/broker\.answer|perms\./.test(m.replace(/^\s*\/\/.*$/gm, '')));
  for (const f of ['ui/agent.js', 'ui/security.js', 'ui/memory.js', 'ui/planner.js', 'ui/skills.js', 'ui/measure.js']) assert.ok(/isTrusted/.test(rd(f)), f + ': only a real click says yes');
  // memories: one file writes them, and the way in is the person's screen. The AI's side can only look for some, or have words shown as a question
  assert.deepStrictEqual(code.filter((f) => /name: 'memories'/.test(text(f))).map(rel), ['src/memory.js']); assert.deepStrictEqual(code.filter((f) => /memory\.run\(/.test(text(f))).map(rel), ['src/main.js']); assert.ok(!/memory\.(?!find\()/.test(t + e + b) && !/memory/i.test(rd('src/web.js') + rd('src/net.js')), 'a tool can only look'); assert.deepStrictEqual([...new Set(m.match(/agent\.memory\.\w+/g))].sort(), ['agent.memory.along', 'agent.memory.asked', 'agent.memory.count', 'agent.memory.drop', 'agent.memory.offer', 'agent.memory.run']); assert.strictEqual((rd('src/memory.js').match(/items = \[\{ id: id\(\)/g) || []).length, 1, 'one line adds a memory, after the answer to a question');
  // the planner: the person's screen is the way in; the AI's side can look, or have one entry shown as a question. Only the person sorts a folder
  const p = rd('src/planner.js'), so = rd('src/sorter.js'); assert.deepStrictEqual([...new Set(t.match(/planner\.\w+/g))].sort(), ['planner.add', 'planner.agenda', 'planner.draft', 'planner.look']); assert.ok(!/planner|sorter/i.test(e + b)); assert.ok(!/perms\.(?!enabled\(|js)/.test(p), 'it can ask what is switched on, and nothing more'); assert.ok(!/sorter|planner\.run|plan\.run/.test(t)); assert.deepStrictEqual(code.filter((f) => /(plan|sorter)\.run\(/.test(text(f))).map(rel), ['src/main.js']); assert.ok(/tools: \[\]/.test(so) && !/unlink|rmSync|rm\(|writeFile|appendFile|copyFile/.test(so), 'sorting renames and moves, nothing else'); assert.strictEqual((so.match(/renameSync\(/g) || []).length, 2);
  // the test with fixed tasks has a world of its own: no files, no network, no permissions of the person
  const ms = rd('src/measure.js'); assert.ok(!/require\('(fs|electron|net|https?|\.\/(net|keep|permissions|memory|chats|store|keystore|planner|skills))'\)|\beval\(|new Function/.test(ms)); assert.ok(/dir: 'nowhere', safe: null/.test(ms)); assert.deepStrictEqual(code.filter((f) => /createMeasure\(/.test(text(f))).map(rel), ['src/main.js', 'src/measure.js']);
  // skills: only text is read, nothing from them is run or written to the PC, and the gatekeeper holds them to the ticked tools
  const sk = rd('src/skills.js'); assert.ok(!/child_process|require\('(electron|net|https?|vm)'\)|writeFile|unlink|rmSync|renameSync|\beval\(|new Function|import\(/.test(sk)); assert.deepStrictEqual([...new Set(t.match(/skills\.\w+/g))].sort(), ['skills.menu', 'skills.open']); assert.strictEqual((b.match(/bars\(task, n\)/g) || []).length, 2, 'before and after the question'); assert.deepStrictEqual(code.filter((f) => /skills\.run\(/.test(text(f))).map(rel), ['src/main.js']);
  const h = rd('ui/box.html'), s = /<script>([\s\S]*?)<\/script>/.exec(h)[1]; assert.ok(h.includes("'sha256-" + require('crypto').createHash('sha256').update(s).digest('base64') + "'"), 'the box page is the one that was checked');
});
test('the old controls are gone from the screen: no live voice, mode, provider, browser panel, quick commands, workflows, reminders, usage', () => {
  const h = rd('ui/bar.html');
  for (const id of ['live', 'mode', 'prov', 'tools', 'bbtn', 'bpanel', 'hub', 'steps', 'suggest', 'heard', 'approve']) assert.ok(!new RegExp(`id="${id}"`).test(h), id);
  for (const view of ['workflows', 'reminders', 'usage']) assert.ok(!new RegExp(`data-view="${view}"`).test(h), view);
});
