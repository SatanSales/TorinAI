// The benchmark: how well and how fast TorinAI does five kinds of real work, so that a change can be kept or thrown away on numbers.
//   node test/eval/openjarvis-bench.js [--live] [--only A,B,D] [--out result.json]
// A several steps in one sentence, B questions about documents, D the same work a second time. Without --live everything is worked out by code and comes
// out the same each time. --live adds the real model on this PC (127.0.0.1 only; nothing goes online). C and E need real windows: openjarvis-window.js.
const fs = require('fs'), C = require('./cases'), P = require('./papers'), R = require('./rig'), { createTools } = require('../../src/tools');
const has = (x) => process.argv.includes(x), val = (x) => (has(x) ? process.argv[process.argv.indexOf(x) + 1] : ''), live = has('--live'), only = (val('--only') || 'A,B,D').split(',');
const mid = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; }, pct = (n, of) => Math.round(1000 * n / of) / 10, sum = (l) => l.reduce((a, b) => a + b, 0), round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

// ---- A ----
async function A(plan) {
  const out = {}, typed = true, wrong = [];
  for (const [name, set] of [['dev', C.DEV], ['held', C.HELD]]) {
    let ok = 0, steps = 0, all = 0; const ms = [];
    for (const [text, want, o = {}] of set) {
      const pc = R.pc(), at = performance.now(); let r = null; try { r = await pc.opener.voice(text, { typed, plan }); } catch (e) { r = { say: 'CRASH ' + e.message }; } ms.push(performance.now() - at);
      const w = want.map(R.host), good = JSON.stringify(pc.ran) === JSON.stringify(w) && (!o.rest || !!(r && r.rest)); ok += good; all += w.length; let i = 0; for (const x of pc.ran) { const k = w.indexOf(x, i); if (k >= 0) { steps++; i = k + 1; } }
      if (!good) wrong.push({ set: name, text, ran: pc.ran, rest: !!(r && r.rest) });
    }
    out[name] = { whole: ok + ' of ' + set.length, wholePct: pct(ok, set.length), stepsPct: pct(steps, all), msMid: round(mid(ms)) };
  }
  let quiet = 0; for (const t of C.QUIET) { const pc = R.pc(); await pc.opener.voice(t, { typed, plan }); if (!pc.ran.length) quiet++; else wrong.push({ set: 'quiet', text: t, ran: pc.ran }); }
  let broken = 0; for (const b of C.BROKEN) { const pc = R.pc(); if (b.fails) pc.fail(b.fails); const r = await pc.opener.voice(b.text, { typed, plan }), say = (r && r.say) || '', told = b.honest ? /could not|did not/i.test(say) && b.names.test(say.slice(say.search(/could not|did not/i) - 30)) && !new RegExp('opening[^.]*' + b.fails, 'i').test(say) : /could not find[^.]*/i.test(say) && b.names.test(say); if (JSON.stringify(pc.ran) === JSON.stringify(b.want) && told) broken++; else wrong.push({ set: 'broken', text: b.text, ran: pc.ran, say }); }
  return { ...out, quiet: quiet + ' of ' + C.QUIET.length, broken: broken + ' of ' + C.BROKEN.length, wrong };
}

// ---- B: what the tool "documents" hands to the AI for a question ----
const bodyOf = (text) => text.split(/\n\n(?=Document \d+ ")/).map((x) => { const m = /^Document (\d+) "([^"]+)"[^\n]*:\n([\s\S]*)$/.exec(x); return m && { name: m[2], text: m[3] }; }).filter(Boolean);
async function B() {
  const docs = P.DOCS.map((d) => ({ name: d.name, path: d.name })), tools = createTools({ words: async (d) => P.DOCS.find((x) => x.name === d.path).text }), signal = new AbortController().signal, ms = [], kinds = {}, wrong = []; let letters = 0;
  for (const q of P.QUESTIONS) {
    const at = performance.now(), r = await tools.documents.run({ find: q.q }, { task: { docs }, signal }); ms.push(performance.now() - at); letters += r.text.length;
    const hit = bodyOf(r.text).some((p) => p.name === q.doc && p.text.includes(q.a)), k = (kinds[q.kind] = kinds[q.kind] || { ok: 0, of: 0 }); k.of++; k.ok += hit; if (!hit) wrong.push(q.q);
  }
  const ok = sum(Object.values(kinds).map((k) => k.ok)), big = P.DOCS.map((d) => ({ ...d, text: Array(20).fill(d.text).join('\n') })), t2 = createTools({ words: async (d) => big.find((x) => x.name === d.path).text }), slow = [];
  for (const q of P.QUESTIONS.slice(0, 5)) { const at = performance.now(); await t2.documents.run({ find: q.q }, { task: { docs }, signal }); slow.push(performance.now() - at); }
  return { found: ok + ' of ' + P.QUESTIONS.length, foundPct: pct(ok, P.QUESTIONS.length), kinds: Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, v.ok + ' of ' + v.of])), lettersPerQuestion: Math.round(letters / P.QUESTIONS.length), msMid: round(mid(ms)), msMidTwoMillionLetters: round(mid(slow)), wrong };
}
// the whole way with the real model: the right answer, with a quote that stands in the right document
async function Blive() {
  const l = R.local(), pick = P.QUESTIONS.filter((_q, i) => i % 2 === 0), rows = [];
  for (const q of pick) { const t = R.tasks({ turn: (x) => l.chat.step(x), world: { docs: P.DOCS } }), r = await t.run(q.q + ' Answer from my documents and quote the sentence.', false), rep = r.task.report, n = P.DOCS.findIndex((d) => d.name === q.doc) + 1, key = q.a.match(/[A-Z]{2}-\d+|\d+:\d+|\d+|[A-Z][\w]+(?: [A-Z][\w]+)?/); rows.push({ q: q.q, right: r.text.toLowerCase().includes((key ? key[0] : q.a).toLowerCase()), cited: !!(rep && rep.quotes.some((x) => x.ok) && new RegExp('\\[D0?' + n + '\\b|"D' + n + '"').test(r.text + JSON.stringify(rep.pages))), ms: r.ms, tokens: r.tokens, state: r.state }); }
  return { right: rows.filter((r) => r.right).length + ' of ' + rows.length, cited: rows.filter((r) => r.cited).length + ' of ' + rows.length, msMid: mid(rows.map((r) => r.ms)), rows };
}

// ---- D: the same task again. The pretend AI asks for one tool after the other, as a real one does, and builds its answer only from the results ----
const DOCS = P.DOCS.filter((d) => /Cedar|Fir|car\.txt|Oslo/.test(d.name)), world = () => ({ docs: DOCS.map((d) => ({ ...d })), chats: [['Painting the fence', 'I have decided: the garden fence will be moss green.', 'Moss green suits a garden.']], memory: ['My sister Mara has her birthday on June 14.'], calendar: 'Thursday, March 12, 2026\n  14:30 to 15:30: Dentist, Mill Street' });
const FLOWS = [
  { name: 'documents and a date', goal: 'Look up the deposit for Cedar Street and count the days until 2026-07-04.', calls: [['documents', { find: 'deposit Cedar Street' }], ['clock', { until: '2026-07-04' }]], need: ['1050', '116'] },
  { name: 'three sums', goal: 'Work out 84.5 * 1.18, then 4831 * 277, then sqrt(1764).', calls: [['calculator', { sum: '84.5 * 1.18' }], ['calculator', { sum: '4831 * 277' }], ['calculator', { sum: 'sqrt(1764)' }]], need: ['99.71', '1338187', '42'] },
  { name: 'chat, memory, calendar', goal: 'Which colour did I choose for the fence, when is the birthday of my sister, and what is in my calendar this week?', calls: [['chats', { words: 'fence colour' }], ['memory', { words: 'sister birthday' }], ['calendar', {}]], need: ['moss green', 'June 14', 'Dentist'] },
  { name: 'a sum with numbers from a document', goal: 'How much are the deposits for Cedar Street and Fir Street together?', calls: [['documents', { find: 'deposit Cedar Street' }], ['documents', { find: 'deposit Fir Street' }], ['calculator', { sum: '1050 + 1275' }]], need: ['2325'] },
  { name: 'five steps', goal: 'From my documents: the deposit for Fir Street, the gate for Oslo, the monthly price of the car insurance; then 12 * 31 and the date in 45 days.', calls: [['documents', { find: 'deposit Fir Street' }], ['documents', { find: 'flight Oslo gate' }], ['documents', { find: 'car insurance costs a month' }], ['calculator', { sum: '12 * 31' }], ['clock', { add_days: 45 }]], need: ['1275', 'gate B4', '31 dollars', '372', 'Friday'] },
];
const size = (x) => Math.ceil((x.system.length + JSON.stringify(x.turns).length + JSON.stringify(x.tools).length) / 4);
const pretend = (f, seen) => async (x) => {
  const did = x.turns.flatMap((t) => (t.role === 'model' ? t.calls : [])).filter((c) => c.name !== 'set_plan').map((c) => c.name + JSON.stringify(c.args)), left = f.calls.filter(([n, a]) => !did.includes(n + JSON.stringify(a))), planned = x.turns.some((t) => t.role === 'model' && t.calls.some((c) => c.name === 'set_plan')); seen.push(size(x));
  const id = () => 'c' + Math.random().toString(36).slice(2), calls = !planned ? [{ id: id(), name: 'set_plan', args: { steps: f.calls.map(([n]) => 'Use ' + n) } }] : left.length ? [{ id: id(), name: left[0][0], args: left[0][1] }] : [], text = calls.length ? '' : 'Result: ' + x.turns.filter((t) => t.role === 'tools').flatMap((t) => t.results.map((r) => r.text)).join('\n');
  return { ok: true, requests: 1, tokens: size(x) + 40, text, calls, raw: { role: 'assistant', content: text }, by: 'local|pretend' };
};
async function D() {
  const rows = [];
  for (const f of FLOWS) { const one = []; let two = []; const w = world(), t = R.tasks({ world: w, turn: (x) => pretend(f, two)(x) }), a = await t.run(f.goal); one.push(...two); two.length = 0; const b = await t.run(f.goal), right = (r) => r.state === 'done' && f.need.every((n) => r.text.includes(n)); rows.push({ name: f.name, first: { requests: a.requests, tokens: sum(one), right: right(a), asked: a.asked, steps: a.steps.length }, again: { requests: b.requests, tokens: sum(two), right: right(b), asked: b.asked, steps: b.steps.length } }); }
  // the same words, but the document says something else now: the second answer has to follow the document
  const f = FLOWS[0], w = world(), t = R.tasks({ world: w, turn: pretend(f, []) }); await t.run(f.goal); const c = w.docs.find((d) => /Cedar/.test(d.name)); c.text = c.text.replace('is 1050 dollars', 'is 1111 dollars'); const r = await t.run(f.goal);
  const tot = (k, x) => sum(rows.map((y) => y[k][x])); return { requests: { first: tot('first', 'requests'), again: tot('again', 'requests') }, tokens: { first: tot('first', 'tokens'), again: tot('again', 'tokens') }, right: { first: rows.filter((x) => x.first.right).length + ' of ' + rows.length, again: rows.filter((x) => x.again.right).length + ' of ' + rows.length }, questionsToThePerson: { first: tot('first', 'asked'), again: tot('again', 'asked') }, followsAChangedDocument: r.text.includes('1111') && !r.text.includes('1050'), rows };
}
async function Dlive() {
  const l = R.local(), rows = []; await l.chat.step({ system: 'Say hi.', turns: [{ role: 'user', text: 'hi' }], tools: [], signal: new AbortController().signal }); // the model is loaded before anything is timed
  for (const f of FLOWS) { const t = R.tasks({ world: world(), turn: (x) => l.chat.step(x) }), show = (r) => ({ ms: r.ms, requests: r.requests, tokens: r.tokens, right: r.state === 'done' && f.need.every((n) => r.text.replace(/(\d),(?=\d{3})/g, '$1').toLowerCase().includes(n.toLowerCase())), steps: r.steps.join(' '), state: r.state, note: r.note, args: r.args.join(' '), text: r.text.slice(0, 300) }); rows.push({ name: f.name, runs: [show(await t.run(f.goal)), show(await t.run(f.goal)), show(await t.run(f.goal)), show(await t.run(f.goal)), show(await t.run(f.goal))] }); }
  const again = rows.flatMap((r) => r.runs.slice(1)), first = rows.map((r) => r.runs[0]), avg = (x, k) => Math.round(sum(x.map((r) => r[k])) / x.length); return { first: { ms: avg(first, 'ms'), tokens: avg(first, 'tokens'), requests: round(sum(first.map((r) => r.requests)) / first.length), right: first.filter((r) => r.right).length + ' of ' + first.length }, again: { ms: avg(again, 'ms'), tokens: avg(again, 'tokens'), requests: round(sum(again.map((r) => r.requests)) / again.length), right: again.filter((r) => r.right).length + ' of ' + again.length }, rows };
}
(async () => {
  const out = { at: new Date().toISOString(), live: live ? R.MODEL : '' };
  if (only.includes('A')) { out.A = await A(null); if (live) { const l = R.local(); out.Alive = await A(l.plan); out.Alive.requests = l.seen.length; out.Alive.tokens = sum(l.seen.map((x) => x.in + x.out)); } }
  if (only.includes('B')) { out.B = await B(); if (live) out.Blive = await Blive(); }
  if (only.includes('D')) { out.D = await D(); if (live) out.Dlive = await Dlive(); }
  if (val('--out')) fs.writeFileSync(val('--out'), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, (k, v) => (['rows'].includes(k) ? undefined : v), 1)); process.exit(0);
})();
