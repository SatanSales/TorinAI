// Reads and writes PDF files: join, split, reorder, turn pages, make smaller. Only plain data goes in and out (no files, no programs).
// Pages are carried over exactly as they are; a PDF that is locked with a password is refused.
const zlib = require('zlib');
const MAX_OUT = 400 * 1024 * 1024;
class Name { constructor(n) { this.n = n; } }
class Ref { constructor(n, g) { this.n = n; this.g = g; } }
class Raw { constructor(s) { this.s = s; } } // numbers, words and strings, kept exactly as written
class Stream { constructor(dict, data) { this.dict = dict; this.data = data; } }
const NULL = new Raw('null'), N = (n) => new Name(n), R = (s) => new Raw(String(s));
const isName = (v, n) => v instanceof Name && v.n === n;
const num = (v) => (v instanceof Raw && /^[+-]?[\d.]+$/.test(v.s) ? parseFloat(v.s) : NaN);
const dictOf = (v) => (v instanceof Map ? v : v instanceof Stream ? v.dict : null);
const WS = new Set([0, 9, 10, 12, 13, 32]), DELIM = new Set([...'()<>[]{}/%'].map((c) => c.charCodeAt(0)));
class Bad extends Error {}

class Lexer {
  constructor(b, p = 0) { this.b = b; this.p = p; }
  skip() { const b = this.b; for (;;) { while (this.p < b.length && WS.has(b[this.p])) this.p++; if (b[this.p] !== 37) return; while (this.p < b.length && b[this.p] !== 10 && b[this.p] !== 13) this.p++; } }
  word() { this.skip(); const b = this.b, a = this.p; while (this.p < b.length && !WS.has(b[this.p]) && !DELIM.has(b[this.p])) this.p++; return b.toString('latin1', a, this.p); }
  value(deep = 0) {
    if (deep > 150) throw new Bad('too deep'); this.skip(); const b = this.b, c = b[this.p], a = this.p; if (c === undefined) throw new Bad('end');
    if (c === 47) { this.p++; const s = this.p; while (this.p < b.length && !WS.has(b[this.p]) && !DELIM.has(b[this.p])) this.p++; return N(b.toString('latin1', s, this.p)); }
    if (c === 60 && b[this.p + 1] === 60) {
      this.p += 2; const m = new Map();
      for (;;) { this.skip(); if (b[this.p] === 62) { this.p += 2; return m; } const k = this.value(deep + 1); if (!(k instanceof Name)) throw new Bad('key'); this.skip(); if (b[this.p] === 62) { m.set(k.n, NULL); continue; } m.set(k.n, this.value(deep + 1)); }
    }
    if (c === 60) { const e = b.indexOf(62, this.p); if (e < 0) throw new Bad('hex'); this.p = e + 1; return R(b.toString('latin1', a, this.p)); }
    if (c === 40) { let d = 0; for (;; this.p++) { const x = b[this.p]; if (x === undefined) throw new Bad('string'); if (x === 92) this.p++; else if (x === 40) d++; else if (x === 41 && --d === 0) { this.p++; return R(b.toString('latin1', a, this.p)); } } }
    if (c === 91) { this.p++; const l = []; for (;;) { this.skip(); if (b[this.p] === 93) { this.p++; return l; } l.push(this.value(deep + 1)); } }
    const w = this.word(); if (!w) throw new Bad('stray');
    if (/^\d+$/.test(w)) { const back = this.p, g = this.word(); if (/^\d+$/.test(g) && this.word() === 'R') return new Ref(+w, +g); this.p = back; }
    return new Raw(w);
  }
}
function inflate(d) { return zlib.inflateSync(d, { finishFlush: zlib.constants.Z_SYNC_FLUSH, maxOutputLength: MAX_OUT }); }
function unpredict(d, p) {
  const kind = num(p && p.get('Predictor')) || 1; if (kind === 1) return d; if (kind < 10) return null;
  const colors = num(p.get('Colors')) || 1, bits = num(p.get('BitsPerComponent')) || 8, cols = num(p.get('Columns')) || 1, bpp = Math.max(1, (colors * bits) >> 3), row = Math.ceil((colors * bits * cols) / 8), rows = Math.ceil(d.length / (row + 1)), out = Buffer.alloc(rows * row);
  for (let r = 0; r < rows; r++) {
    const f = d[r * (row + 1)], s = r * (row + 1) + 1, o = r * row;
    for (let i = 0; i < row; i++) {
      const x = d[s + i] || 0, a = i >= bpp ? out[o + i - bpp] : 0, b = r ? out[o + i - row] : 0, c = r && i >= bpp ? out[o + i - row - bpp] : 0; let v = x;
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[o + i] = v;
    }
  }
  return out;
}

class Doc {
  constructor(buf) {
    const at = buf.subarray(0, 4096).indexOf('%PDF-'); if (at < 0) throw new Bad('This is not a PDF.');
    this.b = at ? buf.subarray(at) : buf; this.fresh();
    try { this.readXref(); this.list = this.findPages(); } catch (e) { if (e.locked) throw e; this.list = []; }
    if (!this.list.length) { this.rebuild(); this.list = this.findPages(); }
    if (!this.list.length) throw new Bad('No pages could be read in this PDF.');
  }
  fresh() { this.at = new Map(); this.cache = new Map(); this.packs = new Map(); this.trailer = new Map(); }
  lock() { if (this.trailer.has('Encrypt')) { const e = new Bad('This PDF is locked with a password or restrictions.'); e.locked = true; throw e; } }
  readXref() {
    const tail = this.b.toString('latin1', Math.max(0, this.b.length - 2048)), m = [...tail.matchAll(/startxref\s+(\d+)/g)].pop(); if (!m) throw new Bad('xref');
    const todo = [+m[1]], seen = new Set();
    while (todo.length) {
      const off = todo.shift(); if (seen.has(off) || !(off >= 0) || off >= this.b.length) continue; seen.add(off); const x = new Lexer(this.b, off); let t; x.skip();
      if (this.b.toString('latin1', x.p, x.p + 4) === 'xref') {
        x.p += 4;
        for (;;) { const a = x.word(); if (a === 'trailer') break; const n = +x.word(); if (!/^\d+$/.test(a) || !(n >= 0)) throw new Bad('xref'); for (let i = 0; i < n; i++) { const o = x.word(), g = x.word(), k = x.word(); if (k !== 'n' && k !== 'f') throw new Bad('xref'); if (!this.at.has(+a + i)) this.at.set(+a + i, k === 'n' ? { off: +o } : null); } }
        t = x.value(); if (!(t instanceof Map)) throw new Bad('trailer');
      } else {
        const s = this.objectAt(off); if (!(s instanceof Stream)) throw new Bad('xref'); t = s.dict; const d = this.decode(s), w = (t.get('W') || []).map(num); if (!d || w.length !== 3) throw new Bad('xref'); const idx = (t.get('Index') || [R(0), t.get('Size')]).map(num); let p = 0;
        const take = (n, def) => { if (!n) return def; let v = 0; for (let i = 0; i < n; i++) v = v * 256 + d[p++]; return v; };
        for (let k = 0; k + 1 < idx.length; k += 2) for (let i = 0; i < idx[k + 1] && p < d.length; i++) { const ty = take(w[0], 1), a = take(w[1], 0), c = take(w[2], 0), n = idx[k] + i; if (!this.at.has(n)) this.at.set(n, ty === 1 ? { off: a } : ty === 2 ? { pack: a, i: c } : null); }
      }
      for (const [k, v] of t) if (!this.trailer.has(k)) this.trailer.set(k, v);
      for (const k of ['XRefStm', 'Prev']) if (num(t.get(k)) >= 0) todo.push(num(t.get(k)));
    }
    this.lock();
  }
  // no usable index: look for the objects themselves
  rebuild() {
    this.fresh(); const s = this.b.toString('latin1'); for (const m of s.matchAll(/(\d+)[ \t\r\n]+\d+[ \t\r\n]+obj(?![a-z])/g)) this.at.set(+m[1], { off: m.index });
    for (const m of s.matchAll(/trailer/g)) { try { const t = new Lexer(this.b, m.index + 7).value(); if (t instanceof Map) for (const [k, v] of t) this.trailer.set(k, v); } catch {} }
    for (const n of [...this.at.keys()]) {
      let o; try { o = this.get(n); } catch { continue; } const d = dictOf(o); if (!d) continue;
      if (isName(d.get('Type'), 'XRef')) for (const k of ['Root', 'Encrypt']) if (d.has(k)) this.trailer.set(k, d.get(k));
      if (isName(d.get('Type'), 'ObjStm') && !this.trailer.has('Encrypt')) { try { for (const k of this.pack(n).keys()) if (!this.at.has(k)) this.at.set(k, { pack: n }); } catch {} }
    }
    this.lock(); if (!dictOf(this.val(this.trailer.get('Root')))) for (const n of this.at.keys()) { let d; try { d = dictOf(this.get(n)); } catch { continue; } if (d && isName(d.get('Type'), 'Catalog')) this.trailer.set('Root', new Ref(n, 0)); }
  }
  objectAt(off, want) {
    const x = new Lexer(this.b, off), n = x.word(); x.word(); if (!/^\d+$/.test(n) || x.word() !== 'obj' || (want !== undefined && +n !== want)) throw new Bad('object');
    const v = x.value(); if (!(v instanceof Map)) return v; x.skip(); if (this.b.toString('latin1', x.p, x.p + 6) !== 'stream') return v;
    let a = x.p + 6; if (this.b[a] === 13) a++; if (this.b[a] === 10) a++; let len = NaN; try { len = num(this.val(v.get('Length'))); } catch {} let e = a + len;
    if (!(len >= 0) || e > this.b.length || !/^\s*endstream/.test(this.b.toString('latin1', e, e + 14))) { e = this.b.indexOf('endstream', a); if (e < 0) throw new Bad('stream'); if (this.b[e - 1] === 10) e--; if (this.b[e - 1] === 13) e--; e = Math.max(a, e); }
    return new Stream(v, this.b.subarray(a, e));
  }
  pack(n) {
    if (this.packs.has(n)) return this.packs.get(n); const s = this.get(n), d = s instanceof Stream && this.decode(s); if (!d) throw new Bad('pack'); const first = num(this.val(s.dict.get('First'))), count = num(this.val(s.dict.get('N'))), h = new Lexer(d), at = [], out = new Map();
    for (let i = 0; i < count; i++) at.push([+h.word(), +h.word()]); for (const [k, o] of at) out.set(k, new Lexer(d, first + o).value()); this.packs.set(n, out); return out;
  }
  get(n) { if (this.cache.has(n)) return this.cache.get(n); const e = this.at.get(n); if (!e) return NULL; const v = e.pack !== undefined ? this.pack(e.pack).get(n) || NULL : this.objectAt(e.off, n); this.cache.set(n, v); return v; }
  val(v) { for (let i = 0; v instanceof Ref; i++) { if (i > 20) return NULL; v = this.get(v.n); } return v === undefined ? NULL : v; }
  filters(d) { const f = this.val(d.get('Filter')), p = this.val(d.get('DecodeParms')), l = f instanceof Name ? [f] : Array.isArray(f) ? f.map((x) => this.val(x)) : []; return l.map((x, i) => [x.n, dictOf(this.val(Array.isArray(p) ? p[i] : i ? NULL : p))]); }
  decode(s) { let d = s.data; for (const [f, p] of this.filters(s.dict)) { if (f !== 'FlateDecode' && f !== 'Fl') return null; d = unpredict(inflate(d), p); if (!d) return null; } return d; }
  findPages() {
    const root = dictOf(this.val(this.trailer.get('Root'))); if (!root) throw new Bad('root'); const out = [], seen = new Set(), KEEP = ['Resources', 'MediaBox', 'CropBox', 'Rotate'];
    const walk = (ref, got, deep) => { const d = dictOf(this.val(ref)); if (!d || deep > 100 || (ref instanceof Ref && seen.has(ref.n)) || out.length > 20000) return; if (ref instanceof Ref) seen.add(ref.n); const have = { ...got }; for (const k of KEEP) if (d.has(k)) have[k] = d.get(k); const kids = this.val(d.get('Kids')); if (Array.isArray(kids) && !isName(d.get('Type'), 'Page')) for (const k of kids) walk(k, have, deep + 1); else out.push({ ref, dict: d, have }); };
    walk(root.get('Pages'), {}, 0); return out;
  }
  get pages() { return this.list.length; }
}

class Writer {
  constructor(change) { this.out = [null]; this.maps = new Map(); this.change = change; this.todo = []; }
  add(v) { this.out.push(v); return new Ref(this.out.length - 1, 0); }
  copy(doc, v, whole) {
    if (v instanceof Ref) {
      let m = this.maps.get(doc); if (!m) this.maps.set(doc, (m = new Map())); if (m.has(v.n)) return m.get(v.n);
      let t; try { t = doc.get(v.n); } catch { t = NULL; } const d = t instanceof Map ? t : null;
      if (!whole && d && ['Page', 'Pages', 'Catalog'].some((x) => isName(d.get('Type'), x))) { m.set(v.n, NULL); return NULL; } // a page that was left out
      const r = this.add(null); m.set(v.n, r); this.todo.push([doc, r.n, t, whole]); return r;
    }
    if (Array.isArray(v)) return v.map((x) => this.copy(doc, x, whole));
    if (v instanceof Map) return new Map([...v].map(([k, x]) => [k, this.copy(doc, x, whole)]));
    return v;
  }
  finish() { while (this.todo.length) this.step(); }
  // the same work with short pauses, so the windows of TorinAI keep moving while big pictures are made smaller
  async finishGently() { let t = Date.now(); while (this.todo.length) { this.step(); if (Date.now() - t > 20) { await new Promise((r) => setImmediate(r)); t = Date.now(); } } }
  step() {
      const [doc, n, t, whole] = this.todo.pop();
      if (t instanceof Stream) { const s = (this.change && this.change(doc, t)) || t, d = new Map([...s.dict].filter(([k]) => k !== 'Length')); this.out[n] = new Stream(this.copy(doc, d, whole), s.data); } else this.out[n] = this.copy(doc, t, whole);
  }
  write(root, small) {
    this.finish(); const info = this.add(new Map([['Producer', R('(TorinAI)')]])), parts = [Buffer.from('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n', 'latin1')], at = []; let pos = parts[0].length; const put = (b) => { parts.push(b); pos += b.length; };
    const emit = (n, v) => { at[n] = [1, pos, 0]; if (v instanceof Stream) { const d = new Map(v.dict); d.set('Length', R(v.data.length)); put(Buffer.from(`${n} 0 obj\n${text(d)}\nstream\n`, 'latin1')); put(v.data); put(Buffer.from('\nendstream\nendobj\n')); } else put(Buffer.from(`${n} 0 obj\n${text(v)}\nendobj\n`, 'latin1')); };
    const count = this.out.length;
    if (!small) {
      for (let n = 1; n < count; n++) emit(n, this.out[n] || NULL); const start = pos;
      put(Buffer.from(`xref\n0 ${count}\n0000000000 65535 f \n${at.slice(1).map((e) => String(e[1]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n${text(new Map([['Size', R(count)], ['Root', root], ['Info', info]]))}\nstartxref\n${start}\n%%EOF\n`, 'latin1'));
    } else {
      const loose = []; for (let n = 1; n < count; n++) if (this.out[n] instanceof Stream) emit(n, this.out[n]); else loose.push(n);
      let next = count; for (let i = 0; i < loose.length; i += 200) { const l = loose.slice(i, i + 200), bodies = l.map((n) => text(this.out[n] || NULL)), id = next++; let o = 0; const head = l.map((n, k) => { const h = `${n} ${o}`; o += bodies[k].length + 1; at[n] = [2, id, k]; return h; }).join(' ') + '\n'; emit(id, new Stream(new Map([['Type', N('ObjStm')], ['N', R(l.length)], ['First', R(head.length)], ['Filter', N('FlateDecode')]]), zlib.deflateSync(Buffer.from(head + bodies.join('\n'), 'latin1'), { level: 9 }))); }
      const start = pos, id = next++; at[id] = [1, start, 0]; const t = Buffer.alloc(next * 7); for (let n = 1; n < next; n++) { const e = at[n]; t[n * 7] = e[0]; t.writeUInt32BE(e[1], n * 7 + 1); t.writeUInt16BE(e[2], n * 7 + 5); } t.writeUInt16BE(65535, 5);
      emit(id, new Stream(new Map([['Type', N('XRef')], ['Size', R(next)], ['W', [R(1), R(4), R(2)]], ['Root', root], ['Info', info], ['Filter', N('FlateDecode')]]), zlib.deflateSync(t, { level: 9 }))); put(Buffer.from(`startxref\n${start}\n%%EOF\n`));
    }
    return Buffer.concat(parts);
  }
}
function text(v) {
  if (v instanceof Raw) return v.s; if (v instanceof Name) return '/' + v.n; if (v instanceof Ref) return `${v.n} ${v.g} R`; if (Array.isArray(v)) return '[' + v.map(text).join(' ') + ']';
  if (v instanceof Map) return '<<' + [...v].map(([k, x]) => `/${k} ${text(x)}`).join(' ') + '>>'; return 'null';
}

// parts: [{ doc, page (from 0), turn (0, 90, 180, 270) }] -> one new PDF
function build(parts) {
  const w = new Writer(), tree = w.add(null), pages = [];
  for (const p of parts) { const src = p.doc.list[p.page]; if (!src) throw new Bad('That page does not exist.'); const r = w.add(null); pages.push([p, src, r]); let m = w.maps.get(p.doc); if (!m) w.maps.set(p.doc, (m = new Map())); if (src.ref instanceof Ref && !m.has(src.ref.n)) m.set(src.ref.n, r); }
  for (const [p, src, r] of pages) {
    const d = new Map(); for (const [k, v] of new Map([...Object.entries(src.have), ...src.dict])) if (!['Parent', 'StructParents', 'B', 'Type'].includes(k)) d.set(k, w.copy(p.doc, v));
    const turn = (((num(p.doc.val(src.dict.get('Rotate') || src.have.Rotate)) || 0) + (p.turn || 0)) % 360 + 360) % 360; if (turn) d.set('Rotate', R(turn)); else d.delete('Rotate'); if (!d.has('MediaBox')) d.set('MediaBox', [R(0), R(0), R(612), R(792)]);
    w.out[r.n] = new Map([['Type', N('Page')], ['Parent', tree], ...d]);
  }
  w.out[tree.n] = new Map([['Type', N('Pages')], ['Count', R(pages.length)], ['Kids', pages.map((x) => x[2])]]); const root = new Map([['Type', N('Catalog')], ['Pages', tree]]);
  const form = new Map(), fields = []; for (const doc of new Set(parts.map((p) => p.doc))) { const c = dictOf(doc.val(doc.trailer.get('Root'))), f = c && dictOf(doc.val(c.get('AcroForm'))); if (c && c.has('OCProperties') && !root.has('OCProperties')) root.set('OCProperties', w.copy(doc, c.get('OCProperties'))); if (!f) continue; const l = doc.val(f.get('Fields')); if (Array.isArray(l)) fields.push(...w.copy(doc, l)); for (const k of ['DR', 'DA', 'NeedAppearances']) if (f.has(k) && !form.has(k)) form.set(k, w.copy(doc, f.get(k))); }
  if (fields.length) { form.set('Fields', fields); root.set('AcroForm', form); }
  return w.write(w.add(root));
}

// the same document, packed tighter. shrink({ jpeg | rgb | gray, w, h }) -> { jpeg, w, h } or null decides about each picture
async function squeeze(doc, shrink) {
  const w = new Writer((d, s) => {
    const x = s.dict, f = d.filters(x).map((y) => y[0]);
    if (isName(x.get('Subtype'), 'Image') && shrink && s.data.length > 20000 && !x.has('Decode') && !x.has('Mask') && num(d.val(x.get('BitsPerComponent'))) === 8) {
      const W = num(d.val(x.get('Width'))), H = num(d.val(x.get('Height'))); let cs = d.val(x.get('ColorSpace')), n = 0; if (Array.isArray(cs) && isName(d.val(cs[0]), 'ICCBased')) { const i = dictOf(d.val(cs[1])); n = i ? num(d.val(i.get('N'))) : 0; } else if (cs instanceof Name) n = { DeviceRGB: 3, DeviceGray: 1 }[cs.n] || 0;
      if ((n === 3 || n === 1) && W > 0 && H > 0 && W * H < 1e8) {
        let r = null; try { if (f.length === 1 && f[0] === 'DCTDecode') r = shrink({ jpeg: s.data, w: W, h: H }); else if (f.length === 1 && f[0] === 'FlateDecode') { const px = d.decode(s); if (px && px.length >= W * H * n) r = shrink({ [n === 3 ? 'rgb' : 'gray']: px, w: W, h: H }); } } catch {}
        if (r && r.jpeg.length < s.data.length * .85) { const m = new Map(x); m.set('Width', R(r.w)); m.set('Height', R(r.h)); m.set('ColorSpace', N('DeviceRGB')); m.set('Filter', N('DCTDecode')); m.delete('DecodeParms'); return new Stream(m, r.jpeg); }
      }
    }
    if (!f.length && s.data.length > 60) { const z = zlib.deflateSync(s.data, { level: 9 }); if (z.length < s.data.length) { const m = new Map(x); m.set('Filter', N('FlateDecode')); m.delete('DecodeParms'); return new Stream(m, z); } }
    return s;
  });
  const root = w.copy(doc, doc.trailer.get('Root'), true); await w.finishGently(); return w.write(root, true);
}
// pictures (JPEG) -> one page each
function fromPictures(list) {
  const w = new Writer(), tree = w.add(null), kids = list.map(({ jpeg, w: W, h: H }) => { const k = Math.min(1, 842 / Math.max(W, H)), pw = +(W * k).toFixed(2), ph = +(H * k).toFixed(2); const im = w.add(new Stream(new Map([['Type', N('XObject')], ['Subtype', N('Image')], ['Width', R(W)], ['Height', R(H)], ['ColorSpace', N('DeviceRGB')], ['BitsPerComponent', R(8)], ['Filter', N('DCTDecode')]]), jpeg)), c = w.add(new Stream(new Map(), Buffer.from(`q ${pw} 0 0 ${ph} 0 0 cm /P Do Q`))); return w.add(new Map([['Type', N('Page')], ['Parent', tree], ['MediaBox', [R(0), R(0), R(pw), R(ph)]], ['Resources', new Map([['XObject', new Map([['P', im]])]])], ['Contents', c]])); });
  w.out[tree.n] = new Map([['Type', N('Pages')], ['Count', R(kids.length)], ['Kids', kids]]); return w.write(w.add(new Map([['Type', N('Catalog')], ['Pages', tree]])));
}
const open = (buf) => new Doc(buf);
module.exports = { open, build, squeeze, fromPictures };
