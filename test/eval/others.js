// Scores several-things-in-one-sentence on sentences another writer (a small local model) made up, labelled by hand before the first run.
// node test/eval/others.js [folder of another version of the app] . "last" was scored once and nothing was tuned on it; the two before it were.
const path = require('path'), sets = require('./others.json'), R = require(path.join(path.resolve(process.argv[2] || path.join(__dirname, '..', '..')), 'test', 'eval', 'rig'));
const same = (x) => String(x).replace(/["“”']/g, '').toLowerCase().trim(), host = (x) => same(x === 'reddit' ? 'reddit.com' : R.host(x));
(async () => {
  for (const [name, { pos, neg }] of Object.entries(sets)) {
    let whole = 0, steps = 0, all = 0, wrong = 0, quiet = 0;
    for (const [text, want, rest] of pos) {
      const pc = R.pc(), r = await pc.opener.voice(text, { typed: true }), w = want.map(host), ran = pc.ran.map(same); all += w.length; let i = 0;
      if (JSON.stringify(ran) === JSON.stringify(w) && (rest === 'any' || !!(r && r.rest) === !!rest)) whole++;
      for (const x of ran) { const k = w.indexOf(x, i); if (k >= 0) { steps++; i = k + 1; } else wrong++; }
    }
    for (const t of neg) { const pc = R.pc(); await pc.opener.voice(t, { typed: true }); if (!pc.ran.length) quiet++; }
    console.log(name + ': ' + whole + ' of ' + pos.length + ' sentences whole, ' + steps + ' of ' + all + ' steps, ' + wrong + ' wrong; opened nothing where nothing was asked: ' + quiet + ' of ' + neg.length);
  }
  process.exit(0);
})();
