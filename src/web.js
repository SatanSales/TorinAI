// Web research for tasks: looks words up, and reads single pages as text. It keeps for each task which addresses are known (from a search, or
// written by the person). Nothing else can be opened, so a page or the AI cannot make up an address that carries something away.
// Encyclopedia pages come through its open interface; every other page goes through the sealed reader (box.js).
const { SEARCH } = require('./providers');
const { tidy } = require('./net');
const PAGES = 12, SEARCHES = 6, WIKI = 'https://en.wikipedia.org', PLAIN = 60000;
const clean = (s, n) => String(s || '').replace(/[\u0000-\u0008\u000b-\u001f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u00ad]/g, '').slice(0, n);
const line = (s, n) => clean(s, n * 2).replace(/\s+/g, ' ').trim().slice(0, n);
const same = (a) => { try { return tidy(a).href; } catch { return ''; } };
const typed = (goal) => [...new Set((String(goal).match(/https?:\/\/[^\s<>"'`]+/gi) || []).map((a) => same(a.replace(/[.,;:!?)\]}]+$/, ''))).filter(Boolean))].slice(0, 20);
const siteOf = (a) => new URL(a).hostname.replace(/^www\./, '');
const fresh = (goal) => ({ known: typed(goal), pages: [], searches: 0 });

function createWeb({ net, box, getKey = () => null, now = Date.now }) {
  const wiki = (home, q, signal) => net.ask(home + '/w/api.php?format=json&formatversion=2&action=query&' + new URLSearchParams(q), { signal });
  async function encyclopedia(words, signal) {
    const r = await wiki(WIKI, { list: 'search', srlimit: 5, srsearch: words }, signal); if (r.status === 429) throw new Error('Wikipedia asks to slow down. Try again in a minute.'); if (r.status !== 200 || !r.json) throw new Error('Wikipedia did not answer.');
    return ((r.json.query && r.json.query.search) || []).map((x) => ({ title: line(x.title, 200), url: WIKI + '/wiki/' + encodeURIComponent(String(x.title).replace(/ /g, '_')), text: line(String(x.snippet).replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'), 300) }));
  }
  async function wide(words, key, signal) {
    const r = await net.ask(SEARCH.url, { method: 'POST', headers: { 'content-type': 'application/json', ...SEARCH.auth(key) }, body: JSON.stringify({ query: words, max_results: 8, search_depth: 'basic' }), signal });
    if (r.status === 401 || r.status === 403) throw new Error('Your web search key was not accepted.'); if ([429, 432, 433].includes(r.status)) throw new Error('Your web search key has reached its limit.'); if (r.status !== 200 || !r.json || !Array.isArray(r.json.results)) throw new Error('The web search did not answer.');
    return r.json.results.map((x) => ({ title: line(x.title, 200), url: String(x.url), text: line(x.content, 400) }));
  }
  return {
    fresh, wider: () => !!getKey(),
    // looks only: may this be done, and what exactly would leave this PC
    plan(web, a) {
      if (!web) throw new Error('This task was started before web research was switched on.'); if (!!a.search === !!a.read) throw new Error('Give either words to search for, or one address to read.');
      if (a.search) { if (line(a.search, 300).length < 2) throw new Error('Give at least one word.'); if (web.searches >= SEARCHES) throw new Error('This task has searched ' + SEARCHES + ' times, which is the limit. Work with the pages you have.'); return { what: line(a.search, 300), place: 'Goes to: Wikipedia' + (getKey() ? ' and your web search service' : '') }; }
      const u = tidy(a.read).href, old = web.pages.find((p) => p.url === u || p.asked === u); if (!web.known.includes(u) && !old) throw new Error('Only addresses from a search of this task, or written by the person, can be opened. Copy the address exactly as the search gave it.');
      if (!old && web.pages.length >= PAGES) throw new Error('This task has read ' + PAGES + ' pages, which is the limit.'); return { what: u, place: 'Goes to: ' + siteOf(u), old: !!old };
    },
    async search(web, words, signal) {
      web.searches++; words = line(words, 300); const key = getKey(), got = await Promise.allSettled([...(key ? [wide(words, key, signal)] : []), encyclopedia(words, signal)]), good = got.filter((x) => x.status === 'fulfilled').flatMap((x) => x.value), bad = got.filter((x) => x.status === 'rejected').map((x) => x.reason.message);
      if (signal && signal.aborted) throw new Error('Stopped.'); if (got.every((x) => x.status === 'rejected')) throw new Error(bad.join(' ')); const seen = new Set(), list = [];
      for (const x of good) { const url = same(x.url); if (!url || seen.has(url)) continue; seen.add(url); list.push({ ...x, url }); if (!web.known.includes(url)) web.known.push(url); } if (web.known.length > 200) web.known.splice(0, web.known.length - 200);
      return { text: (list.map((x, i) => `${i + 1}. ${x.title}\n${x.url}\n${x.text}`).join('\n\n') || 'Nothing was found. Try other words.') + (bad.length ? '\n\n(' + bad.join(' ') + ')' : ''), found: list.length };
    },
    async read(web, address, signal) {
      const u = tidy(address).href; let p = web.pages.find((x) => x.url === u || x.asked === u); if (p) return p;
      const w = /^([a-z][a-z-]{1,11})\.wikipedia\.org$/.exec(new URL(u).hostname), t = w && /^\/wiki\/([^?]+)$/.exec(new URL(u).pathname); let got;
      if (t) {
        let name; try { name = decodeURIComponent(t[1]); } catch { throw new Error('This is not a web address.'); } const r = await wiki('https://' + w[0], { prop: 'extracts', explaintext: 1, redirects: 1, titles: name }, signal), x = r.json && r.json.query && r.json.query.pages && r.json.query.pages[0];
        if (r.status !== 200 || !x) throw new Error('Wikipedia did not answer.'); if (x.missing || !x.extract) throw new Error('Wikipedia has no page with this name.'); got = { url: u, title: line(x.title, 200) + ' (Wikipedia)', text: x.extract };
      } else {
        const r = await net.page(u, signal); if (r.status === 404 || r.status === 410) throw new Error('This page does not exist any more.'); if ([401, 402, 403, 429, 451].includes(r.status)) throw new Error('This website does not let programs read this page. Use another source.'); if (r.status !== 200) throw new Error('This website answered with an error (' + r.status + ').');
        const type = String(r.headers['content-type'] || 'text/html').toLowerCase(); if (!/^(text\/(html|plain)|application\/xhtml\+xml)/.test(type)) throw new Error('This address is a file, not a web page. Only web pages can be read.');
        const set = (/charset=["']?([\w-]+)/.exec(type) || /<meta[^>]+charset=["']?([\w-]+)/i.exec(r.body.toString('latin1', 0, 4096)) || [])[1]; let words; try { words = new TextDecoder(set || 'utf-8').decode(r.body); } catch { words = r.body.toString('utf8'); }
        const x = /^text\/plain/.test(type) ? { title: '', text: words } : await box.read(words, signal); if (x.error) throw new Error(x.error); got = { url: same(r.url) || u, title: line(x.title, 200) || siteOf(r.url), date: /^\d{4}-\d\d-\d\d/.test(x.date || '') ? x.date.slice(0, 10) : '', text: x.text };
      }
      if (signal && signal.aborted) throw new Error('Stopped.'); const text = clean(got.text, PLAIN).trim(); if (text.length < 80) throw new Error('This page has almost no text without running its programs, which TorinAI does not do. Use another source.');
      p = { n: web.pages.length + 1, url: got.url, asked: u, site: siteOf(got.url), title: got.title, date: got.date || '', at: now(), text }; web.pages.push(p); return p;
    },
    // is this key any good? Asks for the usage, not for a search
    async check(key) { try { const r = await net.ask(SEARCH.check, { headers: SEARCH.auth(key) }); return r.status === 200 || r.status === 429 ? { ok: true } : { ok: false, error: r.status === 401 || r.status === 403 ? 'This key was not accepted. Copy the whole key and paste it again.' : 'The search service did not answer. Try again in a moment.' }; } catch (e) { return { ok: false, error: e.message }; } },
  };
}
module.exports = { createWeb, fresh, typed, PAGES, SEARCHES };
