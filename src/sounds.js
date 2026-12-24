// How words sound, for the natural voice. Its engine speaks only words in its own list and leaves the others out without a message. The list leaves out regular
// forms on purpose ("minutes", "opened"): the rules for those are the ones the list was made with. Abbreviations are said letter by letter, joined words part by
// part, and a name nobody listed is guessed from its spelling: said a little wrong is better than left out.
const LETTER = Object.freeze({ a: 'ˈ A', b: 'b ˈ i', c: 's ˈ i', d: 'd ˈ i', e: 'ˈ i', f: 'ˈ ɛ f', g: 'ʤ ˈ i', h: 'ˈ A ʧ', i: 'ˈ I', j: 'ʤ ˈ A', k: 'k ˈ A', l: 'ˈ ɛ l', m: 'ˈ ɛ m', n: 'ˈ ɛ n', o: 'ˈ O', p: 'p ˈ i', q: 'k j ˈ u', r: 'ˈ ɑ ɹ', s: 'ˈ ɛ s', t: 't ˈ i', u: 'j ˈ u', v: 'v ˈ i', w: 'd ˈ ʌ b ᵊ l j u', x: 'ˈ ɛ k s', y: 'w ˈ I', z: 'z ˈ i' });
const letters = (w) => [...w.toLowerCase()].slice(0, 12).map((c) => LETTER[c]).filter(Boolean).join(' '), last = (p) => p.slice(-1), before = (p) => p.slice(-3, -2);
const S = (p) => p + (/[ptkfθ]/.test(last(p)) ? ' s' : /[szʃʒʧʤ]/.test(last(p)) ? ' ᵻ z' : ' z');
const soft = (p, end) => (last(p) === 't' && /[AIOWYiuæɑəɛɪɹʊʌ]/.test(before(p)) ? p.slice(0, -1) + 'ɾ ' + end : p + ' ' + end); // "started": the t between two vowels
const D = (p) => (/[pkfθʃsʧ]/.test(last(p)) ? p + ' t' : last(p) === 'd' ? p + ' ᵻ d' : last(p) === 't' ? soft(p, 'ᵻ d') : p + ' d'), G = (p) => soft(p, 'ɪ ŋ');

// spelling to sound, the first that fits; C: one consonant and then a vowel
const C = '(?=[bcdfghjklmnpqstvz][aeiouy])', RULES = [['^x(?=[aeiouy])', 'z'], ['^x', 'ɛ k s'], ['^g(?=m)', 'ʤ i'], ['ify$', 'ə f ˌ I'], ['^kn', 'n'], ['^gn', 'n'], ['^wr', 'ɹ'], ['^ps', 's'], ['^y(?=[aeiou])', 'j'], ['tsch', 'ʧ'], ['sch', 'ʃ'], ['tch', 'ʧ'], ['ch', 'ʧ'], ['ck', 'k'], ['sh', 'ʃ'], ['ph', 'f'], ['th', 'θ'], ['wh', 'w'], ['zh', 'ʒ'], ['kh', 'k'], ['dj', 'ʤ'],
  ['ough', 'O'], ['augh', 'ɔ'], ['igh', 'I'], ['gh(?=[aeiou])', 'ɡ'], ['gh', ''], ['ng(?![aeiouy])', 'ŋ'], ['n(?=k)', 'ŋ'], ['ques?$', 'k'], ['qu', 'k w'], ['q', 'k'], ['dge', 'ʤ'], ['tion$', 'ʃ ə n'], ['sion$', 'ʒ ə n'], ['ture$', 'ʧ ə ɹ'], ['ci(?=[aou])', 'ʃ'], ['gi(?=[aou])', 'ʤ'], ['sc(?=[eiy])', 's'], ['c(?=[eiy])', 's'], ['g(?=[eiy])', 'ʤ'], ['cc', 'k'], ['([bdfgklmnprstvz])(?=\\1)', ''], ['c', 'k'], ['x', 'k s'],
  ['eau', 'O'], ['oo', 'u'], ['ee', 'i'], ['ea', 'i'], ['a[iy]', 'A'], ['ei', 'I'], ['ey$', 'i'], ['ie', 'i'], ['oa', 'O'], ['ou', 'u'], ['ow$', 'O'], ['ow', 'W'], ['o[iy]', 'Y'], ['a[uw]', 'ɔ'], ['e[uw]', 'u'], ['ue', 'u'], ['ui', 'w i'], ['ia$', 'i ə'], ['ar', 'ɑ ɹ'], ['or', 'ɔ ɹ'], ['[eiu]r', 'ə ɹ'], ['a$', 'ə'], ['(?<=[aeiouy].*)es$', 'ɪ z'], ['(?<=[aeiouy].*)e$', ''], ['e$', 'i'], ['i$', 'i'], ['y$', 'i'], ['o$', 'O'], ['u$', 'u'],
  ['a(?=[bcdfgklmnpstvz]e$)', 'A'], ['i(?=[bcdfgklmnpstvz]e$)', 'I'], ['a' + C, 'ɑ'], ['i' + C, 'i'], ['o' + C, 'O'], ['u' + C, 'u'], ['a', 'æ'], ['e', 'ɛ'], ['i', 'ɪ'], ['o', 'ɑ'], ['u', 'ʌ'], ['y', 'ɪ'], ['g', 'ɡ'], ['r', 'ɹ'], ['j', 'ʤ'], ['h(?![aeiouy])', ''], ['.', null]].map(([r, x]) => [new RegExp(r, 'y'), x]);
function guess(w) {
  const out = []; for (let i = 0; i < w.length;) for (const [r, x] of RULES) { r.lastIndex = i; const m = r.exec(w); if (!m) continue; const p = x === null ? m[0] : x; if (p) out.push(...p.split(' ')); i += m[0].length; break; }
  const v = out.flatMap((p, i) => (/[AIOWYiuɑɔəɛɜɪʊʌæ]/.test(p) && out[i - 1] !== 'ˌ' ? [i] : [])); if (!v.length) return letters(w);
  const at = v[v.length > 2 ? v.length - 2 : 0]; if (out[at] === 'ə') out[at] = out[at + 1] === 'ɹ' ? 'ɜ' : 'ʌ'; out.splice(at, 0, 'ˈ'); return out.join(' ');
}

// The list of the voice ("word sound" on each line, nearly in order) stays as the file is: as a table it would take 70 MB instead of 5. For the first three
// signs of a word this keeps the places where such words are, so that only those are searched.
function lookup(file) {
  const all = Buffer.concat([Buffer.from('\n'), file, Buffer.from('\n')]), runs = new Map(); let key = '', start = 0;
  for (let i = 0; ;) { const next = all.indexOf(10, i + 1), k = next < 0 ? '' : all.toString('latin1', i + 1, i + 4).replace(/ .*/, ' '); if (k !== key) { if (i > start) { const r = runs.get(key); if (r) r.push(start, i); else runs.set(key, [start, i]); } key = k; start = i; } if (next < 0) break; i = next; }
  return (w) => { const r = runs.get((w + ' ').slice(0, 3)) || [], want = '\n' + w + ' '; for (let n = 0; n < r.length; n += 2) { const part = all.subarray(r[n], r[n + 1] + 1), i = part.indexOf(want); if (i >= 0) return part.toString('utf8', i + want.length, part.indexOf(10, i + 1)).trim(); } return ''; };
}

// find: the sound of a word in the list, or ''
function createSounds(find) {
  const put = (bases, f) => { for (const b of bases) { const p = b.length > 1 && find(b); if (p) return f(p); } return ''; };
  function form(w) {
    if (w.endsWith("'s")) { const p = whole(w.slice(0, -2)); return p && S(p); }
    if (w.length < 4) return '';
    if (/[^s]s$/.test(w)) return put([w.slice(0, -1), ...(/[^i]es$/.test(w) ? [w.slice(0, -2)] : []), ...(/ies$/.test(w) ? [w.slice(0, -3) + 'y'] : [])], S);
    if (/[^d]d$/.test(w)) return put([w.slice(0, -1), ...(/[^e]ed$/.test(w) ? [w.slice(0, -2)] : []), ...(/ied$/.test(w) ? [w.slice(0, -3) + 'y'] : []), ...(/([a-z])\1ed$/.test(w) ? [w.slice(0, -3)] : [])], D);
    if (/ing$/.test(w)) return put([w.slice(0, -3), w.slice(0, -3) + 'e', ...(/([a-z])\1ing$/.test(w) ? [w.slice(0, -4)] : [])], G); return '';
  }
  const whole = (w) => find(w) || form(w);
  // two known words in one: "withdrew", "shootout"
  function joined(w) {
    for (let i = w.length - 3; i > 1; i--) { const a = w.slice(0, i), small = a === 'un' || a === 're'; if (i < 3 && !small) break; const l = find(a), r = l && whole(w.slice(i)); if (r) return (small ? l.replace(/ˈ/g, 'ˌ') : l) + ' ' + (!small && l.includes('ˈ') ? r.replace(/ˈ/g, 'ˌ') : r); } return '';
  }
  function of(word) {
    const w = String(word), low = w.toLowerCase(), known = whole(low); if (known) return known;
    if (/^[A-Z]{2,6}s$/.test(w)) return S(letters(w.slice(0, -1))); if (/^[A-Z]{1,4}$|^.$/.test(w) || !/[aeiouy]/.test(low)) return letters(w);
    const parts = w.replace(/^Mc(?=[A-Z])/, 'Mac').match(/[A-Z]+(?![a-z])|[A-Z]?[a-z]+/g) || []; if (parts.length > 1) return parts.map(of).filter(Boolean).join(' ');
    return joined(low) || guess(low);
  }
  // the words of a text that the engine would leave out, with their sound
  const missing = (text) => { const m = new Map(); for (const w of text.match(/[A-Za-z]+(?:'[A-Za-z]+)*/g) || []) { const low = w.toLowerCase(); if (!m.has(low) && !find(low)) m.set(low, of(w)); } return m; };
  // a whole sentence as sounds, for the loaded voice, in pieces it can take at once
  const speech = (text) => {
    const all = text.replace(/[A-Za-z]+(?:'[A-Za-z]+)*/g, (w) => of(w).replace(/ /g, '')).replace(/-/g, ' ').replace(/[^\p{L}\p{M}\u02c8\u02cc ,.;:!?]/gu, '').replace(/ +/g, ' ').trim(), out = []; let rest = all;
    while (rest.length > 400) { const part = rest.slice(0, 400), i = Math.max(part.lastIndexOf('. '), part.lastIndexOf(', ')), at = i > 200 ? i + 1 : part.lastIndexOf(' ') > 0 ? part.lastIndexOf(' ') : 400; out.push(rest.slice(0, at).trim()); rest = rest.slice(at).trim(); } return rest ? [...out, rest] : out;
  };
  return { of, missing, speech };
}

const UNITS = Object.freeze({ 'km/h': 'kilometers per hour', kmh: 'kilometers per hour', mph: 'miles per hour', km: 'kilometers', cm: 'centimeters', mm: 'millimeters', m: 'meters', kg: 'kilograms', mg: 'milligrams', g: 'grams', ml: 'milliliters', lb: 'pounds', lbs: 'pounds', oz: 'ounces', ft: 'feet', tsp: 'teaspoons', tbsp: 'tablespoons', hr: 'hours', hrs: 'hours', min: 'minutes', mins: 'minutes', sec: 'seconds', secs: 'seconds', ms: 'milliseconds', KB: 'kilobytes', MB: 'megabytes', GB: 'gigabytes', TB: 'terabytes', kW: 'kilowatts', kWh: 'kilowatt hours', Hz: 'hertz', GHz: 'gigahertz', '\u00b0C': 'degrees Celsius', '\u00b0F': 'degrees Fahrenheit', '\u00b0': 'degrees' });
const UNIT = new RegExp('(\\d[\\d.,]*) ?(' + Object.keys(UNITS).sort((a, b) => b.length - a.length).join('|') + ')(?![A-Za-z/])', 'g'), ROMAN = { II: 2, III: 3, IV: 4, VI: 6, VII: 7, VIII: 8, IX: 9, XI: 11, XII: 12 };
// the engine also leaves out a word with a bracket, a quotation mark or a slash at it, and signs such as "&". So signs with a meaning become words, others go
const PART = { '1/2': 'one half', '1/3': 'one third', '2/3': 'two thirds', '1/4': 'one quarter', '3/4': 'three quarters', '1/8': 'one eighth' };
const signs = (s) => String(s).replace(/[\u00bc-\u00be\u2153-\u215e]/g, ' $&').replace(/\u00b2/g, ' squared').replace(/\u00b3/g, ' cubed').replace(/\u00d7/g, ' times ').replace(/\u00f7/g, ' divided by ').normalize('NFKC').replace(/\u2044/g, '/')
  .replace(/\$\$/g, '').replace(/\$([^$\s](?:[^$]*[^$\s])?)\$(?!\d)/g, '$1').replace(/\^2\b/g, ' squared').replace(/\^3\b/g, ' cubed').replace(/(?:(\d) +)?(?<![\d/])\b([123]\/[2348])\b(?!\/)/g, (a, n, f) => (PART[f] ? (n ? n + ' and ' : '') + PART[f] : a)).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u0142\u0141\u00f8\u00d8\u0111\u00df\u00e6\u0153]/g, (c) => ({ '\u0142': 'l', '\u0141': 'L', '\u00f8': 'o', '\u00d8': 'O', '\u0111': 'd', '\u00df': 'ss', '\u00e6': 'ae', '\u0153': 'oe' })[c])
  .replace(/[\u2018\u2019]/g, "'").replace(/(\d) ?\u2013 ?(?=\d)/g, '$1 to ').replace(/\u2212/g, '-').replace(/([\u20ac\u00a3])(\d[\d.,]*\d|\d)/g, (_, c, n) => n + (c === '\u20ac' ? ' euro' : ' pound') + (n === '1' ? '' : 's'))
  .replace(UNIT, (_, n, u) => n + ' ' + (n === '1' ? UNITS[u].replace(/^(\w+?)s\b/, '$1') : UNITS[u])).replace(/\b(?:II|III|IV|VI|VII|VIII|IX|XI|XII)\b/g, (r) => ROMAN[r])
  .replace(/@/g, ' at ').replace(/([a-z\d])\.(?=(?:com|org|net|io|gov|edu|exe|pdf|txt|docx?|xlsx?|jpg|png|zip)\b)/gi, '$1 dot ').replace(/&/g, ' and ').replace(/\+/g, ' plus ').replace(/=/g, ' equals ').replace(/~ ?(?=\d)/g, 'about ').replace(/#(?=\d)/g, 'number ').replace(/(^|\s)-(?=\d)/g, '$1minus ')
  .replace(/["\u201c\u201d]/g, '').replace(/[()[\]{}<>]/g, ', ').replace(/[/\\|_^~]/g, ' ').replace(/(^|[^A-Za-z])'+/g, '$1').replace(/'+(?![A-Za-z])/g, '').replace(/\s[-\u2013\u2014]+(?=\s)/g, ',');
const tidy = (s) => s.replace(/%/g, ' percent').replace(/\s+/g, ' ').replace(/ (?=[,.;:!?])/g, '').replace(/([,.;:!?]),+/g, '$1').replace(/,+(?=[.;:!?])/g, '').replace(/^[\s,;:-]+/, '').replace(/[\s,]+$/, '');
module.exports = { createSounds, lookup, signs, tidy };
