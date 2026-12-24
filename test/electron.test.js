// Runs the real-Electron harness: the real TorinAI windows against a FAKE Gemini server on this PC (no real key, no real Google).
// Needs electron.exe: it uses ./node_modules after "npm install", or set ELECTRON_EXE.
const test = require('node:test'); const assert = require('node:assert');
const { spawnSync } = require('child_process'); const fs = require('fs'); const path = require('path'); const os = require('os');
const candidates = [process.env.ELECTRON_EXE, path.join(__dirname, '..', 'node_modules', 'electron', 'dist', 'electron.exe')].filter(Boolean);
const exe = process.env.ELECTRON_EXE === 'none' ? '' : candidates.find((c) => fs.existsSync(c));
// each failed check on a line of its own, so that GitHub can show it
const failed = (res) => { const l = res.results.filter((x) => !x.ok).map((x) => x.name + ' :: ' + x.detail); for (const x of l) console.log('FAILED ' + x.replace(/\s+/g, ' ').slice(0, 600)); return l; };
test('real windows: key box, encrypted key, streaming answers, pictures, errors, Stop, foreign page and outside connections blocked', { skip: !exe && 'no electron.exe found (run npm install or set ELECTRON_EXE)', timeout: 180000 }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'torin-t-'));
  const r = spawnSync(exe, [path.join(__dirname, 'harness', 'chat-gemini.js'), out], { timeout: 170000, cwd: path.join(__dirname, '..') });
  const res = JSON.parse(fs.readFileSync(path.join(out, 'chat.json'), 'utf8'));
  const bad = failed(res);
  assert.deepStrictEqual(bad, []); assert.ok(res.total >= 30); assert.strictEqual(r.status, 0);
});
test('the sealed box: programs that attack it reach no internet, no files, no app, and are stopped in time', { skip: !exe && 'no electron.exe found (run npm install or set ELECTRON_EXE)', timeout: 90000 }, () => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'torin-t-')), 'box.json'); spawnSync(exe, [path.join(__dirname, 'harness', 'box.js'), out], { timeout: 80000, cwd: path.join(__dirname, '..') });
  const res = JSON.parse(fs.readFileSync(out, 'utf8')); assert.deepStrictEqual(failed(res), []); assert.ok(res.total >= 30);
});
test('nothing a person writes gets lost: first question, drafts, long texts, other chats, limits', { skip: !exe && 'no electron.exe found (run npm install or set ELECTRON_EXE)', timeout: 100000 }, () => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'torin-t-')), 'words.json'); spawnSync(exe, [path.join(__dirname, 'harness', 'words.js'), out], { timeout: 90000, cwd: path.join(__dirname, '..') });
  const res = JSON.parse(fs.readFileSync(out, 'utf8')); assert.deepStrictEqual(failed(res), []); assert.ok(res.total >= 15);
});
test('saved data: a copy before a new version, notices about the limit and about a newer version, deleted means deleted', { skip: !exe && 'no electron.exe found (run npm install or set ELECTRON_EXE)', timeout: 60000 }, () => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'torin-t-')), 'saved.json'); spawnSync(exe, [path.join(__dirname, 'harness', 'saved.js'), out], { timeout: 50000, cwd: path.join(__dirname, '..') });
  const res = JSON.parse(fs.readFileSync(out, 'utf8')); assert.deepStrictEqual(failed(res), []); assert.strictEqual(res.total, 7);
});
const speech = path.join(process.env.APPDATA || '', 'TorinAI', 'speech', 'voice', 'model', 'model.onnx');
test('the loaded voice: every word, quick, stops at once, survives a crash, goes when it is quiet', { skip: (!exe && 'no electron.exe found (run npm install or set ELECTRON_EXE)') || (!fs.existsSync(speech) && 'the natural voice is not set up on this PC'), timeout: 90000 }, () => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'torin-t-')), 'loaded.json'); spawnSync(exe, [path.join(__dirname, 'harness', 'loaded.js'), out], { timeout: 80000, cwd: path.join(__dirname, '..') });
  const res = JSON.parse(fs.readFileSync(out, 'utf8')); assert.deepStrictEqual(failed(res), []); assert.strictEqual(res.total, 13);
});
test('when the service cannot answer, the model on this PC does; a refused key is said, and nothing goes online by itself', { skip: !exe && 'no electron.exe found (run npm install or set ELECTRON_EXE)', timeout: 100000 }, () => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'torin-t-')), 'fallback.json'); spawnSync(exe, [path.join(__dirname, 'eval', 'openjarvis-window.js'), 'fallback', out], { timeout: 90000, cwd: path.join(__dirname, '..') });
  const res = JSON.parse(fs.readFileSync(out, 'utf8')); assert.deepStrictEqual([res.crash, res.crashes, res.rows.filter((r) => !r.ok).map((r) => r.name + ' :: ' + r.log)], [undefined, [], []]); assert.strictEqual(res.rows.length, 10);
});
