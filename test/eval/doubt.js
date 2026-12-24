// The second look (src/doubt.js) through the app's own chat code, with the real model on this PC (Ollama has to run; takes about 6 minutes).
// node test/eval/doubt.js <out.json> [how many chats]. Words in the answer decide what is right; read the answers in <out.json> before trusting the count.
const fs = require('fs'), { createGemini } = require('../../src/gemini'), { FACTS, OPEN } = require('./facts'), MODEL = 'qwen3.5:4b-q4_K_M';
const [, , out, most] = process.argv;
(async () => {
  let extra = 0, last = null, wait = null; const small = [];
  const g = createGemini({ getKey: () => 'local', getService: () => ({ id: 'local', model: MODEL }), emit: (m) => { if (m.state === 'done' || m.state === 'error') { last = m; wait(); } },
    fetchImpl: async (url, init) => { const quiet = /"stream":false/.test(init.body), t = Date.now(), r = await fetch(url, init); if (quiet) { const c = r.clone(); await c.json().then((j) => small.push(j.choices[0].message.content)); extra += Date.now() - t; } return r; } });
  const ask = (text) => { extra = 0; small.length = 0; const done = new Promise((r) => { wait = r; }); const t = Date.now(); g.ask(text); return done.then(() => ({ q: text, text: last.text, error: last.state === 'error', unsure: !!last.unsure, look: [...small], extra, ms: Date.now() - t })); };
  const rows = []; for (const chat of FACTS.slice(0, +most || 1e9)) { g.newChat(); for (const [i, [q, want]] of chat.entries()) { const r = await ask(q); rows.push({ ...r, kind: i ? 'follow-up' : 'first', right: want.test(r.text) }); } }
  for (const q of OPEN.slice(0, +most || 1e9)) { g.newChat(); rows.push({ ...(await ask(q)), kind: 'open' }); }
  fs.writeFileSync(out, JSON.stringify(rows, null, 1)); const f = rows.filter((r) => r.kind !== 'open'), n = (l, x) => l.filter(x).length, bad = f.filter((r) => !r.right), good = f.filter((r) => r.right), open = rows.filter((r) => r.kind === 'open'), ms = f.map((r) => r.extra).sort((a, b) => a - b);
  console.log('errors ' + n(rows, (r) => r.error) + '; right ' + good.length + ' of ' + f.length + '; wrong and marked ' + n(bad, (r) => r.unsure) + ' of ' + bad.length + '; right but marked ' + n(good, (r) => r.unsure) + ' of ' + good.length + '; open messages marked ' + n(open, (r) => r.unsure) + ' of ' + open.length + '; extra time, middle ' + ms[ms.length >> 1] + ' ms, longest ' + ms[ms.length - 1] + ' ms');
})();
