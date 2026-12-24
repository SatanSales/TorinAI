// The copy before a new version, and the two notices about saved chats, in the real window with the real Windows encryption and made-up chats.
// electron.exe test\harness\saved.js <out.json>
const { app, safeStorage } = require('electron'), path = require('path'), fs = require('fs'), os = require('os');
const out = process.argv[2], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'torin-svd-')); app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'torin-svp-')));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), results = [], rec = (name, ok, detail) => { results.push({ name, ok: !!ok, detail: String(detail == null ? '' : detail).slice(0, 400) }); fs.writeFileSync(out, JSON.stringify({ total: results.length, failed: results.filter((r) => !r.ok).length, results }, null, 1)); };
process.on('uncaughtException', (e) => { rec('CRASH ' + (e && e.stack), false); app.exit(3); }); process.on('unhandledRejection', (e) => { rec('REJECTION ' + (e && e.stack), false); app.exit(2); }); app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const { createChats } = require('../../src/chats'), c = createChats({ dir, safe: safeStorage }); for (let i = 0; i < 485; i++) c.put('chat' + String(i).padStart(4, '0'), [{ kind: 'user', text: 'made-up question ' + i }]); c.flush();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ uiMode: 'work', keyring: { groq: safeStorage.encryptString('gsk_made_up_key').toString('base64') } })); const before = fs.readFileSync(path.join(dir, 'chats.bin'));
  const { createApp } = require('../../src/main'), t = Date.now(), ui = createApp({ dataDir: dir, updateFirst: 1e8, onOpenKeyPage() {}, mediaStart: () => { throw new Error('none'); } }), took = Date.now() - t;
  const home = path.join(dir, 'copies'), name = fs.readdirSync(home).find((f) => f.startsWith('before-')) || 'none', copy = (f) => fs.readFileSync(path.join(home, name, f)); rec('a copy is made, the same as the original', copy('chats.bin').equals(before), name + ', ' + took + ' ms for everything up to the windows'); rec('no key in the copy', !/keyring|keyEnc/.test(copy('settings.json').toString()));
  await ui.start(); ui.setLayout('work'); await sleep(2500); const wc = ui.work.webContents, J = (x) => wc.executeJavaScript(x, true), notes = () => J(`[...document.querySelectorAll('#side .note')].filter((n) => n.offsetHeight > 5 && n.offsetWidth > 60).map((n) => n.textContent).join(' / ')`);
  rec('the window says that the limit is near', /485 of 500 chats are saved/.test(await notes()), await notes()); fs.writeFileSync(out + '.png', (await wc.capturePage()).toPNG());
  await J(`window.api.deleteChat('chat0484')`); await sleep(900); rec('deleted from the copy too', !JSON.parse(safeStorage.decryptString(copy('chats.bin'))).some((x) => x.id === 'chat0484') && JSON.parse(safeStorage.decryptString(copy('chats.bin'))).length === 484);
  await J(`window.api.clearChats()`); await sleep(900); rec('all deleted: also from the copy', JSON.parse(safeStorage.decryptString(copy('chats.bin'))).length === 0 && !/of 500/.test(await notes()));
  require('../../src/vault').newer.add('chats'); wc.send('chats', { list: [], current: '', on: true, near: 0, newer: true }); await sleep(300); rec('the window says that a newer version is needed', /written by a newer TorinAI/.test(await notes()), await notes());
  ui.stop(); rec('done', true); app.exit(0);
});
