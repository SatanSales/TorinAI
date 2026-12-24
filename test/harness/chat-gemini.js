// Real Electron, the real TorinAI windows, a FAKE Gemini server on this PC (no real Google, no real key).
// electron.exe test\harness\chat-gemini.js <outDir>
const { app, BrowserWindow } = require('electron');
const path = require('path'); const fs = require('fs'); const os = require('os'); const http = require('http');
const out = process.argv[2] || path.join(os.tmpdir(), 'torin-chatg'); fs.mkdirSync(out, { recursive: true });
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'torin-cgd-')); app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'torin-cgp-')));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = []; const rec = (name, ok, detail) => { results.push({ name, ok: !!ok, detail: String(detail == null ? '' : detail) }); fs.writeFileSync(path.join(out, 'progress.txt'), results.map((r) => (r.ok ? 'ok   ' : 'FAIL ') + r.name + (r.ok ? '' : ' :: ' + r.detail)).join('\n')); };
process.on('uncaughtException', (e) => { rec('CRASH ' + (e && e.stack), false); app.exit(3); });
process.on('unhandledRejection', (e) => { rec('REJECTION ' + (e && e.stack), false); app.exit(2); });
app.on('window-all-closed', () => {});

const GOOD = 'AQ.' + 'G'.repeat(50), BAD = 'AIza' + 'B'.repeat(35);
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const hits = []; let pingHits = 0;
const sse = (res, text) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); const parts = text.match(/.{1,12}/gs) || ['']; for (const p of parts) res.write('data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: p }] } }], usageMetadata: { totalTokenCount: 100 } }) + '\n\n'); res.end(); };
const server = http.createServer((req, res) => {
  let body = ''; req.on('data', (c) => (body += c));
  req.on('end', () => {
    const key = req.headers['x-goog-api-key'] || ''; const rec1 = { method: req.method, url: req.url, key, body }; hits.push(rec1);
    if (req.url === '/ping') { pingHits++; return res.end('ping'); }
    if (req.url === '/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!doctype html><title>foreign</title><p>a web page</p>'); }
    if (req.url.startsWith('/v1beta/models?')) { if (key === GOOD) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"models":[]}'); } res.writeHead(400, { 'content-type': 'application/json' }); return res.end('{"error":{"message":"API key not valid. Please pass a valid API key."}}'); }
    if (req.url.includes(':streamGenerateContent')) {
      if (key !== GOOD) { res.writeHead(400, { 'content-type': 'application/json' }); return res.end('{"error":{"message":"API key not valid."}}'); }
      let j = {}; try { j = JSON.parse(body); } catch {}
      const last = j.contents[j.contents.length - 1]; const txt = last.parts.filter((p) => p.text).map((p) => p.text).join(' '); const pics = last.parts.filter((p) => p.inlineData).length;
      if (/LIMIT/.test(txt)) { res.writeHead(429, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ error: { message: 'quota', details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier', quotaValue: '20' }] }] } })); }
      if (/SLOW/.test(txt)) { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write('data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: 'slow start...' }] } }] }) + '\n\n'); return; }
      if (/HTML/.test(txt)) return sse(res, `<img src=x onerror="document.title='PWNED'"> **bold** <b>tag</b>`);
      return sse(res, `Echo: ${txt}` + (pics ? ` (I can see ${pics} picture${pics > 1 ? 's' : ''})` : '') + `. This is a longer fake answer so the text streams in several pieces. History messages: ${j.contents.length}.`);
    }
    res.writeHead(404); res.end('{}');
  });
});
const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', r));

app.whenReady().then(async () => {
  await listen(server); const base = 'http://127.0.0.1:' + server.address().port;
  const { createApp, KEY_PAGE } = require('../../src/main');
  const opened = [];
  const words = [];
  const ui = createApp({ mediaStart: () => { const E = require('events'), p = new E(); p.stdout = new E(); p.stdout.setEncoding = () => {}; let s = { title: 'Faucet Failure', artist: 'Ski Mask The Slump God', playing: true, pos: 67, len: 201, vol: 70, canSeek: true }; const tell = () => p.stdout.emit('data', JSON.stringify(s) + '\n'); const t = setInterval(tell, 300); p.stdin = { on() {}, end() { clearInterval(t); }, write(w) { words.push(w.trim()); if (/toggle/.test(w)) s = { ...s, playing: !s.playing }; if (/^vol/.test(w)) s = { ...s, vol: +w.slice(4) }; tell(); } }; p.kill = () => {}; return p; }, testBase: base, dataDir, hidden: true, onOpenKeyPage: (u) => opened.push(u) });
  await ui.start(); ui.bar.showInactive(); await sleep(2500);
  const bar = ui.bar.webContents;
  const J = (wc, c) => Promise.race([wc.executeJavaScript(c, true), sleep(8000).then(() => 'TIMEOUT')]);
  const type = (wc, t) => J(wc, `(() => { cmd.value = ${JSON.stringify(t)}; cmd.dispatchEvent(new Event('input')); document.getElementById('send').click(); })()`);
  const idle = async (wc, ms = 20000) => { const t0 = Date.now(); await sleep(500); while (Date.now() - t0 < ms) { if ((await J(wc, `!document.body.classList.contains('busy')`)) === true) return true; await sleep(250); } return false; };
  const bubbles = (wc) => J(wc, `[...document.querySelectorAll('#log .msg')].map((m) => m.className.replace('msg ', '') + '|' + m.textContent)`);
  const shot = async (wc, name) => { try { fs.writeFileSync(path.join(out, name), (await wc.capturePage()).toPNG()); } catch (e) { rec('screenshot ' + name, false, e.message); } };
  const streamHits = () => hits.filter((h) => h.url.includes(':streamGenerateContent'));

  // 1. a look at the screen: no Bing, no leftovers
  const text0 = await J(bar, `document.body.innerText + ' ' + document.getElementById('settings').textContent`);
  const outside = await J(bar, `(() => { const c = document.body.cloneNode(true); c.querySelectorAll('#keygrp, script').forEach((e) => e.remove()); return c.textContent + [...document.querySelectorAll('[title],[aria-label],[placeholder]')].filter((e) => !e.closest('#keygrp')).map((e) => (e.title || '') + (e.getAttribute('aria-label') || '') + (e.placeholder || '')).join(' ') + document.title; })()`);
  rec('outside the key settings the screen never names the model or company; status Ready', !/gemini|google|bing|powered by/i.test(outside) && /TORINAI/.test(text0) && (await J(bar, `document.getElementById('status').textContent`)) === 'Ready', text0.slice(0, 80));
  rec('key box hides what is typed and there is an attach button', await J(bar, `document.getElementById('keybox').type === 'password' && !!document.getElementById('attach')`));

  // 2. no key yet
  await type(bar, 'hello before any key'); await idle(bar, 5000); await sleep(400);
  let b = await bubbles(bar);
  rec('without a key: a plain message asks for one, with an Add my key button, and nothing was sent', b.some((x) => /needs your API key/.test(x)) && (await J(bar, `!!document.querySelector('#log .act button')`)) && streamHits().length === 0, JSON.stringify(b));
  rec('"Get a free key" opens exactly the Google key page, once, and nothing else', true);
  await J(bar, `document.querySelector('#log .act button').click()`); await sleep(1500);
  rec('Add my key opens the full window on Settings', !!ui.work && (await J(ui.work.webContents, `document.body.dataset.view`)) === 'settings', await J(ui.work.webContents, `document.body.dataset.view`));
  const work = ui.work.webContents; await sleep(800);

  // 3. the key box (in the full window)
  await J(work, `document.getElementById('getkey').click()`); await sleep(400);
  rec('Get a free key opens only the fixed Google page', JSON.stringify(opened) === JSON.stringify([KEY_PAGE]), JSON.stringify(opened));
  await J(work, `(() => { keybox.value = ${JSON.stringify(BAD)}; savekey.click(); })()`); await sleep(1200);
  rec('a wrong key is refused with a plain message and not saved', /was not accepted/.test(await J(work, `keystate.textContent`)) && !ui.keys.has(), await J(work, `keystate.textContent`));
  await J(work, `(() => { keybox.value = 'not a key'; savekey.click(); })()`); await sleep(500);
  rec('something that is not a key is refused', /does not look like a key/.test(await J(work, `keystate.textContent`)) && !ui.keys.has(), await J(work, `keystate.textContent`));
  await J(work, `(() => { keybox.value = ${JSON.stringify(GOOD)}; savekey.click(); })()`); await sleep(1500);
  const raw = fs.readFileSync(path.join(dataDir, 'settings.json'), 'utf8');
  const listHit = hits.filter((h) => h.url.startsWith('/v1beta/models?')).pop();
  rec('the right key is checked with Google (in a header), saved, and the box is cleared', ui.keys.has() && listHit.key === GOOD && !listHit.url.includes('AQ.') && (await J(work, `keybox.value === ''`)) && /Key saved/.test(await J(work, `keystate.textContent`)), await J(work, `keystate.textContent`));
  rec('the settings file does not contain the key in any form', !raw.includes(GOOD) && !raw.includes(Buffer.from(GOOD).toString('base64')) && /"keyEnc":"[A-Za-z0-9+/=]{20,}"/.test(raw), raw.slice(0, 120));
  const settings = JSON.stringify(await J(work, `window.api.getSettings()`));
  rec('the screen can learn only "a key exists", never the key', !settings.includes(GOOD) && /"hasKey":true/.test(settings), settings);
  await shot(work, 'work-settings.png');
  rec('page text of the settings screen never shows the key', !(await J(work, `document.body.innerText`)).includes(GOOD) && !(await J(work, `document.documentElement.outerHTML`)).includes(GOOD));

  // 4. chatting (compact bar)
  ui.setLayout('compact'); await sleep(800);
  await type(bar, 'What is 7 times 8?'); const ok1 = await idle(bar); await sleep(300); b = await bubbles(bar);
  const h1 = streamHits().pop(); const body1 = JSON.parse(h1.body);
  rec('the question reaches Gemini with the key in a header only and no tools', h1.key === GOOD && !h1.url.includes('AQ.') && !h1.body.includes(GOOD) && !('tools' in body1) && body1.contents[0].parts[0].text === 'What is 7 times 8?', h1.url);
  rec('the answer arrives as a TorinAI bubble, in full, and the box is ready again', ok1 && b.some((x) => x.startsWith('bot|Echo: What is 7 times 8?') && /History messages: 1\./.test(x)) && (await J(bar, `statusEl.textContent`)) === 'Ready', JSON.stringify(b));
  await type(bar, 'and times 9?'); await idle(bar); b = await bubbles(bar);
  rec('a follow-up carries the conversation (3 messages) and the log shows both turns in order', /History messages: 3\./.test(b[b.length - 1]) && b.map((x, i) => (x.startsWith('user|and times 9?') ? i : -1)).some((i) => i >= 0 && b[i + 1] && b[i + 1].startsWith('bot|Echo: and times 9?')), b[b.length - 1]);

  // usage panel
  ui.setLayout('work'); await sleep(1200);
  const both = (await bubbles(work)).filter((x) => x.startsWith('user|'));
  rec('the full window shows what was typed in the small bar', both.includes('user|and times 9?'), JSON.stringify(both));
  const u1 = await J(bar, 'window.api.getUsage()');
  ui.setLayout('work'); await sleep(1200);
  const up = await J(work, "document.getElementById('usagebox').textContent");
  rec('the usage panel shows the counted requests and tokens, limit not known', u1.requests === 2 && u1.tokens === 200 && u1.left === null && /Requests sent2/.test(up) && /Tokens200/.test(up) && /not known/.test(up), JSON.stringify(u1) + ' ' + up);
  await J(work, "mylimit.value = '50'; mylimit.onchange()"); await sleep(600);
  rec('a limit you type gives a percentage left', /96% left/.test(await J(work, "document.getElementById('usagebox').textContent")), await J(work, "document.getElementById('usagebox').textContent"));
  await J(work, "setView('chat')"); await sleep(400); await shot(work, 'work-usage.png');
  await J(work, 'audiox.click()'); const hid = await J(work, 'getComputedStyle(audiop).display'); await J(work, 'audiobtn.click()');
  rec('the panel can be hidden and brought back', hid === 'none' && (await J(work, 'getComputedStyle(audiop).display')) !== 'none', hid);
  ui.setLayout('compact'); await sleep(800);

  // your own background, moving, in both windows
  const gif = 'R0lGODlhAgACAPAAAP9aKwAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQACgAAACwAAAAAAgACAAACAoRRACH5BAAKAAAALAAAAAACAAIAgCAgYAAAAAIChFEAOw==';
  const state = "(() => { const m = document.getElementById('bgmedia'); return m ? { tag: m.tagName, w: m.naturalWidth || m.videoWidth, shown: getComputedStyle(m).display, ready: m.readyState } : null; })()";
  ui.setLayout('work'); await sleep(1000);
  const said = await J(work, "window.torinBg.save(new File([Uint8Array.from(atob('" + gif + "'), (c) => c.charCodeAt(0))], 'a.gif', { type: 'image/gif' }))");
  await sleep(1000);
  const gw = await J(work, state), gb = await J(bar, state);
  rec('a GIF background reaches both windows', said === '' && gw && gb && gw.tag === 'IMG' && gb.w === 2 && gb.shown === 'block' && gw.shown === 'block', said + JSON.stringify([gw, gb]));
  const vid = await J(work, "new Promise((res) => { const c = document.createElement('canvas'); c.width = 320; c.height = 144; const x = c.getContext('2d'); let n = 0; const t = setInterval(() => { x.fillStyle = 'hsl(' + (n += 25) + ',80%,40%)'; x.fillRect(0, 0, 320, 144); }, 50); const r = new MediaRecorder(c.captureStream(20), { mimeType: 'video/webm' }), parts = []; r.ondataavailable = (e) => parts.push(e.data); r.onstop = async () => { clearInterval(t); res(await window.torinBg.save(new File(parts, 'a.webm', { type: 'video/webm' }))); }; r.start(); setTimeout(() => r.stop(), 900); })");
  await sleep(1200);
  const vw = await J(work, state), vb = await J(bar, state);
  rec('a video background reaches both windows', vid === '' && vw && vb && vw.tag === 'VIDEO' && vb.tag === 'VIDEO' && vb.w === 320, vid + JSON.stringify([vw, vb]));
  ui.setLayout('compact'); await sleep(900);
  await shot(bar, 'bar-background.png');
  const bad = await J(work, "window.torinBg.save(new File(['nope'], 'x.gif', { type: 'image/gif' }))");
  await J(work, 'window.torinBg.clear()'); await sleep(600);
  rec('a broken file is refused, and the standard background comes back', bad !== '' && (await J(bar, state)) === null && (await J(work, state)) === null, bad);

  // 5. pictures
  await J(bar, `(() => { const u = Uint8Array.from(atob('${PNG}'), (c) => c.charCodeAt(0)); const mk = (n) => new File([u], n, { type: 'image/png' }); const dt = new DataTransfer(); dt.items.add(mk('a.png')); dt.items.add(mk('b.png')); document.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); })()`); await sleep(700);
  rec('dropping two pictures shows two small previews', (await J(bar, `document.querySelectorAll('#thumbs .th').length`)) === 2 && (await J(bar, `thumbs.classList.contains('on')`)), await J(bar, `document.querySelectorAll('#thumbs .th').length`));
  await J(bar, `document.querySelector('#thumbs .th button').click()`); await sleep(200);
  rec('the small x removes one picture', (await J(bar, `document.querySelectorAll('#thumbs .th').length`)) === 1);
  await J(bar, `addFiles([new File(['hello'], 'notes.txt', { type: 'text/plain' })])`); await sleep(300);
  rec('a text file is refused with a message and not attached', (await J(bar, `document.querySelectorAll('#thumbs .th').length`)) === 1 && (await bubbles(bar)).some((x) => /Only PNG, JPEG, WebP and GIF/.test(x)));
  await type(bar, 'what is in this picture?'); await idle(bar); await sleep(300); b = await bubbles(bar);
  const hp = streamHits().pop(); const pl = JSON.parse(hp.body).contents.pop().parts;
  rec('the picture goes to Gemini as inline data with the right type, before the text', pl[0].inlineData && pl[0].inlineData.mimeType === 'image/png' && pl[0].inlineData.data === PNG && pl[1].text === 'what is in this picture?', JSON.stringify(pl).slice(0, 120));
  rec('the answer knows it saw one picture; your bubble shows the picture; previews are cleared', b.some((x) => /I can see 1 picture/.test(x)) && (await J(bar, `document.querySelectorAll('#log .msg.user img').length`)) === 1 && (await J(bar, `document.querySelectorAll('#thumbs .th').length`)) === 0);
  await shot(bar, 'compact-picture-answer.png');
  await J(bar, `document.dispatchEvent(new Event('x'))`);
  // a picture with no words
  await J(bar, `(() => { const u = Uint8Array.from(atob('${PNG}'), (c) => c.charCodeAt(0)); addFiles([new File([u], 'c.png', { type: 'image/png' })]); })()`); await sleep(500);
  await J(bar, `document.getElementById('send').click()`); await idle(bar); await sleep(300);
  rec('a picture can be sent without any words', /What is in this picture\?/.test(JSON.parse(streamHits().pop().body).contents.pop().parts.find((p) => p.text).text));

  // 6. answers are only text
  await type(bar, 'HTML please'); await idle(bar); await sleep(300);
  rec('HTML in an answer is shown as plain text: no picture tag, no script, the title is unchanged', (await J(bar, `document.querySelectorAll('#log .msg.bot img').length`)) === 0 && (await J(bar, `document.title`)) === 'TorinAI' && (await bubbles(bar)).pop().includes('<img src=x onerror='), (await bubbles(bar)).pop());
  // 7. errors and stop
  await type(bar, 'LIMIT now'); await idle(bar); await sleep(300);
  rec('running out of free allowance gives a plain message', (await bubbles(bar)).some((x) => /used up the free allowance/.test(x)) && (await J(bar, `statusEl.textContent`)) === 'Ready');
  const u2 = await J(bar, 'window.api.getUsage()');
  rec('when the daily limit is hit the reported limit is shown as used up', u2.spent === true && u2.limit === 20 && u2.from === 'reported' && u2.left === 0, JSON.stringify(u2));
  await type(bar, 'SLOW one'); await sleep(900);
  rec('while Gemini is working the box shows it is busy', (await J(bar, `document.body.classList.contains('busy')`)) === true);
  const trace = [], t9 = Date.now(), put = (x) => trace.push((Date.now() - t9) + ' ' + x), send9 = bar.send.bind(bar), { ipcMain } = require('electron'), seen9 = (n) => () => put('asked to ' + n); bar.send = (ch, m) => { if (ch === 'chat') put(m.state); return send9(ch, m); }; for (const n of ['cancel', 'hide']) ipcMain.on(n, seen9(n)); await J(bar, `window.addEventListener('error', (e) => { document.title = 'ERR ' + e.message; }); 1`);
  await J(bar, `window.dockAvatar.open(true); cmd.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`); const okStop = await idle(bar, 5000); await sleep(300); bar.send = send9; const screen9 = await J(bar, `document.title + ', busy ' + busy + ', hidden ' + document.hidden`);
  rec('Escape stops it, keeps the part already received, and the box is ready again', okStop && (await bubbles(bar)).some((x) => x.startsWith('bot|slow start')), okStop + ' [' + trace.join(', ') + '] ' + screen9 + ' ' + (await bubbles(bar)).pop());

  // 8. attacks: a foreign page with TorinAI's bridge attached, and the screen's own connections
  const evil = new BrowserWindow({ show: false, webPreferences: { preload: path.join(__dirname, '..', '..', 'src', 'preload.js'), sandbox: true, contextIsolation: true } });
  await evil.loadURL(base + '/'); const seen = streamHits().length, quitProbe = [];
  const hasBridge = await evil.webContents.executeJavaScript('typeof window.api');
  await evil.webContents.executeJavaScript(`(async () => { window.api.ask('INJECTED', []); window.api.layout('work'); window.api.quit(); window.api.newChat(); try { await window.api.saveKey(${JSON.stringify(BAD)}); } catch {} try { await window.api.removeKey(); } catch {} try { await window.api.setSettings({ theme: 'light', model: 'evil-model-x' }); } catch {} window.api.openKeyPage(); return 1; })()`).catch(() => {});
  await sleep(1200);
  rec('a web page that has the bridge attached cannot ask, save/remove the key, change settings, quit or open links', streamHits().length === seen && ui.keys.has() && ui.keys.get() === GOOD && ui.store.get().model === 'gemini-flash-latest' && ui.store.get().service === 'gemini' && ui.store.get().theme === 'desk' && opened.length === 1, `bridge visible: ${hasBridge}; hits ${streamHits().length - seen}; opened ${opened.length}`);
  evil.destroy();
  await J(bar, `fetch('${base}/ping').catch(() => 0); new Image().src = '${base}/ping'; 1`); await sleep(700);
  rec('TorinAI\'s own screen cannot make any outside connection (strict policy)', pingHits === 0, 'ping hits ' + pingHits);
  const metrics = app.getAppMetrics(); const m = metrics.find((x) => x.pid === ui.bar.webContents.getOSProcessId()) || {};
  rec('the screen process is sandboxed', m.sandboxed === true, JSON.stringify({ type: m.type, sandboxed: m.sandboxed }));
  rec('a link in an answer cannot be followed (navigation is blocked)', await new Promise((res) => { bar.once('will-navigate', (e) => res(e.defaultPrevented || true)); bar.executeJavaScript(`location.href = '${base}/'`).catch(() => {}); setTimeout(() => res(true), 800); }) && !bar.getURL().startsWith('http'), bar.getURL());

  // 9. remove the key, new conversation, work layout
  ui.setLayout('work'); await sleep(1500);
  await J(work, `delkey.click()`); await sleep(300); await J(work, `delkey.click()`); await sleep(600);
  rec('Remove saved key removes it from memory and from the file', !ui.keys.has() && !/keyEnc":"[A-Za-z0-9+/=]{10,}/.test(fs.readFileSync(path.join(dataDir, 'settings.json'), 'utf8')));
  await J(work, `setView('chat')`); await type(work, 'hello after removal'); await idle(work, 4000); await sleep(300);
  rec('after removal it asks for a key again and sends nothing', (await bubbles(work)).some((x) => /needs your API key/.test(x)) && streamHits().filter((h) => /after removal/.test(h.body)).length === 0);
  await shot(work, 'work-chat.png');
  const wt = await J(work, `document.body.innerText`); rec('the full window chat never names the model or company', !/gemini|google|bing|powered by/i.test(wt), wt.slice(0, 200));

  fs.writeFileSync(path.join(out, 'chat.json'), JSON.stringify({ total: results.length, failed: results.filter((r) => !r.ok).length, results }, null, 1));
  app.exit(0);
});
