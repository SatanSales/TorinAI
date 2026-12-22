// Finds and removes the hidden information in JPEG, PNG and WebP pictures (place, camera, dates, comments). The picture itself is not
// touched or compressed again. Only the way a photo is turned is kept, because without it many phone photos would lie on their side.
function exif(b) { // b starts at the TIFF header
  const out = {}; try {
    const le = b.toString('latin1', 0, 2) === 'II', u16 = (o) => (le ? b.readUInt16LE(o) : b.readUInt16BE(o)), u32 = (o) => (le ? b.readUInt32LE(o) : b.readUInt32BE(o));
    const dir = (at, deep) => { const n = u16(at); for (let i = 0; i < n && i < 300; i++) { const e = at + 2 + i * 12, tag = u16(e), type = u16(e + 2), count = u32(e + 4), str = () => b.toString('latin1', count > 4 ? u32(e + 8) : e + 8, (count > 4 ? u32(e + 8) : e + 8) + count).replace(/\0.*$/s, '').trim().slice(0, 80);
      if (tag === 0x112) out.turn = u16(e + 8); else if (tag === 0x8825) { out.place = u16(u32(e + 8)) > 1; } else if (tag === 0x8769 && deep < 2) dir(u32(e + 8), deep + 1); else if (type === 2) { const k = { 0x10f: 'maker', 0x110: 'camera', 0x131: 'program', 0x132: 'date', 0x9003: 'date', 0x13b: 'author', 0x8298: 'copyright', 0x10e: 'note', 0xa431: 'serial' }[tag]; if (k && str()) out[k] = str(); } } };
    dir(u32(4), 0);
  } catch {} return out;
}
const turnOnly = (t) => { const b = Buffer.from('45786966000049492a00080000000100120103000100000001000000' + '00000000', 'hex'); b.writeUInt16LE(t, 24); const h = Buffer.from([0xff, 0xe1, 0, 0]); h.writeUInt16BE(b.length + 2, 2); return Buffer.concat([h, b]); };
function jpeg(b) {
  const keep = [b.subarray(0, 2)], found = {}; let p = 2, turn = 1, spot = 1;
  for (;;) {
    while (b[p] === 0xff && b[p + 1] === 0xff) p++; if (b[p] !== 0xff || p + 1 >= b.length) return null; const m = b[p + 1]; if (m === 0xd9) { keep.push(b.subarray(p, p + 2)); if (b.length > p + 2 + 16) found.extra = true; break; } const len = b.readUInt16BE(p + 2), seg = b.subarray(p, p + 2 + len), body = seg.subarray(4); let ok = true;
    if (m === 0xe1) { ok = false; if (body.toString('latin1', 0, 4) === 'Exif') { const x = exif(body.subarray(6)); if (x.turn > 1 && x.turn <= 8) turn = x.turn; Object.assign(found, x, { exif: true }); } else found.xmp = true; } else if (m === 0xfe) { ok = false; found.comment = true; } else if (m === 0xe2) { ok = body.toString('latin1', 0, 11) === 'ICC_PROFILE'; if (!ok) found.extra = true; } else if (m === 0xe0) { ok = body.toString('latin1', 0, 4) === 'JFIF'; if (ok) spot = keep.length + 1; } else if (m >= 0xe3 && m <= 0xef && m !== 0xee) { ok = false; found.other = true; }
    if (ok) keep.push(seg); p += 2 + len;
    if (m === 0xda) { const a = p; while (p < b.length && !(b[p] === 0xff && b[p + 1] !== 0 && !(b[p + 1] >= 0xd0 && b[p + 1] <= 0xd7) && b[p + 1] !== 0xff)) p++; if (p >= b.length) return null; keep.push(b.subarray(a, p)); }
  }
  if (turn > 1) keep.splice(spot, 0, turnOnly(turn)); return { clean: Buffer.concat(keep), found };
}
function png(b) {
  const KEEP = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'cICP', 'sBIT', 'pHYs', 'bKGD', 'hIST', 'acTL', 'fcTL', 'fdAT']), keep = [b.subarray(0, 8)], found = {}; let p = 8;
  while (p + 12 <= b.length) { const len = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8), e = p + 12 + len; if (e > b.length) return null; if (KEEP.has(t)) keep.push(b.subarray(p, e)); else if (t === 'eXIf') Object.assign(found, exif(b.subarray(p + 8, e - 4)), { exif: true }); else if (/^(tEXt|zTXt|iTXt)$/.test(t)) (found.words = found.words || []).push(b.toString('latin1', p + 8, p + 8 + Math.min(40, Math.max(0, b.subarray(p + 8, e).indexOf(0))))); else if (t === 'tIME') found.date = 'saved time'; else found.other = true; p = e; if (t === 'IEND') { if (b.length > p) found.extra = true; return { clean: Buffer.concat(keep), found }; } }
  return null;
}
function webp(b) {
  const keep = [], found = {}; let p = 12; while (p + 8 <= b.length) { const t = b.toString('latin1', p, p + 4), len = b.readUInt32LE(p + 4), e = Math.min(b.length, p + 8 + len + (len & 1)); let s = b.subarray(p, e); if (t === 'EXIF') { const x = b.subarray(p + 8, e); Object.assign(found, exif(x.toString('latin1', 0, 4) === 'Exif' ? x.subarray(6) : x), { exif: true }); } else if (t === 'XMP ') found.xmp = true; else if (/^(VP8X|VP8 |VP8L|ALPH|ANIM|ANMF|ICCP)$/.test(t)) { if (t === 'VP8X') { s = Buffer.from(s); s[8] &= ~0x0c; } keep.push(s); } else found.other = true; p = e; }
  const body = Buffer.concat(keep), h = Buffer.from('RIFF\0\0\0\0WEBP', 'latin1'); h.writeUInt32LE(body.length + 4, 4); return keep.length ? { clean: Buffer.concat([h, body]), found } : null;
}
function look(b) {
  let r = null; try { if (b[0] === 0xff && b[1] === 0xd8) r = jpeg(b); else if (b.toString('latin1', 1, 4) === 'PNG') r = png(b); else if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') r = webp(b); } catch {} if (!r) return null; const f = r.found, says = [];
  if (f.place) says.push('Where it was taken'); if (f.maker || f.camera) says.push('Camera: ' + [f.maker, f.camera].filter(Boolean).join(' ')); if (f.serial) says.push('Camera serial number'); if (f.date) says.push('Date: ' + f.date); if (f.author || f.copyright) says.push('Author: ' + (f.author || f.copyright)); if (f.program) says.push('Program: ' + f.program); if (f.note || f.comment) says.push('A comment'); if (f.words) says.push('Text notes: ' + [...new Set(f.words)].slice(0, 5).join(', ')); if (f.xmp) says.push('Editing details'); if (f.extra) says.push('Extra data after the picture'); if (f.other || (f.exif && !says.length)) says.push('Other technical details');
  return { says, clean: r.clean };
}
module.exports = { look };
