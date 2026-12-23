// The page fetcher against a real https server on this PC that plays hostile websites. No outside connection is made.
const test = require('node:test'); const assert = require('node:assert'); const https = require('https'), crypto = require('crypto'), zlib = require('zlib');
const { createNet, tidy, isPublic } = require('../src/net');
// a throwaway certificate, made fresh for each run so that no private key lies in the project
function cert(names) {
  const len = (n) => (n < 128 ? Buffer.from([n]) : n < 256 ? Buffer.from([0x81, n]) : Buffer.from([0x82, n >> 8, n & 255])), T = (t, ...x) => { const b = Buffer.concat(x); return Buffer.concat([Buffer.from([t]), len(b.length), b]); }, oid = (h) => T(6, Buffer.from(h, 'hex')), nul = Buffer.from([5, 0]);
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), alg = T(0x30, oid('2a864886f70d01010b'), nul), name = T(0x30, T(0x31, T(0x30, oid('550403'), T(12, Buffer.from('test'))))), time = (d) => T(0x17, Buffer.from(d.toISOString().replace(/[-:T]|\.\d+/g, '').slice(2)));
  const san = T(0x30, oid('551d11'), T(4, T(0x30, ...names.map((n) => T(0x82, Buffer.from(n)))))), ca = T(0x30, oid('551d13'), T(1, Buffer.from([255])), T(4, T(0x30, T(1, Buffer.from([255])))));
  const tbs = T(0x30, T(0xa0, T(2, Buffer.from([2]))), T(2, Buffer.from([1])), alg, name, T(0x30, time(new Date(Date.now() - 864e5)), time(new Date(Date.now() + 864e5))), name, publicKey.export({ type: 'spki', format: 'der' }), T(0xa3, T(0x30, san, ca)));
  const der = T(0x30, tbs, alg, T(3, Buffer.from([0]), crypto.sign('sha256', tbs, privateKey))); return { key: privateKey.export({ type: 'pkcs8', format: 'pem' }), cert: '-----BEGIN CERTIFICATE-----\n' + der.toString('base64').replace(/.{64}/g, '$&\n') + '\n-----END CERTIFICATE-----\n' };
}
const C = cert(['good.example', 'other.example', 'inner.example', 'mixed.example', 'swap.example', 'en.wikipedia.org', 'notwikipedia.org']);
async function site(answer) {
  const seen = []; const s = https.createServer(C, (q, r) => { seen.push({ host: q.headers.host, url: q.url, headers: q.headers }); answer(q, r); }); await new Promise((r) => s.listen(0, '127.0.0.1', r)); s.unref(); const port = s.address().port; let asked = 0;
  // names lead to "public" 8.8.x.x addresses in the check, and the connection is then made to this PC
  const book = { 'good.example': ['8.8.8.8'], 'other.example': ['8.8.4.4'], 'inner.example': ['192.168.1.1'], 'mixed.example': ['8.8.8.8', '10.0.0.5'], 'wrong.example': ['8.8.8.8'], 'en.wikipedia.org': ['8.8.8.8'], 'notwikipedia.org': ['8.8.8.8'] };
  const looks = []; const lookup = (h, o, cb) => { looks.push(h); if (h === 'swap.example') return cb(null, [{ address: asked++ ? '10.0.0.9' : '8.8.8.8', family: 4 }]); const l = book[h]; if (!l) return cb(new Error('ENOTFOUND')); cb(null, l.map((address) => ({ address, family: 4 }))); };
  // stands in for the internet: an address that passed the check is reached on this PC. The rule itself is the real one
  const net = createNet({ port, ca: C.cert, seconds: 2, lookup: (h, o, cb) => lookup(h, o, (e, l) => cb(e, l && l.map((a) => (isPublic(a.address) ? { address: '127.0.0.1', family: 4, was: a.address } : a)))), allow: (ip) => isPublic(ip) || (ip === '127.0.0.1' && !net.strict) });
  return { net, seen, looks, book, port, close: () => { s.close(); s.closeAllConnections(); } };
}
test('addresses that belong to this PC, a home network or a reserved range are never public', () => {
  for (const ip of ['0.0.0.0', '10.1.2.3', '100.64.0.1', '127.0.0.1', '127.9.9.9', '169.254.169.254', '172.16.0.1', '172.31.255.255', '192.168.0.1', '198.18.0.1', '224.0.0.1', '255.255.255.255', '::', '::1', '::ffff:10.0.0.1', '::ffff:7f00:1', 'fe80::1', 'fe80::1%eth0', 'fc00::1', 'fd12::1', 'ff02::1', '64:ff9b::a00:1', '2001::1', '2001:db8::1', '2002:c0a8:1::', '', 'x', undefined]) assert.strictEqual(isPublic(ip), false, String(ip));
  for (const ip of ['8.8.8.8', '172.32.0.1', '100.128.0.1', '2606:4700:4700::1111', '2a00:1450::1']) assert.strictEqual(isPublic(ip), true, ip);
});
test('only plain https addresses of public websites are accepted, however they are written', () => {
  for (const a of ['', 'hello', 'file:///C:/x', 'javascript:alert(1)', 'data:text/html,x', 'ftp://a.example', 'https://127.0.0.1/', 'https://2130706433/', 'https://0x7f.1/', 'https://0177.0.0.1/', 'https://[::1]/', 'https://[::ffff:127.0.0.1]/', 'https://192.168.0.1/admin', 'https://8.8.8.8/', 'https://localhost/', 'https://localhost./', 'https://router/', 'https://nas.local/', 'https://fritz.home.arpa/', 'https://x.internal/', 'https://a:b@good.example/', 'https://good.example:8080/', 'https://good.example/' + 'a'.repeat(2100), 'https://①②⑦.0.0.1/']) assert.throws(() => tidy(a), undefined, a);
  assert.strictEqual(tidy(' http://Good.example/a?b=c#d ').href, 'https://good.example/a?b=c'); assert.strictEqual(tidy('https://good.example.:443/').hostname, 'good.example.');
});
test('a page is fetched without cookies or anything about the person; gzip and brotli are opened', async () => {
  const s = await site((q, r) => { const how = q.url === '/br' ? 'br' : 'gzip'; r.writeHead(200, { 'content-type': 'text/html', 'content-encoding': how, 'set-cookie': 'id=1' }); r.end(how === 'br' ? zlib.brotliCompressSync('hello br') : zlib.gzipSync('hello gz')); });
  assert.strictEqual((await s.net.page('https://good.example/')).body.toString(), 'hello gz'); assert.strictEqual((await s.net.page('https://good.example/br')).body.toString(), 'hello br');
  assert.deepStrictEqual(Object.keys(s.seen[1].headers).sort(), ['accept', 'accept-encoding', 'accept-language', 'connection', 'host', 'user-agent']); assert.ok(!/torin|windows|electron|chris/i.test(JSON.stringify(s.seen[1].headers))); s.close();
});
test('only Wikipedia, whose rules require it, is told the name of the program; a redirect does not carry it further', async () => {
  const s = await site((q, r) => { if (q.url === '/away') { r.writeHead(302, { location: 'https://good.example/' }); return r.end(); } r.end('{}'); }); await s.net.ask('https://en.wikipedia.org/w/api.php'); await s.net.page('https://en.wikipedia.org/away'); await s.net.page('https://notwikipedia.org/');
  const said = s.seen.map((x) => [x.host, x.headers['user-agent']]), W = 'TorinAI/' + require('../package.json').version + ' (https://github.com/SatanSales/TorinAI)'; assert.deepStrictEqual(said.slice(0, 2), [['en.wikipedia.org', W], ['en.wikipedia.org', W]]); assert.deepStrictEqual(said.slice(2).map((x) => x[0]), ['good.example', 'notwikipedia.org']); assert.ok(said.slice(2).every((x) => !/torin|github/i.test(x[1]))); s.close();
});
test('names that lead home are refused before anything is sent, also when only one of the addresses does, or when a name changes its mind', async () => {
  const s = await site((q, r) => r.end('secret router page')); for (const h of ['inner.example', 'mixed.example']) await assert.rejects(s.net.page('https://' + h + '/'), /home network/); assert.strictEqual(s.seen.length, 0);
  await s.net.page('https://swap.example/'); await assert.rejects(s.net.page('https://swap.example/'), /home network/, 'the second look-up is checked again'); await assert.rejects(s.net.page('https://nowhere.example/'), /not found/);
  s.net.strict = true; await assert.rejects(s.net.page('https://good.example/'), /home network/, 'the address of the finished connection is checked too'); s.close();
});
test('redirects are checked like the first address: home, other kinds of address and circles are refused', async () => {
  const to = { '/a': 'https://other.example/b', '/home': 'https://inner.example/', '/ip': 'https://192.168.1.1/', '/file': 'file:///C:/Windows/win.ini', '/port': 'https://good.example:22/', '/round': '/round', '/down': 'http://other.example/b' };
  const s = await site((q, r) => { if (to[q.url]) { r.writeHead(302, { location: to[q.url] }); return r.end(); } r.end('end of the way'); });
  const r = await s.net.page('https://good.example/a'); assert.deepStrictEqual([r.url, r.body.toString()], ['https://other.example/b', 'end of the way']); assert.strictEqual((await s.net.page('https://good.example/down')).url, 'https://other.example/b', 'plain http is never used');
  for (const p of ['home', 'ip', 'port']) await assert.rejects(s.net.page('https://good.example/' + p), /not opened/, p); await assert.rejects(s.net.page('https://good.example/file'), /https/); await assert.rejects(s.net.page('https://good.example/round'), /circles/);
  assert.ok(s.seen.every((x) => ['good.example', 'other.example'].includes(x.host))); s.close();
});
test('too big, packed to explode, too slow, broken off and wrong certificate all end with a plain sentence', async () => {
  const s = await site((q, r) => { if (q.url === '/big') { const b = Buffer.alloc(1e6, 97); r.write(b); r.write(b); r.write(b); r.end(b); } else if (q.url === '/bomb') { r.writeHead(200, { 'content-encoding': 'gzip' }); r.end(zlib.gzipSync(Buffer.alloc(3e7))); } else if (q.url === '/slow') r.write('x'); else if (q.url === '/cut') { r.writeHead(200, { 'content-length': 100 }); r.write('x'); setTimeout(() => r.destroy(), 30); } else r.end('x'); });
  const say = async (p, h = 'good.example') => s.net.page('https://' + h + p).then(() => 'opened', (e) => e.message);
  assert.deepStrictEqual(await Promise.all([say('/big'), say('/bomb'), say('/slow'), say('/', 'wrong.example')]), ['This page is too big to read.', 'This page could not be unpacked.', 'This website took too long to answer.', 'This website could not prove who it is, so it was not opened.']); assert.match(await say('/cut'), /broke off|not be reached/);
  const c = new AbortController(); setTimeout(() => c.abort(), 50); await assert.rejects(s.net.page('https://good.example/slow', c.signal), /Stopped/); s.close();
});
test('a question with a key does not follow a redirect', async () => {
  const s = await site((q, r) => { if (q.url === '/go') { r.writeHead(307, { location: 'https://other.example/' }); return r.end(); } r.writeHead(200); r.end('{"a":1}'); });
  assert.deepStrictEqual(await s.net.ask('https://good.example/x', { method: 'POST', headers: { 'x-key': 'K' }, body: '{}' }), { status: 200, json: { a: 1 } }); await assert.rejects(s.net.ask('https://good.example/go', { headers: { 'x-key': 'K' } })); assert.ok(!s.seen.some((x) => x.host === 'other.example')); s.close();
});
