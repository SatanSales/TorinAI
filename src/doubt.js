// The second look: was the model on this PC guessing? Small models say "100% sure" about everything, and the words of a long answer do not show it
// either. But asked once more for the bare answer, on its own and without TorinAI's rules, the probability of the words it writes does. So: is this a
// question for one fact (JUDGE)? Then the bare answer (BARE); a doubt when it was unsure of a word or came to something else than the long answer.
// It only ever says "not sure". It never says "sure", because some wrong answers pass. Limits belong to one model: catalog.js, measured with test/eval/doubt.js.
const JUDGE = 'You sort messages. Say yes only if the last message asks for one definite fact, such as a name, place, date or number, that an encyclopedia or a calculator could settle. A short message that goes on from the one before, such as "And of Spain?" or "When was that?", asks for a fact too. Say no to requests to write, explain, advise, plan or chat. Reply yes or no.';
const BARE = 'Answer with the answer only, a few words at most.';
const OWN = /\b(i|i'm|my|me|mine|we|our|us|you|your|this|these)\b/i; // about the person, TorinAI or something in the chat: no encyclopedia knows it
const worth = (text) => { const t = String(text).trim(); return t.length >= 4 && t.length <= 300 && /\p{L}/u.test(t) && !OWN.test(t); };
const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const words = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/(\d)[,.](?=\d{3}\b)/g, '$1').replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean).map((w) => (NUMBERS.includes(w) ? String(NUMBERS.indexOf(w)) : w));
// none of the words that count in the bare answer stand where the long one gives its result: at its start, for numbers also at its end. Further down it may
// well mention the right name ("Italy won ... against Uruguay")
const NEAR = 200, ends = (bare, long) => { const t = String(long).replace(/[*#]/g, ''); return t.slice(0, NEAR) + (/\d/.test(bare) ? ' ' + t.slice(-NEAR) : ''); };
const differs = (bare, long) => { const has = new Set(words(ends(bare, long))), w = words(bare).filter((x) => x.length > 3 || /\d/.test(x)); return w.length > 0 && !w.some((x) => has.has(x)); };
// the least certain word, 0 to 1; null when the program gave no probabilities
const surest = (tokens) => { const l = (Array.isArray(tokens) ? tokens : []).filter((t) => t && /[\p{L}\p{N}]/u.test(String(t.token)) && Number.isFinite(t.logprob)); return l.length ? Math.min(...l.map((t) => Math.exp(t.logprob))) : null; };
// before: the question and answer just before this one, for "And of Peru?". quick(system, turns, most) asks the model on this PC: { text, tokens } or null
async function doubt({ text, before = [], answer, limit, quick }) {
  if (!limit || !worth(text) || !answer) return false; const turns = before.map((m) => ({ role: m.role, text: m.text.slice(0, 300) }));
  const sort = await quick(JUDGE, [{ role: 'user', text: (turns.length ? 'Before: ' + turns[0].text + '\n' : '') + 'Message: ' + text }], 3); if (!sort || !/^\W*yes\b/i.test(sort.text)) return false;
  const bare = await quick(BARE, [...turns, { role: 'user', text }], 24), sure = bare && surest(bare.tokens); return !!bare && sure !== null && (sure < limit || differs(bare.text, answer));
}
module.exports = { doubt, worth, differs, surest };
