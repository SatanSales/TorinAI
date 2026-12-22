// Small sample files made on the spot, so no picture or document of anyone is kept in the project.
const zlib = require('zlib');
function textPdf(pages) { // each page is a list of lines
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${pages.map((_p, i) => 4 + i * 2 + ' 0 R').join(' ')}] /Count ${pages.length} /MediaBox [0 0 612 792] >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  for (const l of pages) { const s = 'BT /F1 28 Tf 60 700 Td 40 TL ' + l.map((t) => '(' + t.replace(/[()\\]/g, '\\$&') + ') Tj T*').join(' ') + ' ET'; objs.push(`<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 3 0 R >> >> /Contents ${objs.length + 2} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`); }
  let out = '%PDF-1.4\n'; const at = objs.map((o, i) => { const p = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; }), x = out.length; out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + at.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`; return Buffer.from(out, 'latin1');
}
function zip(files) { // [name, content, flags]
  const a = [], c = []; let at = 0; for (const [name, body, flags = 0] of files) { const n = Buffer.from(name), raw = Buffer.from(body), d = zlib.deflateRawSync(raw), h = Buffer.alloc(30), e = Buffer.alloc(46); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26); e.writeUInt32LE(0x02014b50, 0); e.writeUInt16LE(flags, 8); e.writeUInt16LE(8, 10); e.writeUInt32LE(d.length, 20); e.writeUInt32LE(raw.length, 24); e.writeUInt16LE(n.length, 28); e.writeUInt32LE(at, 42); a.push(h, n, d); c.push(e, n); at += 30 + n.length + d.length; }
  const dir = Buffer.concat(c), z = Buffer.alloc(22); z.writeUInt32LE(0x06054b50, 0); z.writeUInt16LE(files.length, 8); z.writeUInt16LE(files.length, 10); z.writeUInt32LE(dir.length, 12); z.writeUInt32LE(at, 16); return Buffer.concat([...a, dir, z]);
}
// photo details (camera, date, turn, place) put into any JPEG
function withDetails(jpeg) {
  const text = [[0x10f, 'Acme'], [0x110, 'Phone 9'], [0x132, '2026:12:01 10:00:00']], n = text.length + 2, data = []; let end = 8 + 2 + n * 12 + 4; const rows = [];
  const row = (tag, type, count, v) => { const b = Buffer.alloc(12); b.writeUInt16LE(tag, 0); b.writeUInt16LE(type, 2); b.writeUInt32LE(count, 4); b.writeUInt32LE(v, 8); rows.push(b); }; row(0x112, 3, 1, 6); for (const [t, s] of text) { const b = Buffer.from(s + '\0'); row(t, 2, b.length, end); data.push(b); end += b.length; } row(0x8825, 4, 1, end); const gps = Buffer.alloc(2 + 24 + 4); gps.writeUInt16LE(2, 0); gps.writeUInt16LE(1, 2); gps.writeUInt16LE(2, 4); gps.writeUInt32LE(2, 6); gps.write('N', 10); gps.writeUInt16LE(3, 14); gps.writeUInt16LE(2, 16); gps.writeUInt32LE(2, 18); gps.write('E', 22); data.push(gps);
  const cnt = Buffer.alloc(2); cnt.writeUInt16LE(n); const body = Buffer.concat([Buffer.from('Exif\0\0II*\0\x08\0\0\0', 'latin1'), cnt, ...rows, Buffer.alloc(4), ...data]), h = Buffer.from([0xff, 0xe1, 0, 0]); h.writeUInt16BE(body.length + 2, 2); const c = Buffer.from('secret place'), k = Buffer.from([0xff, 0xfe, 0, c.length + 2]); return Buffer.concat([jpeg.subarray(0, 2), h, body, k, c, jpeg.subarray(2)]);
}
module.exports = { textPdf, zip, withDetails };
