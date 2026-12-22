// Uses TorinAI the way a person does: real mouse clicks, real key presses and typing (Electron input events) in the real windows,
// against a FAKE server on this PC. electron.exe test\harness\human.js <outDir> [chat|extras|utils]   (or utils; three parts; run one at a time, a covered window behaves differently)
const { app } = require('electron');
const path = require('path'); const fs = require('fs'); const os = require('os'); const http = require('http');
const out = process.argv[2] || path.join(os.tmpdir(), 'torin-human'); fs.mkdirSync(out, { recursive: true });
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'torin-hud-')); app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'torin-hup-')));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const save = () => fs.writeFileSync(path.join(out, 'human.json'), JSON.stringify({ total: results.length, failed: results.filter((r) => !r.ok).length, results }, null, 1));
const rec = (name, ok, detail) => { results.push({ name, ok: !!ok, detail: String(detail == null ? '' : detail).slice(0, 400) }); save(); };
process.on('uncaughtException', (e) => { rec('CRASH ' + (e && e.stack), false); app.exit(3); });
process.on('unhandledRejection', (e) => { rec('REJECTION ' + (e && e.stack), false); app.exit(2); });
app.on('window-all-closed', () => {});
const KEY = 'AQ.' + 'H'.repeat(50);
const asked = []; let failNext = 0;
const server = http.createServer((req, res) => {
  let body = ''; req.on('data', (c) => (body += c));
  req.on('end', async () => {
    if (req.url.startsWith('/v1beta/models?')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"models":[]}'); }
    if (req.url.startsWith('/openai/v1/models') || req.url.startsWith('/v1/models')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"data":[{"id":"openai/gpt-oss-120b"},{"id":"whisper-large"},{"id":"mistral-small-latest"}]}'); }
    if (/:generateContent/.test(req.url)) { asked.voice = JSON.parse(body); res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"candidates":[{"content":{"parts":[{"text":"spoken words"}]}}]}'); }
    const j = JSON.parse(body); asked.push(j);
    if (j.messages) { if (/OTHERFULL/.test(body)) { res.writeHead(429); return res.end('{}'); } asked.other = { url: req.url, auth: req.headers.authorization }; res.writeHead(200, { 'content-type': 'text/event-stream' }); return res.end('data: {"choices":[{"delta":{"content":"Other service here"}}]}\n\n'); }
    if (/BUSY/.test(body) && asked.busy !== 0) { asked.busy = 0; res.writeHead(429, { 'content-type': 'application/json' }); return res.end('{"error":{"message":"slow down"}}'); }
    if (failNext > 0) { failNext--; res.writeHead(403, { 'content-type': 'application/json' }); return res.end('{"error":{"message":"no"}}'); }
    const last = j.contents[j.contents.length - 1], txt = last.parts.map((p) => p.text || '').join(' '), pics = last.parts.filter((p) => p.inlineData).length;
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const say = (t) => res.write('data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }], usageMetadata: { totalTokenCount: 50 } }) + '\n\n');
    if (/SLOW/.test(txt)) { for (let i = 0; i < 40 && !res.destroyed; i++) { say(`old answer line ${i}\n`); await sleep(200); } return res.end(); }
    say(`Answer to "${txt.slice(0, 60)}" with ${pics} pictures. `); await sleep(30); say('End.'); res.end();
  });
});
app.whenReady().then(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { createApp } = require('../../src/main');
  const words = [], PIC = require('electron').nativeImage.createFromBitmap(Buffer.alloc(64 * 36 * 4, 120), { width: 64, height: 36 }).toJPEG(80).toString('base64');
  const ui = createApp({ mediaStart: () => { const E = require('events'), p = new E(); p.stdout = new E(); p.stdout.setEncoding = () => {}; let s = { title: 'Faucet Failure', artist: 'Ski Mask The Slump God', playing: true, pos: 67, len: 201, vol: 70, canSeek: true }; const tell = () => p.stdout.emit('data', JSON.stringify(s) + '\n'); const t = setInterval(tell, 300); p.stdin = { on() {}, end() { clearInterval(t); }, write(w) { words.push(w.trim()); if (/toggle/.test(w)) s = { ...s, playing: !s.playing }; if (/^vol/.test(w)) s = { ...s, vol: +w.slice(4) }; tell(); } }; p.kill = () => {}; return p; }, screenshot: async () => PIC, testBase: 'http://127.0.0.1:' + server.address().port, dataDir, onOpenKeyPage: () => {} });
  await ui.start(); await sleep(2500);
  const bar = ui.bar.webContents; let work = null;
  const J = (wc, c) => Promise.race([wc.executeJavaScript(c, true), sleep(15000).then(() => 'TIMEOUT')]);
  const shot = async (wc, name) => { try { fs.writeFileSync(path.join(out, name + '.png'), (await wc.capturePage()).toPNG()); } catch {} };
  const at = (wc, sel) => J(wc, `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); if (!r.width || !r.height) return null; const x = Math.round(r.x + r.width / 2), y = Math.round(r.y + r.height / 2); const top = document.elementFromPoint(x, y); return { x, y, hit: !!top && (e === top || e.contains(top)), over: top ? top.id || top.className || top.tagName : '' }; })()`);
  const click = async (wc, sel, n = 1) => {
    const p = await at(wc, sel); if (!p || !p.hit) return false;
    for (let i = 1; i <= n; i++) { wc.sendInputEvent({ type: 'mouseDown', x: p.x, y: p.y, button: 'left', clickCount: i }); wc.sendInputEvent({ type: 'mouseUp', x: p.x, y: p.y, button: 'left', clickCount: i }); }
    await sleep(250); return true;
  };
  const key = async (wc, keyCode, modifiers = []) => { wc.sendInputEvent({ type: 'keyDown', keyCode, modifiers }); if (keyCode === 'Enter') wc.sendInputEvent({ type: 'char', keyCode: '\r' }); wc.sendInputEvent({ type: 'keyUp', keyCode, modifiers }); await sleep(200); };
  const type = async (wc, t) => { for (const c of t) wc.sendInputEvent({ type: 'char', keyCode: c }); await sleep(150); };
  const idle = async (wc, ms = 15000) => { const t0 = Date.now(); await sleep(300); while (Date.now() - t0 < ms) { if ((await J(wc, `!document.body.classList.contains('busy')`)) === true) return true; await sleep(150); } return false; };
  const log = (wc) => J(wc, `[...document.querySelectorAll('#log .msg')].map((m) => m.className.replace('msg ', '') + '|' + m.textContent)`);
  const view = (wc) => J(wc, `document.body.dataset.view`);
  const say = async (wc, t) => { await click(wc, '#cmd'); await type(wc, t); await key(wc, 'Enter'); };

  const finish = () => { rec('no errors were logged by the screens', !errs.length, errs.join(' ; ')); save(); ui.stop(); app.exit(0); };
  if (process.argv[3] === 'utils') { await utilities(); return finish(); }
  if (process.argv[3] === 'extras') { await extras(); return finish(); }
  // first start, no key
  rec('first start shows the bar', ui.bar.isVisible()); await shot(bar, '01-first'); rec('first start explains what to do, with a button', await J(bar, `!welcome_().hidden && /needs a free key/.test(welcome_().textContent)`.replaceAll('welcome_()', "document.getElementById('welcome')")));
  await say(bar, 'hi there'); await sleep(500);
  rec('Enter without a key asks for a key', (await log(bar)).some((x) => /needs your API key/.test(x)), JSON.stringify(await log(bar)));
  rec('Add my key can be clicked', await click(bar, '#log .act button')); await sleep(2000);
  work = ui.work && ui.work.webContents; rec('it opens Settings in the full window', work && (await view(work)) === 'settings'); await shot(work, '02-settings');
  rec('the key box can be clicked', await click(work, '#keybox')); await type(work, KEY); rec('Check and save can be clicked', await click(work, '#savekey')); await sleep(900);
  rec('the key is saved', ui.keys.has(), await J(work, `keystate.textContent`));
  rec('after saving a key the status is no longer "Needs you"', (await J(work, `statusEl.textContent`)) === 'Ready' && (await J(bar, `statusEl.textContent`)) === 'Ready', (await J(work, `statusEl.textContent`)) + '/' + (await J(bar, `statusEl.textContent`)));
  rec('Start chatting appears and works', (await click(work, '#startchat')) && (await view(work)) === 'chat'); await sleep(200); await shot(work, '02b-saved');
  await click(work, '#newconv'); await sleep(400); await shot(work, '02c-welcome'); rec('an example fills in the message box', (await click(work, '#welcome button')) && /Explain this/.test(await J(work, `cmd.value`)), await J(work, `cmd.value`)); await J(work, `cmd.value = ''`);
  // full window chat
  await click(work, '#side [data-view="chat"]'); await say(work, 'first question'); await idle(work);
  rec('typing and Enter in the full window gets an answer', (await log(work)).some((x) => /Answer to "first question"/.test(x))); await shot(work, '03-chat'); rec('Copy works', (await click(work, '#log .msg.bot .act button')) && /Copied/.test(await J(work, `document.querySelector('#log .msg.bot .act button').textContent`)));
  await say(work, 'BUSY now'); await idle(work); rec('Try again sends the same message again', await click(work, '#log .msg.err:last-child .act button')); await idle(work); rec('and it is answered', (await log(work)).some((x) => /Answer to "BUSY now"/.test(x)));
  await click(work, '#cmd'); await type(work, 'line one'); work.sendInputEvent({ type: 'keyDown', keyCode: 'Enter', modifiers: ['shift'] }); work.sendInputEvent({ type: 'char', keyCode: '\r', modifiers: ['shift'] }); work.sendInputEvent({ type: 'keyUp', keyCode: 'Enter', modifiers: ['shift'] }); await type(work, 'line two'); rec('Shift+Enter makes a new line', (await J(work, `cmd.value`)) === 'line one\nline two', JSON.stringify(await J(work, `cmd.value`))); await shot(work, '03b-lines'); await key(work, 'Enter'); await idle(work);
  // a second service
  await click(work, '#side [data-view="settings"]'); await click(work, '#keybox'); await type(work, 'gsk_' + 'x1'.repeat(24)); await click(work, '#savekey'); await sleep(900); rec('a key from another service is recognised and used', /Key saved for Groq/.test(await J(work, `keystate.textContent`)) && ui.store.get().service === 'groq', await J(work, `keystate.textContent`));
  await click(work, '#keybox'); await type(work, 'Zz9'.repeat(11)); await click(work, '#savekey'); await sleep(500); rec('a look-alike key asks which service, and opens the list', /Choose the service/.test(await J(work, `keystate.textContent`)) && (await J(work, `keymore.open && keybox.value.length > 0`)), await J(work, `keystate.textContent`)); await sleep(300); await shot(work, '02d-choose');
  await J(work, `(() => { service.value = 'mistral'; service.onchange(); savekey.click(); })()`); await sleep(900); rec('after choosing it is saved, with a model from its list', ui.store.get().service === 'mistral' && ui.store.get().models.mistral === 'mistral-small-latest' && ui.store.get().models.groq === 'openai/gpt-oss-120b', JSON.stringify(ui.store.get().models)); await shot(work, '02e-three');
  await J(work, `(() => { using.value = 'groq'; using.onchange(); })()`); await sleep(500); await click(work, '#side [data-view="chat"]'); await say(work, 'hello other'); await idle(work); rec('the chosen service answers, with its own key', (await log(work)).some((x) => /Other service here/.test(x)) && asked.other.url === '/openai/v1/chat/completions' && /gsk_/.test(asked.other.auth), JSON.stringify(asked.other && asked.other.url));
  rec('the chat screen still names no service', !/groq|mistral|google|gemini|openai/i.test(await J(work, `document.body.innerText`)));
  await J(work, `(() => { using.value = 'gemini'; using.onchange(); })()`); await sleep(400); rec('switching back uses the first key', ui.store.get().service === 'gemini');
  // settings button of the bar
  rec('Compact button works', await click(work, '#compact')); await sleep(600); rec('the bar is back', ui.bar.isVisible() && !ui.work.isVisible());
  rec('the gear can be clicked', await click(bar, '#gear')); await sleep(800); rec('the gear opens Settings', (await view(work)) === 'settings', await view(work));
  await click(work, '#side [data-view="chat"]'); await key(work, 'e', ['control']); await sleep(600);
  await key(bar, ',', ['control']); await sleep(800); rec('Ctrl+comma in the bar opens Settings', ui.work.isVisible() && (await view(work)) === 'settings', await view(work));
  // new conversation in the middle of an answer
  await click(work, '#side [data-view="chat"]'); await say(work, 'SLOW please'); await sleep(900);
  rec('there is a Stop button while it answers', !!(await at(work, '#stop')) && (await at(work, '#stop')).hit); await shot(work, '04-busy');
  await click(work, '#newconv'); await sleep(900);
  let l = await log(work); rec('New conversation during an answer leaves an empty conversation', l.length === 1 && /New conversation/.test(l[0]), JSON.stringify(l));
  await say(work, 'fresh start'); await idle(work); const c = asked[asked.length - 1].contents;
  rec('the old answer is not carried into the new conversation', c.length === 1 && c[0].role === 'user', JSON.stringify(c).slice(0, 300));
  // and straight after it, a second question while the old one is still closing
  await say(work, 'SLOW again'); await sleep(500); await J(work, `(() => { newconv.click(); setTimeout(() => { cmd.value = 'quick one'; cmd.dispatchEvent(new Event('input')); document.getElementById('send').click(); }, 40); })()`);
  await sleep(1500); l = await log(work); rec('a question sent right after New conversation is answered', l.some((x) => /Answer to "quick one"/.test(x)) && !l.some((x) => /old answer/.test(x)), JSON.stringify(l));
  // stop
  await say(work, 'SLOW stop me'); await sleep(900); await click(work, '#stop'); rec('Stop ends the answer', await idle(work, 2500));
  if (await J(work, `busy`)) { await click(work, '#cmd'); await key(work, 'Escape'); await idle(work); }
  // reading back while an answer streams
  await say(work, 'SLOW scroll'); await sleep(4500); await J(work, `log.style.maxHeight = '120px'`); await sleep(300); { const p = await J(work, `(() => { const r = log.getBoundingClientRect(); return { x: Math.round(r.x + 60), y: Math.round(r.y + 40) }; })()`); work.sendInputEvent({ type: 'mouseWheel', x: p.x, y: p.y, deltaX: 0, deltaY: 3000, canScroll: true }); } await sleep(900);
  const s1 = await J(work, `[log.scrollTop, log.scrollHeight]`); await sleep(1000); const s2 = await J(work, `[log.scrollTop, log.scrollHeight]`); rec('scrolling up while it answers is left alone', s2[1] > s1[1] && s2[0] === s1[0], JSON.stringify([s1, s2])); await J(work, `log.style.maxHeight = ''`); await click(work, '#cmd'); await key(work, 'Escape'); await idle(work);
  // pictures
  const mk = `const u = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));`;
  await J(work, `(() => { ${mk} addFiles([1, 2, 3, 4, 5].map((n) => new File([u], n + '.png', { type: 'image/png' }))); })()`); await sleep(500);
  rec('choosing 5 pictures keeps 4 and says why', (await J(work, `document.querySelectorAll('#thumbs .th').length`)) === 4 && (await log(work)).some((x) => /up to 4 pictures/.test(x)), JSON.stringify((await log(work)).slice(-2))); await shot(work, '05-thumbs');
  await say(work, 'four pictures'); await idle(work); rec('they are sent', (await log(work)).some((x) => /with 4 pictures/.test(x)));
  await J(work, `(() => { ${mk} const big = new Uint8Array(5.5 * 1024 * 1024); big.set(u); addFiles([new File([big], 'photo.png', { type: 'image/png' })]); })()`); await sleep(1500);
  await say(work, 'big photo'); await idle(work, 20000); rec('a 5.5 MB photo is sent and shown', (await log(work)).some((x) => /big photo.*with 1 pictures/.test(x)) && (await J(work, `document.querySelectorAll('#log .msg.user:last-of-type img, #log .msg.user img').length`)) >= 5, JSON.stringify((await log(work)).slice(-2)));
  // a long conversation, then an error, then carry on
  await click(work, '#newconv');
  for (let i = 0; i < 21; i++) { await J(work, `(() => { cmd.value = 'q${i}'; document.getElementById('send').disabled = false; document.getElementById('send').click(); })()`); await idle(work); }
  failNext = 1; await say(work, 'this one fails'); await idle(work); await say(work, 'after the error'); const alive = await idle(work, 5000); await sleep(200);
  rec('after an error in a long conversation it still answers', alive && (await log(work)).some((x) => /Answer to "after the error"/.test(x)), JSON.stringify((await log(work)).slice(-3)));
  const cc = asked[asked.length - 1].contents; rec('the failed question is not left in the conversation', !JSON.stringify(cc).includes('this one fails') && cc.every((m, i) => m.role === (i % 2 ? 'model' : 'user')), cc.map((m) => m.role[0]).join(''));
  // the first full window opened in the middle of an answer cannot be tested here (it is already open); the bar mirrors it
  // themes
  await click(work, '#side [data-view="settings"]');
  for (const t of ['light', 'dark', 'desk']) { await J(work, `theme.value = '${t}'; theme.onchange()`); await sleep(500); await shot(work, '06-theme-' + t + '-settings'); await click(work, '#side [data-view="chat"]'); await shot(work, '06-theme-' + t + '-chat'); await click(work, '#side [data-view="settings"]'); }
  for (const t of ['light', 'dark']) { await J(work, `theme.value = '${t}'; theme.onchange()`); ui.setLayout('compact'); await sleep(700); await shot(bar, '07-bar-' + t); { const h = ui.bar.getBounds().height, c = await J(bar, `card.getBoundingClientRect().height`); rec('no invisible area under the bar (' + t + ')', h - c < 14, h + ' vs ' + c); } ui.setLayout('work'); await sleep(500); }
  await J(work, `theme.value = 'desk'; theme.onchange()`);
  // small full window
  ui.work.unmaximize(); ui.work.setBounds({ x: 60, y: 60, width: 600, height: 480 }); await sleep(700); await click(work, '#side [data-view="chat"]'); await shot(work, '08-small'); rec('in a small window the message box can be used', !!(await at(work, '#cmd')) && (await at(work, '#cmd')).hit);
  // bar: date popup, shrink, open
  ui.setLayout('compact'); await sleep(700); await shot(bar, '09-bar'); rec('the bar shows the newest messages when it opens', await J(bar, `log.scrollHeight - log.scrollTop - log.clientHeight < 40`), await J(bar, `log.scrollTop + '/' + log.scrollHeight`)); rec('the clock opens its details', (await click(bar, '#ichip')) && !(await J(bar, `ipop.hidden`))); await shot(bar, '10-clock');
  await key(bar, 'Escape'); rec('Escape closes the clock details without hiding the bar', ui.bar.isVisible() && (await J(bar, `ipop.hidden`)));
  await J(bar, `window.pinMini()`); await sleep(500); await shot(bar, '11-mini'); const mb = ui.bar.getBounds(); rec('it shrinks to the logo', mb.width < 200, JSON.stringify(mb));
  await click(bar, '#logo'); await sleep(500); rec('a click on the logo opens it again', ui.bar.getBounds().width > 800, JSON.stringify(ui.bar.getBounds()));
  await J(bar, `window.pinMini()`); await sleep(400);
  { const p = await at(bar, '#logo'); if (p) { bar.sendInputEvent({ type: 'mouseDown', x: p.x, y: p.y, globalX: 500, globalY: 300, button: 'left', clickCount: 1 }); bar.sendInputEvent({ type: 'mouseMove', x: p.x + 12, y: p.y + 6, globalX: 540, globalY: 330, button: 'left', modifiers: ['leftButtonDown'] }); await sleep(100); bar.sendInputEvent({ type: 'mouseUp', x: p.x + 12, y: p.y + 6, globalX: 540, globalY: 330, button: 'left', clickCount: 1 }); await sleep(400); } rec('dragging the logo does not open the bar', ui.bar.getBounds().width < 200, JSON.stringify(ui.bar.getBounds())); }
  await J(bar, `setMini(false)`); await sleep(400);
  await click(bar, '#cmd'); await key(bar, 'Escape'); rec('Escape hides the bar', !ui.bar.isVisible()); ui.show(); await sleep(400); rec('opening TorinAI again brings it back', ui.bar.isVisible());
  finish();

  async function utilities() {
  ui.keys.save(KEY); ui.setLayout('work'); await sleep(2000); work = ui.work.webContents; const T = (sel) => J(work, `document.querySelector(${JSON.stringify(sel)})?.innerText || ''`), back = () => click(work, '.uback');
  rec('Utilities opens a dashboard of cards', (await click(work, '#side [data-view="utils"]')) && (await J(work, `document.querySelectorAll('.ucard').length`)) === 6); await sleep(500); await shot(work, '20-dashboard');
  await click(work, '.ucard[data-id="notes"] .utop'); await click(work, '.narea'); await type(work, 'Buy milk'); await sleep(500); rec('a note saves by itself', ui.utils.all().notes.data[0].text === 'Buy milk', JSON.stringify(ui.utils.all().notes.data)); await shot(work, '21-notes'); await back(); rec('its card shows it', /Buy milk/.test(await T('.ucard[data-id="notes"] .upre')));
  await click(work, '.ucard[data-id="todo"] .utop'); await type(work, 'Wash car'); await key(work, 'Enter'); await type(work, 'Call mum'); await key(work, 'Enter'); await click(work, '.todos input'); rec('to-dos can be added and ticked', JSON.stringify(ui.utils.all().todo.data.map((t) => t.text + t.done)) === '["Call mumtrue","Wash carfalse"]', JSON.stringify(ui.utils.all().todo.data)); await shot(work, '22-todo'); await back();
  await click(work, '.ucard[data-id="calc"] .utop'); await type(work, '120*1.07'); await key(work, 'Enter'); rec('the calculator answers', /128\.4/.test(await T('.bigclock')), await T('.bigclock')); await shot(work, '23-calc'); await back();
  await click(work, '.ucard[data-id="chart"] .utop'); await type(work, 'Cats 3'); await key(work, 'Enter'); await type(work, 'Dogs 5'); await sleep(500); rec('the chart draws', await J(work, `(() => { const c = document.querySelector('.bigchart'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v) => v > 0); })()`)); await click(work, '.ugear'); await J(work, `(() => { const s = document.querySelector('.uside select'); s.value = 'bars'; s.onchange(); })()`); await sleep(400); rec('its settings are its own', ui.utils.all().chart.settings.kind === 'bars' && !Object.keys(ui.utils.all().notes.settings).length); await shot(work, '24-chart'); await back();
  await click(work, '.ucard[data-id="sketch"] .utop'); { const p = await at(work, '.paper'); if (p) { work.sendInputEvent({ type: 'mouseDown', x: p.x - 100, y: p.y, button: 'left', clickCount: 1 }); for (let i = 0; i < 10; i++) work.sendInputEvent({ type: 'mouseMove', x: p.x - 100 + i * 20, y: p.y + (i % 2) * 40, button: 'left', modifiers: ['leftButtonDown'] }); work.sendInputEvent({ type: 'mouseUp', x: p.x + 80, y: p.y, button: 'left', clickCount: 1 }); await sleep(400); } } rec('a sketch can be drawn and is kept', /^data:image\/jpeg/.test(ui.utils.all().sketch.data || '')); await shot(work, '25-sketch');
  await J(work, `[...document.querySelectorAll('.umain .chips button')].pop().id = 'askit'`); await click(work, '#askit'); await sleep(500); rec('Ask about it puts it in the message box, unsent', (await view(work)) === 'chat' && (await J(work, `document.querySelectorAll('#thumbs .th').length`)) === 1 && !asked.length); await J(work, `(() => { attached.length = 0; renderThumbs(); })()`);
  await click(work, '#side [data-view="utils"]'); await click(work, '.ucard[data-id="timer"] .utop'); await click(work, '.umain .chips button'); await sleep(400); rec('the timer starts', /^(1:00|0:5\d)$/.test(await T('.bigclock')) && !!ui.utils.all().timer.alarm, await T('.bigclock')); await shot(work, '26-timer'); ui.utils.set('timer', { alarm: { at: Date.now() + 300, text: 'Tea is ready' } }); await sleep(900); rec('it says when time is up', /Tea is ready/.test(await T('.toast')), await T('.toast')); await click(work, '.toast button');
  await back(); await click(work, '.utabs [data-tab="all"]'); await sleep(300); await shot(work, '27-all'); rec('all nine are listed', (await J(work, `document.querySelectorAll('.ucard').length`)) === 9); await click(work, '.ucard[data-id="todo"] .upin'); await click(work, '.utabs [data-tab="dash"]'); rec('a card can be taken off the dashboard', (await J(work, `document.querySelectorAll('.ucard').length`)) === 5 && !ui.utils.all().todo.pinned);
  await click(work, '.utabs [data-tab="all"]'); await click(work, '.ucard[data-id="voice"] .utop'); await sleep(300); await shot(work, '28-voice'); await click(work, '.uperm button'); await sleep(200); await shot(work, '29-permission'); rec('allowing is a clear question, and starts at Not now', (await J(work, `document.activeElement.textContent`)) === 'Not now' && !ui.utils.can('voice', 'microphone')); await click(work, '.askbox .on'); rec('allowing works', ui.utils.can('voice', 'microphone')); await click(work, '.uperm button'); rec('and can be taken back', !ui.utils.can('voice', 'microphone'));
  await click(work, '.uside .tick input'); await click(work, '#side [data-view="chat"]'); rec('switching one off removes its button', !(await at(work, '#mic')) && !!(await at(work, '#shot'))); rec('without permission the main process refuses', (await J(work, `api.screenshot()`)) === null && !words.length);
  await click(work, '#side [data-view="utils"]'); await key(work, 'Escape'); rec('Escape goes back to the chat', (await view(work)) === 'chat'); for (const t of ['light', 'dark', 'desk']) { await J(work, `(() => { setView('utils'); theme.value = '${t}'; theme.onchange(); })()`); await sleep(600); await shot(work, '30-' + t); }
  ui.work.unmaximize(); ui.work.setBounds({ x: 60, y: 60, width: 600, height: 480 }); await sleep(700); await shot(work, '31-small');
  }

  async function extras() {
  ui.keys.save(KEY); ui.keys.save('gsk_' + 'x1'.repeat(24), 'groq'); ui.store.set({ models: { groq: 'openai/gpt-oss-120b' } }); ui.setLayout('work'); await sleep(2000); work = ui.work.webContents;
  await say(work, 'first question'); await idle(work);
  // saved chats
  await click(work, '#side [data-view="chat"]'); rec('earlier chats are listed', (await J(work, `document.querySelectorAll('#chatlist .chatrow').length`)) >= 1, await J(work, `chatlist.innerText`)); await click(work, '#newconv'); await sleep(300); await say(work, 'about blue whales'); await idle(work);
  await click(work, '#findchat'); await type(work, 'first question'); await sleep(200); rec('Find a chat finds words inside a chat', (await J(work, `document.querySelectorAll('#chatlist .chatrow').length`)) === 1, await J(work, `chatlist.innerText`));
  rec('clicking an old chat opens it', (await click(work, '#chatlist .copen')) && (await log(work)).some((x) => /Answer to "first question"/.test(x)), JSON.stringify(await log(work)).slice(0, 200)); await say(work, 'carry on'); await idle(work); rec('and it carries on from there', /first question/.test(JSON.stringify(asked[asked.length - 1].contents)) && !/blue whales/.test(JSON.stringify(asked[asked.length - 1].contents)));
  await J(work, `(() => { findchat.value = ''; findchat.oninput(); })()`); await shot(work, '12-chats'); const before = ui.chats.list().length; const del = '#chatlist .chatrow:last-child .cdel'; await click(work, del); rec('deleting a chat takes two clicks', ui.chats.list().length === before && (await click(work, del)) && ui.chats.list().length === before - 1, before + ' ' + ui.chats.list().length); ui.chats.flush();
  { const raw = fs.readFileSync(path.join(dataDir, 'chats.bin')); rec('the saved file is encrypted', raw.length > 50 && !raw.includes('whales')); }
  // a second key when the first one is busy
  await J(work, `(() => { using.value = 'groq'; using.onchange(); })()`); await sleep(400); await click(work, '#newconv'); await say(work, 'OTHERFULL hello'); await idle(work); rec('when one service is used up, the other key is offered', /Use my other key/.test(await J(work, `document.querySelector('#log .msg.err:last-child .act').innerText`))); await shot(work, '13-backup');
  await click(work, '#log .msg.err:last-child .act button'); await idle(work); rec('one click switches and answers', ui.store.get().service === 'gemini' && (await log(work)).some((x) => /Answer to "OTHERFULL hello"/.test(x)), JSON.stringify((await log(work)).slice(-2)));
  // the audio panel
  rec('the audio panel waits for permission', /not allowed yet/i.test(await J(work, `document.querySelector('#audiop .atitle').title || document.querySelector('#audiop .atitle').textContent`)) && !words.length); await click(work, '#aallow'); await click(work, '.askbox .on'); await sleep(900);
  rec('the audio panel shows the song', (await J(work, `document.querySelector('#audiop .atitle').title + '/' + document.querySelector('#audiop .aartist').textContent`)) === 'Faucet Failure/Ski Mask The Slump God'); await shot(work, '14-audio');
  rec('pause, next and back reach the player', (await click(work, '#aplay')) && (await click(work, '#anext')) && (await click(work, '#aprev')) && words.join() === 'toggle,next,prev', words.join() + JSON.stringify(await at(work, "#aprev"))); await sleep(400); rec('it then says Paused', /Paused/.test(await J(work, `document.querySelector('#audiop .astate').innerText`)));
  rec('the volume slider works', (await click(work, '#avolume')) && /vol (4|5)\d/.test(words.join()), words.join() + JSON.stringify(await at(work, "#avolume"))); rec('the panel can be hidden and shown', (await click(work, '#audiox')) && (await J(work, `getComputedStyle(rail).display`)) === 'none' && (await click(work, '#audiobtn')) && (await J(work, `getComputedStyle(rail).display`)) !== 'none');
  // screenshot, voice
  await click(work, '#shot'); rec('the first screenshot asks permission, and Not now takes nothing', (await J(work, `document.querySelector('.askbox b').textContent`)) === 'Take a picture of your screen' && (await click(work, '.askbox button')) && (await J(work, `document.querySelectorAll('#thumbs .th').length`)) === 0); await click(work, '#shot'); await click(work, '.askbox .on'); await sleep(300); await J(work, `(() => { attached.length = 0; renderThumbs(); })()`);
  rec('the screenshot button adds a preview and sends nothing', await (async () => { const n = asked.length; return (await click(work, '#shot')) && (await J(work, `document.querySelectorAll('#thumbs .th').length`)) === 1 && asked.length === n; })()); await say(work, 'what is this'); await idle(work); rec('it is sent with the question', (await log(work)).some((x) => /what is this" with 1 pictures/.test(x)), JSON.stringify((await log(work)).slice(-3)));
  rec('the microphone button can be clicked', !!(await at(work, '#mic')) && (await at(work, '#mic')).hit); await J(work, `(() => { const c = new AudioContext(), o = c.createOscillator(), d = c.createMediaStreamDestination(); o.connect(d); o.start(); navigator.mediaDevices.getUserMedia = async () => d.stream; })()`); await click(work, '#mic'); await click(work, '.askbox .on'); await sleep(1200); await shot(work, '15-listening'); await click(work, '#mic'); await sleep(1500);
  rec('spoken words land in the box and are not sent', (await J(work, `cmd.value`)) === 'spoken words' && !!asked.voice && Buffer.from(asked.voice.contents[0].parts[0].inlineData.data, 'base64').toString('latin1', 0, 4) === 'RIFF', await J(work, `cmd.value`)); await J(work, `(() => { cmd.value = ''; syncSend(); })()`);
  }
});
const errs = [];
app.on('web-contents-created', (_e, wc) => wc.on('console-message', (e, lvl, msg) => { const m = e.message || msg, L = e.level || lvl; if (L === 'error' || L === 3) errs.push(m); }));
