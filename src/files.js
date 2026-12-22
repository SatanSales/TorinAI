// The File workshop's hands. It can open only files the person picks in a Windows file window; the screen gets a number for each, never a path.
// Results are always NEW files; nothing is written over or deleted. The one thing that changes an original is renaming, which can be undone.
const fs = require('fs');
const path = require('path');
const pdf = require('./pdf'); const { inspect, entry } = require('./archive'); const { look } = require('./hidden');
const MAX = 300 * 1024 * 1024, MANY = 300, HOLD = 400 * 1024 * 1024, JOB = 1024 * 1024 * 1024;
const KINDS = { pdf: ['PDF files', ['pdf']], image: ['Pictures', ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'ico']], photo: ['Pictures', ['jpg', 'jpeg', 'png', 'webp']], scan: ['Scans and pictures', ['pdf', 'png', 'jpg', 'jpeg', 'bmp', 'gif', 'tif', 'tiff']], words: ['Documents', ['txt', 'md', 'csv', 'json', 'xml', 'html', 'log', 'js', 'py', 'css', 'ini', 'docx', 'pdf', 'png', 'jpg', 'jpeg']], archive: ['Archives', ['zip', 'tar', 'gz', 'tgz', 'docx', 'xlsx', 'pptx', 'jar', 'apk', 'epub']], any: ['All files', ['*']] };
const OUT = new Set(['png', 'jpg', 'webp', 'pdf', 'txt']);
const extOf = (f) => path.extname(f).slice(1).toLowerCase();
const BADNAME = /[\\/:*?"<>|\u0000-\u001f]|[. ]$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;

function createFiles({ choose, chooseFolder, helper, picture, showInFolder, where = () => 'next' }) {
  const known = new Map(), docs = new Map(); let count = 0, undo = null;
  const add = (p) => { for (const [id, f] of known) if (f === p) return id; const id = 'f' + ++count; known.set(id, p); return id; };
  const of = (id) => { const p = known.get(id); if (!p) throw new Error('Choose the file again.'); return p; };
  const bytes = (id) => { const p = of(id), s = fs.statSync(p); if (s.size > MAX) throw new Error('That file is too big (300 MB is the most).'); return fs.readFileSync(p); };
  const info = (id) => { const p = of(id); return { id, name: path.basename(p), size: fs.statSync(p).size, ext: extOf(p) }; };
  // opened PDFs are held for a moment, but never more than HOLD bytes of them besides the newest
  const doc = (id) => { let d = docs.get(id); if (!d) { d = pdf.open(bytes(id)); docs.set(id, d); let sum = 0; for (const k of [...docs.keys()].reverse()) { sum += docs.get(k).b.length; if (k !== id && sum > HOLD) docs.delete(k); } } return d; };
  const WINDOWS = 'Windows could not open that file. It may be in use, moved or protected.', plain = (e) => (e.code && /^E[A-Z]+$/.test(e.code) ? WINDOWS : '');
  async function place(id) { const own = path.dirname(of(id)); if (where() !== 'ask') return own; const d = await chooseFolder(); if (!d) { const e = new Error(''); e.cancel = true; throw e; } return d; }
  // a new file with a name that is not taken
  function put(dir, base, tag, ext, data) {
    if (!OUT.has(ext)) throw new Error('unknown kind'); const stem = (base + (tag ? ' ' + tag : '')).slice(0, 180);
    for (let i = 1; i < 1000; i++) { const p = path.join(dir, stem + (i > 1 ? ' (' + i + ')' : '') + '.' + ext); try { fs.writeFileSync(p, data, { flag: 'wx' }); return { ...info(add(p)), path: undefined }; } catch (e) { if (e.code !== 'EEXIST') throw new Error('Windows did not let TorinAI save in that folder. Choose "Ask me each time" in the settings and pick another one.'); } }
    throw new Error('No free file name was found.');
  }
  const stem = (id) => path.basename(of(id), path.extname(of(id)));
  const parts = (l) => { if (!Array.isArray(l) || !l.length || l.length > 5000) throw new Error('Choose some pages first.'); const ids = [...new Set(l.map((x) => x[0]))], open = new Map(); if (ids.reduce((a, id) => a + fs.statSync(of(id)).size, 0) > JOB) throw new Error('Those PDFs are too big together (1 GB is the most).'); for (const id of ids) open.set(id, doc(id)); return l.map(([id, page, turn]) => ({ doc: open.get(id), page: page | 0, turn: [90, 180, 270].includes(turn) ? turn : 0 })); };
  const smaller = (small) => (im) => {
    const img = im.jpeg ? picture.createFromBuffer(im.jpeg) : (() => { const px = im.rgb || im.gray, b = Buffer.alloc(im.w * im.h * 4, 255), n = im.rgb ? 3 : 1; for (let i = 0, o = 0, q = 0; i < im.w * im.h; i++, o += 4, q += n) { b[o] = px[q + n - 1]; b[o + 1] = px[q + (n >> 1)]; b[o + 2] = px[q]; } return picture.createFromBitmap(b, { width: im.w, height: im.h }); })();
    const s = img.getSize(); if (s.width !== im.w || s.height !== im.h) return null; const k = Math.min(1, (small ? 1400 : 2200) / Math.max(im.w, im.h)), out = k < 1 ? img.resize({ width: Math.max(1, Math.round(im.w * k)), height: Math.max(1, Math.round(im.h * k)), quality: 'best' }) : img, z = out.getSize(); return { jpeg: out.toJPEG(small ? 60 : 78), w: z.width, h: z.height };
  };
  const buf = (b, max = 80 * 1024 * 1024) => { if (!(b instanceof Uint8Array) || !b.length || b.length > max) throw new Error('That picture could not be made.'); return Buffer.from(b); };
  const OPS = {
    async pick({ kind, many }) {
      const k = KINDS[kind] || KINDS.any, got = (await choose({ name: k[0], extensions: k[1], many: many !== false })) || []; const files = [];
      for (const p of got.slice(0, MANY)) { const id = add(p); let f; try { f = info(id); } catch { files.push({ id, name: path.basename(p), size: 0, ext: extOf(p), error: WINDOWS }); continue; } docs.delete(id); if (kind === 'pdf') { try { f.pages = doc(id).pages; } catch (e) { f.error = plain(e) || (e.locked || e.message.startsWith('That file is too big') ? e.message : 'This PDF is damaged or not a real PDF.'); } } files.push(f); }
      return { files, more: got.length > MANY };
    },
    async thumb({ id, page, width }) { const r = await helper.ask({ op: 'page', path: of(id), page: page | 0, width: Math.max(60, Math.min(1600, width | 0)) }); if (r.error) throw new Error(r.error); return { png: r.png }; },
    async join({ pages, tag }) { const p = parts(pages), dir = await place(pages[0][0]); return { files: [put(dir, stem(pages[0][0]), tag === 'pages' ? 'pages' : 'combined', 'pdf', pdf.build(p))] }; },
    async split({ groups }) { if (!Array.isArray(groups) || !groups.length || groups.length > 1000) throw new Error('Choose some pages first.'); const all = groups.map(parts), dir = await place(groups[0][0][0]); return { files: all.map((p, i) => put(dir, stem(groups[i][0][0]), 'part ' + String(i + 1).padStart(String(all.length).length, '0'), 'pdf', pdf.build(p))) }; },
    async squeeze({ id, small }) { const b = bytes(id), z = await pdf.squeeze(pdf.open(b), smaller(small === true)); if (z.length > b.length * .97) return { same: true }; pdf.open(z); return { files: [put(await place(id), stem(id), 'smaller', 'pdf', z)], before: b.length }; },
    async bytes({ id }) { return { bytes: new Uint8Array(bytes(id)) }; },
    async 'save-pictures'({ list }) { if (!Array.isArray(list) || !list.length || list.length > MANY) throw new Error('Nothing to save.'); const dir = await place(list[0].id); return { files: list.map((x) => put(dir, stem(x.id), 'converted', x.ext === 'png' || x.ext === 'webp' ? x.ext : 'jpg', buf(x.bytes))) }; },
    async 'pictures-pdf'({ list }) { if (!Array.isArray(list) || !list.length || list.length > MANY) throw new Error('Nothing to save.'); const dir = await place(list[0].id); return { files: [put(dir, stem(list[0].id), 'pictures', 'pdf', pdf.fromPictures(list.map((x) => ({ jpeg: buf(x.bytes), w: Math.max(1, x.w | 0), h: Math.max(1, x.h | 0) }))))] }; },
    async read({ id, page }) { const r = await helper.ask({ op: 'read', path: of(id), page: extOf(of(id)) === 'pdf' ? Math.max(0, page | 0) : -1 }); if (r.error) throw new Error(r.error); return { text: String(r.text || '') }; },
    // the words of a document; a PDF or picture has to be read page by page with "read"
    async words({ id }) {
      const e = extOf(of(id)); if (e === 'pdf') return { pages: doc(id).pages }; if (KINDS.scan[1].includes(e)) return { pages: 1 }; const b = bytes(id);
      if (e === 'docx') { const x = entry(b, 'word/document.xml'); if (!x) throw new Error('This Word file could not be read.'); const U = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }; return { text: x.toString('utf8').replace(/<w:(tab|br)\b[^>]*>/g, (_m, t) => (t === 'tab' ? '\t' : '\n')).replace(/<\/w:p>/g, '\n').replace(/<w:(instrText|delText)\b[^>]*>[^<]*/g, '').replace(/<[^>]+>/g, '').replace(/&(#x?[\da-f]+|\w+);/gi, (m, k) => (k[0] === '#' ? String.fromCodePoint(Math.min(0x10ffff, k[1] === 'x' ? parseInt(k.slice(2), 16) : +k.slice(1)) || 32) : U[k] || m)) }; }
      if (b.length > 5e6) throw new Error('That text is too long to compare (5 MB is the most).'); if (b[0] === 0xff && b[1] === 0xfe) return { text: b.toString('utf16le', 2) }; if (b.subarray(0, 4000).includes(0)) throw new Error('This file has no plain text to compare.'); return { text: b.toString('utf8').replace(/^\ufeff/, '') };
    },
    async 'save-text'({ id, text }) { return { files: [put(await place(id), stem(id), 'text', 'txt', '\ufeff' + String(text).slice(0, 5e6).replace(/\r?\n/g, '\r\n'))] }; },
    async hidden({ id }) { const r = look(bytes(id)); if (!r) throw new Error('This picture could not be read. JPEG, PNG and WebP work.'); return { says: r.says }; },
    async clean({ ids }) { if (!Array.isArray(ids) || !ids.length) throw new Error('Choose some pictures first.'); const dir = await place(ids[0]); return { files: ids.slice(0, MANY).map((id) => { const r = look(bytes(id)); if (!r) throw new Error('A picture could not be read.'); const e = extOf(of(id)); return put(dir, stem(id), 'clean', e === 'jpeg' ? 'jpg' : e, r.clean); }) }; },
    async inspect({ id }) { const b = bytes(id); let r; try { r = inspect(b); } catch (e) { throw new Error(e.code === 'ERR_BUFFER_TOO_LARGE' ? 'Careful: this unpacks to more than 500 MB, so TorinAI stopped looking.' : e.message.startsWith('That file') ? e.message : 'This archive is damaged or not a kind TorinAI knows.'); } if (!r) throw new Error('This is not a ZIP, TAR or GZ archive. RAR and 7z cannot be checked yet.'); return r; },
    async rename({ list }) {
      if (!Array.isArray(list) || !list.length || list.length > MANY) throw new Error('Choose some files first.'); const plan = list.map(({ id, name }) => ({ id, from: of(id), to: path.join(path.dirname(of(id)), String(name)), name: String(name) })).filter((x) => x.from !== x.to); if (!plan.length) return { done: 0 };
      const low = (p) => p.toLowerCase(), moving = new Set(plan.map((x) => low(x.from))), seen = new Set(); for (const x of plan) { if (!x.name || x.name.length > 200 || BADNAME.test(x.name)) throw new Error('Windows does not allow this name: ' + x.name.slice(0, 80)); if (extOf(x.from) !== extOf(x.to)) throw new Error('The ending of a file (like .jpg) is never changed.'); if (seen.has(low(x.to))) throw new Error('Two files would get the same name: ' + x.name); seen.add(low(x.to)); if (!moving.has(low(x.to)) && fs.existsSync(x.to)) throw new Error('There is already a file called ' + x.name); if (!fs.existsSync(x.from)) throw new Error('A file is gone: ' + path.basename(x.from)); }
      move(plan.map((x) => [x.id, x.from, x.to])); undo = plan.map((x) => [x.id, x.to, x.from]); return { done: plan.length, files: list.map((x) => info(x.id)) };
    },
    async unrename() { if (!undo) return { done: 0 }; const u = undo, back = new Set(u.map((x) => x[1].toLowerCase())); for (const [, from, to] of u) if (!fs.existsSync(from) || (fs.existsSync(to) && !back.has(to.toLowerCase()))) throw new Error('The files changed since then, so the old names cannot be put back.'); move(u); undo = null; return { done: u.length, files: u.map((x) => info(x[0])) }; },
    async show({ id }) { showInFolder(of(id)); return {}; },
  };
  // through a passing name, so files can swap names; if one step fails, everything goes back
  function move(plan) {
    const did = [], step = (a, b) => { if (fs.existsSync(b) && a.toLowerCase() !== b.toLowerCase()) throw new Error('taken'); fs.renameSync(a, b); did.push([a, b]); }; const mark = '.torinai-' + Date.now().toString(36) + '-';
    try { const mid = plan.map(([, a], i) => path.join(path.dirname(a), mark + i)); plan.forEach(([, a], i) => step(a, mid[i])); plan.forEach(([, , b], i) => step(mid[i], b)); }
    catch { for (const [a, b] of did.reverse()) try { fs.renameSync(b, a); } catch {} throw new Error('A file is in use or protected, so no names were changed.'); }
    for (const [id, , b] of plan) { known.set(id, b); docs.delete(id); }
  }
  return { async run(op, args) { if (!Object.prototype.hasOwnProperty.call(OPS, op)) return { error: 'unknown' }; try { return await OPS[op](args && typeof args === 'object' ? args : {}); } catch (e) { if (e.cancel) return { cancel: true }; return { error: plain(e) || String(e.message || 'That did not work.').slice(0, 300) }; } }, stop() { helper.stop(); } };
}
module.exports = { createFiles };
