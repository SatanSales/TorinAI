// Comparing words: which memories fit a message, whether two memories disagree, and what may never be remembered. Only words are compared, not
// meaning, so "car" does not find "vehicle". Nothing here reads, saves or sends anything.
const STOP = new Set(('a about above after again all also always am an and any are aren as at be because been before being below between both but by call called can cannot could couldn did didn do does doesn doing don down during each else ever few for from further get give go goes going gonna got had hadn has hasn have haven having he hello help her here hers hey hi him his how i if in into is isn it its just know let like ll maybe me might mine more most much must my myself need no nor not now of off ok okay on once one only or other our ours out over own please re really remember s same say shall she should shouldn show so some something such suggest t tell than thank thanks that the their them then there these they thing things think this those through to today too under until up us use ve very want wants was wasn way we were weren what whats when where which while who whom why will with won would wouldn write yes you your yours').split(' '));
const NOT = /\b(not|never|no longer|no|don'?t|doesn'?t|didn'?t|isn'?t|aren'?t|wasn'?t|won'?t|can'?t|cannot|stopped|quit|without)\b/i;
// one simple form for a word: likes, liked, liking -> lik
function stem(w) {
  if (w.length > 4 && /ies$/.test(w)) w = w.slice(0, -3) + 'y'; else if (w.length > 3 && /[^su]s$/.test(w)) w = w.slice(0, -1);
  if (w.length > 5 && /ing$/.test(w)) w = w.slice(0, -3); else if (w.length > 4 && /ed$/.test(w)) w = w.slice(0, -2);
  if (w.length > 4 && /([b-df-hj-np-tv-z])\1$/.test(w) && !/(ll|ss)$/.test(w)) w = w.slice(0, -1); return w.length > 3 ? w.replace(/e$/, '') : w;
}
const split = (t) => String(t).normalize('NFKC').toLowerCase().replace(/[\u2019\u2018]/g, "'").replace(/'s\b/g, '').match(/\p{N}+(?:[.,:]\p{N}+)*|[\p{L}\p{N}]+/gu) || [];
// the words that carry the meaning, each once: simple form -> as written
function terms(text) { const m = new Map(); for (const w of split(text)) { if (STOP.has(w) || (w.length < 2 && !/[\p{N}\u3040-\u9fff\uac00-\ud7af]/u.test(w))) continue; const s = stem(w); if (!m.has(s)) m.set(s, w); } return m; }
// 1 for the same word, less for a word that begins the same (allergic, allergy)
function near(a, b) { if (a === b) return 1; if (/\d/.test(a + b)) return 0; let n = 0; while (n < a.length && a[n] === b[n]) n++; return n >= 5 && n >= 0.7 * Math.max(a.length, b.length) ? 0.6 : 0; }

// the texts that fit best: [{ item, score, why: words as written in the question }], best first
function fit(question, list, most = 5) {
  const q = [...terms(question)], all = list.map((item) => ({ item, t: [...terms(item.text).keys()] })); if (!q.length) return [];
  const best = (s, t) => t.reduce((m, x) => Math.max(m, near(s, x)), 0), rare = new Map(q.map(([s]) => { const n = all.filter((x) => best(s, x.t)).length; return [s, Math.log(1 + (all.length + 1) / (n + 0.5))]; }));
  const hits = all.map(({ item, t }) => { let score = 0; const why = []; for (const [s, w] of q) { const k = best(s, t); if (k) { score += k * rare.get(s); why.push(w); } } return { item, why, score: score / (1 + t.length / 40) }; }).filter((x) => x.why.length).sort((a, b) => b.score - a.score || b.item.at - a.item.at);
  return hits.filter((h) => h.score >= hits[0].score * 0.4).slice(0, most);
}

// ---- do two memories disagree? 'same' says the same, 'clash' cannot both be right (perhaps), '' has nothing to do with each other ----
const IS = /^(.*?)\b(?:is|are|was|were|am|'m|lives?|living|works?|working|moved|was born|called|named|starts?|begins?|ends?|costs?|drives?)\b(.*)$/i;
function compare(a, b) {
  const x = terms(a), y = terms(b), both = [...x.keys()].filter((k) => y.has(k)), all = new Set([...x.keys(), ...y.keys()]).size;
  const no = NOT.test(a) !== NOT.test(b); const bare = (m) => [...m.keys()].filter((k) => !['stop', 'quit', 'without', 'longer', 'never'].some((n) => stem(n) === k)); const p = bare(x), r = bare(y), shared = p.filter((k) => r.includes(k)).length;
  if (no && shared && shared >= 0.6 * Math.min(p.length, r.length)) return 'clash';
  if (!no && all && both.length === all) return 'same'; if (no) return '';
  const s = IS.exec(a), t = IS.exec(b); if (s && t) { const m = [...terms(s[1]).keys()].sort().join(), n = [...terms(t[1]).keys()].sort().join(), v = (z) => z[0].slice(z[1].length).trim().split(/\s+/)[0].toLowerCase(), kind = (w) => stem(w.replace(/^(are|was|were|am|'m|called|named)$/, 'is').replace(/^moved$/, 'lives').replace(/^living$/, 'lives').replace(/^working$/, 'works')); if (kind(v(s)) === kind(v(t)) && m === n && (m || kind(v(s)) !== 'is')) return 'clash'; }
  return both.length && both.length / all >= 0.5 && x.size > both.length && y.size > both.length ? 'clash' : '';
}

// ---- things that must not be remembered ----
const luhn = (d) => { let s = 0; for (let i = 0; i < d.length; i++) { let n = +d[d.length - 1 - i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } s += n; } return s % 10 === 0; };
function secret(text) {
  const t = String(text);
  if (/-----BEGIN|\b(sk|pk|rk)[-_][\w-]{12,}|\bgh[pousr]_\w{12,}|\bAKIA[A-Z0-9]{12,}|\bAIza[\w-]{20,}|\beyJ[\w-]{12,}\.[\w-]+|\bxox[abprs]-\S{8,}/.test(t)) return 'a key';
  for (const w of t.match(/[A-Za-z0-9+/_=.~-]{20,}/g) || []) if (/\d/.test(w) && /[a-z]/i.test(w) && !/^(https?|www)|\.(com|org|net|html?)\b/i.test(w) && (w.match(/\d/g).length > 3 || /[A-Z]/.test(w.slice(1)))) return 'a key';
  for (const m of t.match(/\d(?:[ .-]?\d){12,18}/g) || []) if (luhn(m.replace(/\D/g, ''))) return 'a card number';
  if (/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/.test(t)) return 'an account number'; if (/\b\d{3}-\d{2}-\d{4}\b/.test(t)) return 'an ID number';
  if (/\b(pass ?(?:word|code|phrase)s?|pass ?wort|contrase\u00f1a|mot de passe|pwd|cvv|cvc|security code|recovery (?:code|phrase|key)s?|seed phrase|(?:secret|private|api|access|license|product) (?:key|token)s?)\b(?! (?:manager|reset|policy|rules))[^.\n]{0,60}?(?:\bis\b|\bare\b|\bto\b|[:=])\s*\S/i.test(t)) return 'a password or a key';
  return /\b(pin|code)\b[^.\n]{0,40}\b\d{4,8}\b/i.test(t) && !/\b(post|postal|zip|area|dress|error|country)[ -]?code\b/i.test(t) ? 'a PIN or a code' : '';
}

// ---- "remember that ..." in the person's own message; the words to keep, or '' ----
function heard(text) {
  const m = /^\s*(?:(?:hey|hi|ok|okay|please|torin(?:ai)?|can you|could you|will you|would you|i want you to)[,!]?\s+)*(remember|don'?t forget|keep in mind|make a note|note|memori[sz]e)\b(?:\s*[:,]\s*|\s+)(?:that\s+|this\s*[:,]\s*)?([^\n]+)/i.exec(String(text).replace(/\u2019/g, "'")); if (!m) return '';
  let w = m[2].trim().replace(/[,.]?\s+(please|ok|okay)\s*[.!]?$/i, ''); if (/^(when|how|the time|what|who|where|why|if|me\b|us\b|this\b|it\b)/i.test(w) || /\?\s*$/.test(w)) return '';
  if (/^to\s/i.test(w)) w = 'remember ' + w; return w[0].toUpperCase() + w.slice(1);
}
// the answer of the AI may end with one wish to remember something, in this fixed form. It is taken off the answer and only shown as a question
function wish(answer) {
  // only the end of the answer is looked at: a pattern that starts with "any blank lines" takes seconds on a long run of them and freezes the app
  const at = answer.lastIndexOf('[['), m = at < 0 ? null : /^\[\[\s*remember:\s*([^\]\n]{3,400})\]\]$/i.exec(answer.slice(at).trimEnd()); if (m) return { text: answer.slice(0, at).trimEnd(), wish: m[1].trim() }; const tail = at < 0 ? '' : answer.slice(at).toLowerCase().replace(/^\[\[\s*/, '[['); return { text: at >= 0 && ('[[remember:'.startsWith(tail) || /^\[\[remember:[^\n]*$/.test(tail)) ? answer.slice(0, at).trimEnd() : answer, wish: '' };
}
// a wish counts only when it says what the person typed themselves in that message: not a picture, not something made up
function own(words, typed) { const w = [...terms(words).keys()], t = [...terms(typed).keys()]; return w.length > 0 && w.every((s) => !/\d/.test(s) || t.includes(s)) && w.filter((s) => t.some((x) => near(s, x))).length >= 0.7 * w.length; }
// a long text in pieces of a few sentences, cut at line ends where possible; the words stay exactly as they are, so they can be quoted
function pieces(text, most = 700) {
  const out = []; let page = 0, at = 0; const t = String(text);
  while (at < t.length) { let end = Math.min(t.length, at + most); if (end < t.length) { const cut = Math.max(t.lastIndexOf('\n', end), t.lastIndexOf('. ', end) + 1); if (cut > at + most / 3) end = cut; } const raw = t.slice(at, end), marks = [...raw.matchAll(/^\[page (\d+)\]$/gm)], first = marks[0] && !raw.slice(0, marks[0].index).trim() ? +marks[0][1] : page || (marks[0] ? +marks[0][1] : 0); if (marks.length) page = +marks[marks.length - 1][1]; if (raw.trim()) out.push({ text: raw.trim(), page: first, at: 0 }); at = end; }
  return out;
}
module.exports = { pieces, terms, near, fit, compare, secret, heard, wish, own };
