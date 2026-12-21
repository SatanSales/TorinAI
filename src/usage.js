// What TorinAI itself has used today: answered requests and the token count the service sends back with each answer.
// It cannot see use of the same key elsewhere (another PC or app), and there is no way to ask for the remaining allowance.
// A daily limit is known only if the service names it when it is hit, or if the person types it in Settings. Numbers only, no text.
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' });
const count = (n) => (Number.isInteger(n) && n >= 0 && n < 1e12 ? n : 0);

function createUsage({ store, now = () => new Date() }) {
  const today = () => DAY.format(now()); // the free allowance starts again at midnight Pacific time
  const load = () => {
    const u = store.get().usage || {};
    return u.day === today() ? { ...u } : { day: today(), requests: 0, tokens: 0, spent: false, model: u.model || '', reported: u.reported || 0 };
  };
  const save = (u) => store.set({ usage: u });
  return {
    record({ tokens, model }) {
      const u = load();
      if (u.model !== model) { u.model = model; u.reported = 0; u.spent = false; } // limits differ from one model to another
      u.requests += 1; u.tokens += count(tokens); u.spent = false; save(u);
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
        left: u.spent ? 0 : limit ? Math.max(0, Math.round(((limit - u.requests) / limit) * 100)) : null };
    },
  };
}

// reads a "too many requests" reply: was it the DAILY request limit, and did it say how big that limit is?
function dailyLimit(body) {
  try {
    for (const d of JSON.parse(body).error.details || []) {
      for (const v of d.violations || []) {
        const id = String(v.quotaId || '');
        if (/PerDay/i.test(id) && /Request/i.test(id)) return { daily: true, limit: count(Number(v.quotaValue)) };
      }
    }
  } catch {}
  return { daily: false, limit: 0 };
}

module.exports = { createUsage, dailyLimit };
