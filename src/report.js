// Checks the quotes in a finished research answer against the pages that were really read, word by word. The AI writes [2: "exact words"] after
// what it says; this file looks for those words in page 2. It can tell that the words are there. It cannot tell that the page is right.
const MARK = /\[([Dd]?\d{1,2})\s*[:,]\s*["\u201c\u201d\u201e\u00ab\u2018'']([\s\S]{1,700}?)["\u201c\u201d\u00bb\u2019'']\s*\]/g, SHORT = 12;
const OPEN = '\u27e6', SHUT = '\u27e7';
// the same letters written another way count as the same: kinds of quotes and dashes, spaces, big and small letters
const FLAT = { '\u2018': "'", '\u2019': "'", '\u201a': "'", '\u2032': "'", '\u201c': '"', '\u201d': '"', '\u201e': '"', '\u00ab': '"', '\u00bb': '"', '\u2033': '"', '\u2010': '-', '\u2011': '-', '\u2012': '-', '\u2013': '-', '\u2014': '-', '\u2212': '-', '\u2026': '...' };
function flat(text) { // -> { t, at }: at[i] is where letter i of t stands in the text
  let t = ''; const at = []; let gap = true;
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (/\s/.test(c)) { if (!gap) { t += ' '; at.push(i); gap = true; } continue; } const x = (FLAT[c] || c.normalize('NFKC')).toLowerCase(); for (const k of x) { t += k; for (let j = 0; j < k.length; j++) at.push(i); } gap = false; }
  return { t, at };
}
const long = (s) => s.length >= SHORT || (s.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) || []).length >= 6;

// -> { text, quotes, pages, bare }: the text has small numbered marks in place of the quotes
function check(text, pages) {
  const ready = new Map(), quotes = [], page = (n) => { const p = pages.find((x) => x.n === n); if (!p) return null; if (!ready.has(n)) ready.set(n, flat(p.text || '')); return { p, f: ready.get(n) }; };
  let out = String(text).split(OPEN).join('[').split(SHUT).join(']').replace(MARK, (_m, n, words) => {
    const doc = /^d/i.test(n), q = { page: doc ? 'D' + Number(n.slice(1)) : Number(n), words: words.replace(/\s+/g, ' ').trim(), ok: false, why: '', near: '' }, x = page(q.page), w = flat(q.words).t.replace(/^[\s.,;:"'(]+|[\s.,;:"')]+$/g, '');
    if (!x) q.why = doc ? 'There is no document ' + q.page.slice(1) + '.' : 'There is no page ' + q.page + '.'; else if (x.p.gone) q.why = 'The document could not be read again.'; else if (!long(w)) q.why = 'The quote is too short to prove anything.';
    else { const i = x.f.t.indexOf(w); if (i < 0) q.why = doc ? 'These words are not in the document.' : 'These words are not on the page.'; else { q.ok = true; const a = x.f.at[i], b = x.f.at[i + w.length - 1] + 1, from = Math.max(0, a - 160), to = Math.min(x.p.text.length, b + 160); q.near = [x.p.text.slice(from, a), x.p.text.slice(a, b), x.p.text.slice(b, to)]; if (from) q.near[0] = '…' + q.near[0]; if (to < x.p.text.length) q.near[2] += '…'; } }
    quotes.push(q); return OPEN + quotes.length + SHUT;
  });
  // sentences that state something and carry no quote are marked too, so nobody takes them for checked
  let fence = false, bare = 0; const lines = out.split('\n'), rule = (l) => /^\s*\|?[\s:|-]+\|?\s*$/.test(l);
  out = lines.map((l, i) => {
    if (/^\s*(```|~~~)/.test(l)) { fence = !fence; return l; } const row = /^\s*\|/.test(l); if (fence || !l.trim() || /^\s{0,3}#{1,6}\s/.test(l) || rule(l) || (row && rule(lines[i + 1] || 'x')) || l.includes(OPEN)) return l;
    if (l.replace(/[^\p{L}\p{N}]/gu, '').length < 25 || /[?:]\s*$/.test(l)) return l; bare++; return row ? l.replace(/\s*\|?\s*$/, ' ' + OPEN + '0' + SHUT + ' |') : l.trimEnd() + ' ' + OPEN + '0' + SHUT;
  }).join('\n');
  // a disagreement counts as shown only when both sides have a quote that was found, from two different places
  let inside = false; const splits = { all: 0, good: 0 }; out.split('\n').forEach((l, i, all) => { if (/^\s{0,3}#{1,6}\s/.test(l)) inside = /sources disagree/i.test(l); else if (inside && /^\s*\|/.test(l) && !rule(l) && !rule(all[i + 1] || 'x')) { splits.all++; if (new Set([...l.matchAll(new RegExp(OPEN + '([1-9]\\d*)' + SHUT, 'g'))].map((m) => quotes[m[1] - 1]).filter((q) => q.ok).map((q) => q.page)).size > 1) splits.good++; } });
  return { text: out, quotes, bare, splits, pages: pages.map(({ n, url, site, title, date, at, doc }) => ({ n, url, site, title, date, at, ...(doc ? { doc: true } : {}), used: quotes.filter((q) => q.page === n && q.ok).length })) };
}
// what the AI is told when quotes were wrong: once, then the answer stands as it is, with the wrong ones shown as wrong
function complain(r) {
  const bad = r.quotes.filter((q) => !q.ok); if (!bad.length && r.quotes.length) return '';
  return 'TorinAI compared your quotes with the pages and documents. ' + (r.quotes.length ? 'These did not pass:\n' + bad.slice(0, 12).map((q) => `- [${q.page}: "${q.words.slice(0, 160)}"] ${q.why}`).join('\n') : 'There were none.') + '\nWrite the whole answer again. After every fact from a page, put the page number and one unbroken piece of its text, copied letter by letter in the language of the page, like [2: "exact words from the page"], or for a document [D2: "exact words"]. Leave out what you cannot support this way, or say that you did not find it. Do not mention this check.';
}
const day = (t) => new Date(t).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
const NOTE = 'Written by an AI from the pages and documents listed below. TorinAI compared every quote with its page or document and marked the ones it did not find. It cannot check that a page is right, or that a quote supports the sentence before it.';
// the report as a file to keep: marks become footnotes
function markdown(t) {
  const r = t.report, name = (n) => (r.pages.find((p) => p.n === n) || {}), used = r.pages; const safe = (s) => String(s || '').replace(/[\[\]<>]/g, ' ').trim();
  return ['# ' + safe(t.goal.split('\n')[0].slice(0, 200)), '', '*' + day(t.at) + '. ' + NOTE + '*', '', r.text.replace(new RegExp('\\s*' + OPEN + '(\\d+)' + SHUT, 'g'), (_m, n) => (n === '0' ? ' *(no quote)*' : '[^' + n + ']')), '', '## What was read', '', ...used.map((p) => (p.doc ? `- Document ${p.n}: ${safe(p.title)}` : `${p.n}. ${safe(p.title)}. ${p.url} (read ${day(p.at)})`)), '', ...r.quotes.map((q, i) => `[^${i + 1}]: ` + (q.ok ? `"${q.words}" (${name(q.page).doc ? 'document' : 'page'} ${q.page}, ${safe(name(q.page).title)})` : `Not confirmed: "${q.words}". ${q.why}`)), ''].join('\n');
}
module.exports = { check, complain, markdown, flat, NOTE, OPEN, SHUT };
