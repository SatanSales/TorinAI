// What TorinAI itself has used: answered requests and the token count the service sends back with each answer, today and for the last 30 days,
// also for each service. It cannot see use of the same key elsewhere (another PC or app), and there is no way to ask for the remaining allowance.
// A daily limit is known only if the service names it when it is hit, or if the person types it in Settings. Numbers only, no text.
// Money is shown only where the service itself tells its price; otherwise the cost is "not known".
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' });
const count = (n) => (Number.isInteger(n) && n >= 0 && n < 1e12 ? n : 0), money = (n) => (Number.isFinite(n) && n >= 0 && n < 1e6 ? n : 0);
const KEEP = 30;
// one service on one day: r requests, t tokens, c dollars, u requests whose price is not known
const line = (x) => ({ r: count(x.r), t: count(x.t), c: money(x.c), u: count(x.u) }), lines = (v, ok) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([id, x]) => ok(id) && x && typeof x === 'object').map(([id, x]) => [id, line(x)])) : {});

// the model on this PC has no allowance, so its day is the day of this PC's own clock, from midnight to midnight
const dayHere = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const ownDay = (v) => (v && typeof v === 'object' && /^\d{4}-\d\d-\d\d$/.test(v.day) ? { day: v.day, r: count(v.r), t: count(v.t) } : undefined);

function createUsage({ store, now = () => new Date() }) {
  const today = () => DAY.format(now()); // the free allowance starts again at midnight Pacific time
  const load = () => {
    const u = store.get().usage || {}; if (u.day === today()) return { ...u, by: { ...u.by } };
    const past = [...(u.past || []), ...(u.day && u.requests ? [{ day: u.day, by: u.by || {} }] : [])].slice(-KEEP);
    return { day: today(), requests: 0, tokens: 0, spent: false, model: u.model || '', reported: u.reported || 0, by: {}, past, ...(u.here ? { here: u.here } : {}) };
  };
  const here = (u) => { const day = dayHere(now()), o = ownDay(u.here); if (o) return o.day === day ? o : { day, r: 0, t: 0 }; const x = line((u.by || {}).local || {}); return { day, r: x.r, t: x.t }; }; // the first time: what was counted today before this existed
  const save = (u) => store.set({ usage: u });
  return {
    // aside: small work of the model on this PC next to the chat; it counts for this PC only
    record({ tokens, model, service, cost, aside }) {
      const u = load(); if (service === 'local') { const h = here(u); u.here = { day: h.day, r: h.r + 1, t: h.t + count(tokens) }; } if (aside) return save(u);
      if (u.model !== model) { u.model = model; u.reported = 0; u.spent = false; } // limits differ from one model to another
      u.requests += 1; u.tokens += count(tokens); u.spent = false;
      if (service) { const x = line(u.by[service] || {}); x.r++; x.t += count(tokens); if (cost == null) x.u++; else x.c += money(cost); u.by[service] = x; } save(u);
    },
    dayLimitHit({ limit, model }) {
      const u = load();
      if (u.model !== model) { u.model = model; u.reported = 0; }
      if (count(limit)) u.reported = limit;
      u.spent = true; save(u);
    },
    snapshot() {
      const u = load(), mine = count(store.get().myLimit);
      const limit = u.reported || mine;
      return { requests: u.requests, tokens: u.tokens, limit, from: u.reported ? 'reported' : mine ? 'typed' : '', spent: !!u.spent,
        here: (({ r, t }) => ({ requests: r, tokens: t }))(here(u)),
        left: u.spent ? 0 : limit ? Math.max(0, Math.round(((limit - u.requests) / limit) * 100)) : null };
    },
    // for the key section of Settings: each service today and in the last 30 days
    services() { const u = load(), all = {}, add = (by, k) => { for (const [id, x] of Object.entries(by || {})) { const a = all[id] = all[id] || { today: line({}), month: line({}) }; for (const n of ['r', 't', 'c', 'u']) a[k][n] += x[n]; } }; add(u.by, 'today'); for (const d of [...(u.past || []), { by: u.by }]) add(d.by, 'month'); return all; },
  };
}

// when the free allowance of the service that counts in Pacific time starts again, as this PC's clock shows it
function resetTime(now = new Date()) {
  const day = DAY.format(now); let t = Math.ceil(now.getTime() / 900000) * 900000; while (DAY.format(new Date(t)) === day) t += 900000;
  const d = new Date(t); return 'at ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) + (d.toDateString() === now.toDateString() ? ' today' : ' tomorrow');
}
// reads a "too many requests" reply: was it the DAILY request limit, and did it say how big that limit is? minute: it names a limit for a minute
function dailyLimit(body) {
  try {
    for (const d of JSON.parse(body).error.details || []) {
      for (const v of d.violations || []) {
        const id = String(v.quotaId || '');
        if (/PerDay/i.test(id) && /Request/i.test(id)) return { daily: true, limit: count(Number(v.quotaValue)), pacific: true };
      }
    }
  } catch {}
  // the other services say it in words: "on requests per day (RPD): Limit 1000, Used 1000"
  const s = String(body), day = /\b(requests|tokens) per day\b|\b[RT]PD\b|per-day\b/i.exec(s);
  if (day) { const n = /^(requests|RPD)/i.test(day[0]) && /\bLimit:? (\d+)/i.exec(s); return { daily: true, limit: n ? count(Number(n[1])) : 0 }; }
  return { daily: false, limit: 0, ...(/per ?minute|\b[RT]PM\b/i.test(s) ? { minute: true } : {}) };
}

module.exports = { createUsage, dailyLimit, resetTime, lines, ownDay };
