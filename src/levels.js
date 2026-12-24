// The four answer levels: fast, balanced, deep, max. Services with an effort setting of their own get that setting (one request). Every other
// model, also the small ones on this PC, gets the level through the way it is asked: briefly, in steps, checked a second way, or tried several
// times. Those are ordinary messages, so they work with any model. Built-in thinking is left off on this PC: small models can think without end.
const LEVELS = Object.freeze(['fast', 'balanced', 'deep', 'max']);
const levelOf = (v) => (LEVELS.includes(v) ? v : 'balanced');
const HARD = /\bthink (hard|harder|carefully|deeply|it through)\b|\bstep by step\b/i; // asked for in the message itself: at least "deep" for that message
const GREETING = /^(?:(?:hi|hello|hey|yo|hallo|hola|bonjour|ciao|good|morning|afternoon|evening|night|there|torin|torinai|thanks|thank|you|thx|danke|merci|gracias|ok|okay|yes|no|yep|nope|bye|goodbye|cool|great|nice|perfect|so|much|very|a|lot)[\s,.!]*)+$/i; // nothing in it to check
const forText = (level, text) => (HARD.test(String(text).slice(0, 500)) && LEVELS.indexOf(level) < 2 ? 'deep' : level);
const simple = (text) => GREETING.test(String(text).trim());

const BRIEF = ' Answer directly and briefly.', STEPS = ' When the question needs working out, work it out in short, careful steps.', TWICE = ' Before you answer, solve it in two different ways, compare them and correct any mistake. Give only the finished answer.';
const MARK = ' After the answer, add one last line "ANSWER: ..." with only the result in a few words. If there is no single definite result, write "ANSWER: open".';
const system = (level, own) => (level === 'fast' ? BRIEF : own ? (level === 'max' ? TWICE : '') : STEPS);

const LINE = /(?:^|\n)[ \t]*[*_#]*ANSWER[*_]*:[ \t]*([^\n]*)\s*$/i;
const tidy = (t) => String(t).replace(LINE, '').trim() || (LINE.exec(t) || ['', ''])[1].replace(/[*_]/g, '').trim();
const result = (t) => { const m = LINE.exec(String(t).trim()), r = m ? m[1].toLowerCase().replace(/[^\p{L}\p{N}:.,/%-]/gu, '').replace(/[.,]+$/, '') : ''; return r === 'open' || r.length > 80 ? '' : r; };
// two attempts that came to the same result; -1 when none did
const agreed = (l) => { const r = l.map(result); return r.findIndex((x, i) => x && r.indexOf(x, i + 1) > i); };
const REVIEW = {
  check: { system: ' You check an answer before the person sees it. If the question has a definite result, solve it yourself in another way, compare, and use the right result. If not, correct mistakes and add what is missing.', end: 'Now write the finished answer for the person. Do not mention the earlier answer or the checking.' },
  settle: { system: ' You get several answers to one question. Where they disagree, find the mistakes and use the right result. Where nothing is wrong, make one answer from the best parts.', end: 'Now write the one finished answer for the person. Do not mention the other answers or the comparing.' },
};
// the question together with the attempts so far, as one message
const review = (kind, q, l) => 'Question: ' + q + '\n\n' + l.map((x, i) => (kind === 'check' ? 'An answer to check:' : 'Answer ' + (i + 1) + ':') + '\n' + x).join('\n\n') + '\n\n' + REVIEW[kind].end;

module.exports = { LEVELS, MARK, REVIEW, levelOf, forText, simple, system, tidy, result, agreed, review };
