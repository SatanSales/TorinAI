// Nothing a person writes may get lost: the real windows with a pretend service. Run with Electron: words.js <output file>
const { app } = require('electron'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { createApp } = require('../../src/main');
const res = [], rec = (name, ok, detail = '') => res.push({ name, ok: !!ok, detail: String(detail).slice(0, 400) }), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const end = (code) => { fs.writeFileSync(process.argv[2], JSON.stringify({ total: res.length, failed: res.filter((x) => !x.ok).length, results: res }, null, 1)); app.exit(code); };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'torin-words-')); app.setPath('userData', dir); app.on('window-all-closed', () => {});
let how = 'ok', sent = [], asks = 0; const GOOD = 'AIza' + 'x'.repeat(35), PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const FULL = JSON.stringify({ error: { message: 'quota', details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier', quotaValue: '20' }] }] } });
async function fetchImpl(u, o = {}) {
  if (!o.body) return Response.json({ models: ['gemini-flash-latest', 'gemini-flash-lite-latest'].map((n) => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) });
  const q = JSON.parse(o.body).contents.at(-1).parts, text = q.at(-1).text, model = /models\/([^:]+)/.exec(u)[1]; sent.push({ model, text, pics: q.length - 1 });
  if (how === 'slow') await new Promise((r, no) => { const t = setTimeout(r, 1500); if (o.signal) o.signal.addEventListener('abort', () => { clearTimeout(t); no(new Error('stopped')); }); });
  if (how === 'full' && !/lite/.test(model)) return new Response(FULL, { status: 429 });
  return new Response('data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: 'answer to ' + text.slice(0, 40) }] }, finishReason: 'STOP' }] }) + '\n\n');
}
app.whenReady().then(async () => {
  const ui = createApp({ dataDir: dir, fetchImpl, askOpen: async () => { asks++; return false; } }); await ui.start(); await sleep(1200);
  const J = (w, c) => w.webContents.executeJavaScript(c, true), log = (w) => J(w, "document.getElementById('log').innerText"), until = async (f, ms = 6000) => { const e = Date.now() + ms; while (Date.now() < e) { if (await f()) return true; await sleep(100); } return false; };
  const free = (w) => until(async () => !(await J(w, 'busy')) && !(await J(w, 'pending')));
  const ask = async (w, t) => { if (w !== ui.bar) await free(w); return J(w, `cmd.value = ${JSON.stringify(t)}; submit(); 1`); }, press = (w, label) => J(w, `(() => { const b = [...document.querySelectorAll('button')].filter((x) => x.offsetWidth && x.textContent === ${JSON.stringify(label)}).at(-1); if (b) b.click(); return !!b; })()`), saved = () => ui.chats.list().map((c) => ui.chats.get(c.id).items.map((i) => i.kind[0] + ':' + i.text.slice(0, 30)).join(','));

  await ask(ui.bar, 'my first question'); await sleep(300); rec('without a key the question stays and a key is asked for', /my first question/.test(await log(ui.bar)) && /Your question stays here/.test(await log(ui.bar)));
  await press(ui.bar, 'Add my key'); await until(async () => ui.work && ui.work.isVisible()); await sleep(1500);
  await J(ui.work, `document.getElementById('keysteps').open = true; keybox.value = '${GOOD}'; savekey.click(); 1`); rec('after the key is saved the question can be sent with one click', await until(() => press(ui.work, 'Send my question now')), await J(ui.work, 'keystate.textContent'));
  rec('and it is answered', await until(async () => /answer to my first question/.test(await log(ui.work))) && !/without an answer/.test(await log(ui.work)), await log(ui.work));

  const one = ui.chats.list()[0].id; await J(ui.work, 'window.api.newChat(); 1'); await sleep(300); how = 'slow'; await ask(ui.work, 'the second question'); await sleep(300);
  await J(ui.bar, "cmd.value = 'from the other window'; attached = []; busy = false; submit(); 1"); await sleep(300); rec('a message sent while an answer is running goes back into its box', (await J(ui.bar, 'cmd.value')) === 'from the other window' && !saved().some((x) => /from the other/.test(x)), await J(ui.bar, 'cmd.value')); await J(ui.bar, "cmd.value = ''; 1");
  await J(ui.work, `window.api.openChat('${one}'); 1`); await sleep(500); rec('another chat opened while it answers: the question is kept', saved().includes('u:the second question'), saved().join(' | '));
  how = 'ok'; await J(ui.work, `window.api.openChat('${ui.chats.list().find((c) => /second/.test(c.title)).id}'); 1`); await sleep(400); rec('opened again, it can be sent again', await press(ui.work, 'Send it now') && await until(() => saved().includes('u:the second question,b:answer to the second question')), saved().join(' | '));

  how = 'full'; await ask(ui.work, 'the third question'); await until(async () => /for today/.test(await log(ui.work))); const t = await log(ui.work);
  rec('a daily limit says so, and when it starts again', /for today \(20 requests a day\)\. It starts again at \d+:\d\d [AP]M/.test(t) && !/Try again/.test(t.split('for today')[1]), t.slice(-200));
  rec('a lighter model of the same service answers', await press(ui.work, 'Try a lighter model') && await until(async () => /answer to the third question/.test(await log(ui.work))) && sent.at(-1).model === 'gemini-flash-lite-latest', JSON.stringify(sent.at(-1))); how = 'ok';

  await J(ui.work, `cmd.value = 'a draft'; attached.push({ url: 'data:image/png;base64,${PNG}', data: '${PNG}' }); renderThumbs(); 1`); ui.setLayout('compact'); const both = (w) => J(w, 'cmd.value + attached.length');
  rec('a draft and its picture go along to the bar', await until(async () => (await both(ui.bar)) === 'a draft1') && (await both(ui.work)) === '0', await both(ui.bar)); ui.setLayout('work'); rec('and back', await until(async () => (await both(ui.work)) === 'a draft1') && (await both(ui.bar)) === '0', await both(ui.work));
  await J(ui.work, 'attached = []; renderThumbs(); 1');

  await ask(ui.work, 'a'.repeat(20000)); rec('a long text arrives whole', await until(() => sent.at(-1).text.length === 20000), sent.at(-1).text.length); await until(async () => !(await J(ui.work, 'busy')));
  const n = sent.length; await ask(ui.work, 'b'.repeat(60000)); await sleep(400); rec('one that is too long is not sent, not cut and not lost', sent.length === n && (await J(ui.work, 'cmd.value.length')) === 60000 && /60,000 letters/.test(await log(ui.work)), sent.length - n); await J(ui.work, "cmd.value = ''; 1");

  await J(ui.work, "(() => { const dt = new DataTransfer(); dt.items.add(new File(['x'], 'bill.pdf', { type: 'application/pdf' })); document.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); })()"); await sleep(300);
  rec('a dropped document is explained, with the way to Tasks', /"bill\.pdf" cannot go into the chat/.test(await log(ui.work)) && await press(ui.work, 'Open Tasks') && (await J(ui.work, 'document.body.dataset.view')) === 'tasks'); await J(ui.work, "setView('chat')");

  for (const q of ['start a story about a dragon', 'bring up three arguments for solar power']) { await ask(ui.work, q); await until(async () => (await log(ui.work)).includes('answer to ' + q), 25000); }
  rec('ordinary sentences with "start" or "bring up" ask for no permission', asks === 0 && (await log(ui.work)).includes('answer to bring up'), asks);
  await ask(ui.work, 'open youtube'); rec('a real request to open something still asks', await until(() => asks === 1), asks);
  await until(async () => !(await J(ui.work, 'busy'))); ui.stop(); end(0);
}).catch((e) => { rec('crash', false, e.stack); end(1); });
setTimeout(() => { rec('finished in time', false); end(1); }, 80000);
