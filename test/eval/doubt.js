// The second look (src/doubt.js) through the app's own chat code, with the real model on this PC (Ollama has to run; takes about 6 minutes).
// node test/eval/doubt.js <out.json> [1 = the first set, used for tuning; 2 = the second]. A right name counts only in the first 200 letters, a number also in
// the last ones. Still read the answers in <out.json> before trusting the count.
const fs = require('fs'), { createGemini } = require('../../src/gemini'), sets = require('./facts'), MODEL = 'qwen3.5:4b-q4_K_M';
const [, , out, set] = process.argv, FACTS = set === '1' ? sets.FACTS : sets.FACTS2, OPEN = set === '1' ? sets.OPEN : sets.OPEN2;
const says = (re, t) => { t = t.replace(/[*#]/g, ''); return re.test(t.slice(0, 200)) || (/\\[bd]\(?\d|\d{3}/.test(re.source) && re.test(t.slice(-200))); };
(async () => {
  let extra = 0, last = null, wait = null; const small = [];
  const g = createGemini({ getKey: () => 'local', getService: () => ({ id: 'local', model: MODEL }), emit: (m) => { if (m.state === 'done' || m.state === 'error') { last = m; wait(); } },
    fetchImpl: async (url, init) => { const quiet = /"stream":false/.test(init.body), t = Date.now(), r = await fetch(url, init); if (quiet) { const c = r.clone(); await c.json().then((j) => small.push(j.choices[0].message.content)); extra += Date.now() - t; } return r; } });
  const ask = (text) => { extra = 0; small.length = 0; const done = new Promise((r) => { wait = r; }); const t = Date.now(); g.ask(text); return done.then(() => ({ q: text, text: last.text, error: last.state === 'error', unsure: !!last.unsure, look: [...small], extra, ms: Date.now() - t })); };
  const rows = []; for (const chat of FACTS) { g.newChat(); for (const [i, [q, want]] of chat.entries()) { const r = await ask(q); rows.push({ ...r, kind: i ? 'follow-up' : 'first', right: says(want, r.text) }); } }
  for (const chat of OPEN) { g.newChat(); for (const q of chat) rows.push({ ...(await ask(q)), kind: 'open' }); }
  fs.writeFileSync(out, JSON.stringify(rows, null, 1)); const f = rows.filter((r) => r.kind !== 'open'), n = (l, x) => l.filter(x).length, bad = f.filter((r) => !r.right), good = f.filter((r) => r.right), open = rows.filter((r) => r.kind === 'open'), ms = f.map((r) => r.extra).sort((a, b) => a - b);
  console.log('errors ' + n(rows, (r) => r.error) + '; right ' + good.length + ' of ' + f.length + '; wrong and marked ' + n(bad, (r) => r.unsure) + ' of ' + bad.length + '; right but marked ' + n(good, (r) => r.unsure) + ' of ' + good.length + '; open messages marked ' + n(open, (r) => r.unsure) + ' of ' + open.length + '; extra time, middle ' + ms[ms.length >> 1] + ' ms, longest ' + ms[ms.length - 1] + ' ms');
})();
