// Looks inside ZIP and TAR archives without unpacking them, and says what looks odd. Plain data in, plain data out.
const zlib = require('zlib');
const RUNS = /\.(exe|msi|msix|appx|bat|cmd|com|scr|pif|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|hta|lnk|url|reg|jar|dll|cpl|scf|iso|img|vhd|vhdx|application|gadget)$/i, INNER = /\.(zip|rar|7z|tar|gz|tgz|bz2|xz|cab)$/i, FAKE = /\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|txt|mp3|mp4|csv)\s*\.[a-z0-9]{2,5}$/i;
function zipList(b) {
  let e = -1; for (let i = b.length - 22; i >= 0 && i > b.length - 65600; i--) if (b.readUInt32LE(i) === 0x06054b50) { e = i; break; } if (e < 0) return null;
  let n = b.readUInt16LE(e + 10), p = b.readUInt32LE(e + 16);
  if ((n === 65535 || p === 0xffffffff) && e >= 20 && b.readUInt32LE(e - 20) === 0x07064b50) { const z = Number(b.readBigUInt64LE(e - 12)); if (z + 56 <= b.length && b.readUInt32LE(z) === 0x06064b50) { n = Number(b.readBigUInt64LE(z + 32)); p = Number(b.readBigUInt64LE(z + 48)); } }
  const out = [];
  for (let i = 0; i < n && p + 46 <= b.length && b.readUInt32LE(p) === 0x02014b50; i++) {
    const flags = b.readUInt16LE(p + 8), nl = b.readUInt16LE(p + 28), xl = b.readUInt16LE(p + 30), cl = b.readUInt16LE(p + 32); let packed = b.readUInt32LE(p + 20), size = b.readUInt32LE(p + 24), at = b.readUInt32LE(p + 42); const name = b.toString(flags & 0x800 ? 'utf8' : 'latin1', p + 46, p + 46 + nl);
    for (let x = p + 46 + nl; x + 4 <= p + 46 + nl + xl && x + 4 <= b.length;) { const id = b.readUInt16LE(x), len = b.readUInt16LE(x + 2); if (id === 1) { let q = x + 4; const next = () => { const v = q + 8 <= b.length ? Number(b.readBigUInt64LE(q)) : 0; q += 8; return v; }; if (size === 0xffffffff) size = next(); if (packed === 0xffffffff) packed = next(); if (at === 0xffffffff) at = next(); } x += 4 + len; }
    out.push({ name, size, packed, locked: !!(flags & 1), dir: /[\\/]$/.test(name), at, how: b.readUInt16LE(p + 10) }); p += 46 + nl + xl + cl;
  }
  return out;
}
function tarList(b) {
  const out = []; let p = 0, long = '';
  while (p + 512 <= b.length && b[p]) {
    const str = (o, n) => { const s = b.subarray(p + o, p + o + n), z = s.indexOf(0); return s.toString('utf8', 0, z < 0 ? n : z); }; if (str(257, 5) !== 'ustar' && !out.length) return null; const size = parseInt(str(124, 12).trim() || '0', 8) || 0, type = str(156, 1); let name = (str(257, 5) === 'ustar' && str(345, 155) ? str(345, 155) + '/' : '') + str(0, 100);
    if (type === 'L') long = b.toString('utf8', p + 512, p + 512 + size).replace(/\0+$/, ''); else if (type === 'x') { const m = /\d+ path=([^\n]*)\n/.exec(b.toString('utf8', p + 512, p + 512 + size)); if (m) long = m[1]; } else if (type !== 'g') { if (long) { name = long; long = ''; } out.push({ name, size, packed: size, locked: false, dir: type === '5', link: type === '1' || type === '2' ? str(157, 100) : '' }); }
    p += 512 + Math.ceil(size / 512) * 512;
  }
  return out.length ? out : null;
}
function inspect(b) {
  let list = zipList(b), kind = 'ZIP';
  if (!list && b[0] === 0x1f && b[1] === 0x8b) { const inside = zlib.gunzipSync(b, { maxOutputLength: 512 * 1024 * 1024 }); list = tarList(inside); kind = 'TAR.GZ'; if (!list) { kind = 'GZ'; list = [{ name: '(one file)', size: inside.length, packed: b.length, locked: false, dir: false }]; } }
  if (!list) { list = tarList(b); kind = 'TAR'; } if (!list) return null;
  const files = list.filter((f) => !f.dir), size = files.reduce((a, f) => a + f.size, 0), warn = [], names = (l) => l.slice(0, 3).map((f) => f.name).join(', ') + (l.length > 3 ? ' and ' + (l.length - 3) + ' more' : ''), flag = (t, l) => { if (l.length) { warn.push(t + ': ' + names(l)); for (const f of l) f.odd = true; } };
  flag('Would unpack outside the folder you choose', list.filter((f) => /^([\\/]|[a-z]:)|(^|[\\/])\.\.([\\/]|$)/i.test(f.name) || /^([\\/]|[a-z]:)|(^|[\\/])\.\.([\\/]|$)/i.test(f.link || '')));
  flag('Pretends to be another kind of file', files.filter((f) => (FAKE.test(f.name) && RUNS.test(f.name)) || /[\u202a-\u202e\u2066-\u2069]/.test(f.name))); flag('Programs or scripts that run when opened', files.filter((f) => RUNS.test(f.name))); flag('Locked with a password, so nobody can check them first', files.filter((f) => f.locked)); flag('More archives inside', files.filter((f) => INNER.test(f.name)));
  if (size > 1e8 && size > b.length * 100) warn.unshift('Unpacks to ' + Math.round(size / b.length) + ' times its size, which can fill a disk');
  return { kind, count: files.length, size, packed: b.length, warn, list: list.slice(0, 3000).map((f) => ({ name: f.name.slice(0, 400), size: f.size, dir: f.dir, odd: !!f.odd })) };
}
// one file from a ZIP, used to read the words of a Word document
function entry(b, name) {
  const f = (zipList(b) || []).find((x) => x.name === name); if (!f || f.locked || b.readUInt32LE(f.at) !== 0x04034b50) return null; const a = f.at + 30 + b.readUInt16LE(f.at + 26) + b.readUInt16LE(f.at + 28), d = b.subarray(a, a + f.packed);
  return f.how === 0 ? d : f.how === 8 ? zlib.inflateRawSync(d, { maxOutputLength: 80 * 1024 * 1024 }) : null;
}
module.exports = { inspect, entry };
