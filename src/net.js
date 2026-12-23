// Fetches one web page or asks the search service, and nothing else can. Only https to public addresses: every name is looked up, and if any
// address behind it belongs to this PC, a home or office network or another reserved range, nothing is sent. The connection goes to exactly the
// address that was checked, and every redirect is checked again. No cookies, no sign-in, no address with a password in it.
const https = require('https'), dns = require('dns'), tls = require('tls'), net = require('net'), zlib = require('zlib');
const { promisify } = require('util');
const SIZE = 3e6, OPENED = 8e6, SECONDS = 20, HOPS = 4;
const WHO = 'Mozilla/5.0 (compatible; personal research reader)'; // says only that it is a reader; nothing about the person or this PC
// Wikipedia's rules require a program to give its name and a contact address (the owner agreed, 2026-12-23). Nobody else is told; decided for each connection, so a redirect does not carry it away
const NAMED = 'TorinAI/' + require('../package.json').version + ' (https://github.com/SatanSales/TorinAI)', who = (host) => (/(^|\.)wikipedia\.org$/.test(host) ? NAMED : WHO);
const inner = new net.BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]]) inner.addSubnet(a, n, 'ipv4');
const outer6 = new net.BlockList(), inner6 = new net.BlockList(); outer6.addSubnet('2000::', 3, 'ipv6'); for (const [a, n] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) inner6.addSubnet(a, n, 'ipv6');
const isPublic = (ip) => (net.isIPv4(ip) ? !inner.check(ip, 'ipv4') : net.isIPv6(ip) ? !ip.includes('%') && outer6.check(ip, 'ipv6') && !inner6.check(ip, 'ipv6') : false);
const LOCAL = /(^|\.)(localhost|local|lan|home|internal|intranet|corp|private|localdomain|arpa|onion|test|invalid)$/;

// an address that may be opened, tidied up, or an error that says why not
function tidy(text) {
  let u; try { u = new URL(String(text || '').trim()); } catch { throw new Error('This is not a web address.'); }
  if (u.protocol === 'http:') u = new URL(u.href.replace(/^http:/i, 'https:')); if (u.protocol !== 'https:') throw new Error('Only web addresses that start with https:// can be opened.');
  if (u.username || u.password || u.port) throw new Error('Addresses with a password or a port in them are not opened.');
  const host = u.hostname.replace(/\.$/, ''); if (net.isIP(host.replace(/^\[|\]$/g, '')) || !host.includes('.') || LOCAL.test(host)) throw new Error('Addresses on this PC or a home network are not opened.');
  if (u.href.length > 2000) throw new Error('This address is too long.'); u.hash = ''; return u;
}

function createNet({ lookup = dns.lookup, port = 443, ca, allow = isPublic, seconds = SECONDS } = {}) {
  let roots = null; const trust = () => (roots = roots || ca || (tls.getCACertificates ? [...new Set([...tls.getCACertificates('default'), ...tls.getCACertificates('system')])] : undefined));
  // the look-up belongs to the connection itself, so the name cannot point somewhere else a moment later
  const checked = (host, o, cb) => lookup(host, { all: true }, (e, list) => {
    if (e || !list || !list.length) return cb(new Error('This website was not found.')); if (!list.every((a) => allow(a.address))) return cb(new Error('This address leads to this PC or a home network, so it was not opened.'));
    const l = o.family ? list.filter((a) => a.family === o.family) : list; if (!l.length) return cb(new Error('This website was not found.')); return o.all ? cb(null, l) : cb(null, l[0].address, l[0].family);
  });
  function once(u, { method = 'GET', headers = {}, body, signal }) {
    return new Promise((done, fail) => {
      const req = https.request({ host: u.hostname, port, path: u.pathname + u.search, method, agent: false, lookup: checked, servername: u.hostname, ca: trust(), minVersion: 'TLSv1.2', signal, maxHeaderSize: 32768,
        headers: { host: u.hostname, 'user-agent': who(u.hostname), accept: 'text/html,application/xhtml+xml,application/json,text/plain;q=0.8', 'accept-language': 'en;q=0.8,*;q=0.5', 'accept-encoding': 'gzip, br', ...headers, ...(body ? { 'content-length': Buffer.byteLength(body) } : {}) } }, (res) => {
        const parts = []; let size = 0; if (!allow(String(res.socket.remoteAddress || '').replace(/^::ffff:(?=\d+\.)/, ''))) { req.destroy(new Error('This address leads to this PC or a home network, so it was not opened.')); return; }
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.destroy(); return done({ status: res.statusCode, to: String(res.headers.location).slice(0, 3000) }); }
        res.on('data', (c) => { size += c.length; if (size > SIZE) req.destroy(new Error('This page is too big to read.')); else parts.push(c); }); res.on('error', fail); res.on('aborted', () => fail(new Error('The connection broke off.')));
        res.on('end', async () => { try { let b = Buffer.concat(parts); const how = String(res.headers['content-encoding'] || '').toLowerCase(), o = { maxOutputLength: OPENED }; if (how === 'gzip' || how === 'x-gzip') b = await promisify(zlib.gunzip)(b, o); else if (how === 'br') b = await promisify(zlib.brotliDecompress)(b, o); else if (how && how !== 'identity') throw 0; done({ status: res.statusCode, headers: res.headers, body: b }); } catch { fail(new Error('This page could not be unpacked.')); } });
      });
      req.on('error', fail); if (body) req.write(body); req.end();
    });
  }
  const plain = (e, signal) => (signal && signal.aborted ? new Error('Stopped.') : /^(This|The connection)/.test((e && e.message) || '') ? e : /timeout|abort/i.test(String(e && (e.name + e.message))) ? new Error('This website took too long to answer.') : /cert|ssl|tls|self.signed|issuer/i.test(String(e && (e.code + ' ' + e.message))) ? new Error('This website could not prove who it is, so it was not opened.') : new Error('This website could not be reached.'));
  const both = (signal) => AbortSignal.any([AbortSignal.timeout(seconds * 1000), ...(signal ? [signal] : [])]);
  return {
    // a web page: follows at most four redirects, each checked like the first address
    async page(address, signal) {
      const all = both(signal); let u = tidy(address);
      for (let i = 0; ; i++) {
        let r; try { r = await once(u, { signal: all }); } catch (e) { throw plain(e, signal); } if (!r.to) return { ...r, url: u.href };
        if (i >= HOPS) throw new Error('This website sent TorinAI in circles.'); let next; try { next = new URL(r.to, u); } catch { throw new Error('This website could not be reached.'); } u = tidy(next.href);
      }
    },
    // one question to a fixed address (search, key check). A redirect is an error, so a key never travels on
    async ask(address, { method, headers, body, signal } = {}) { try { const r = await once(tidy(address), { method, headers, body, signal: both(signal) }); if (r.to) throw 0; let json = null; try { json = JSON.parse(r.body.toString('utf8')); } catch {} return { status: r.status, json }; } catch (e) { throw plain(e, signal); } },
  };
}
module.exports = { createNet, tidy, isPublic };
