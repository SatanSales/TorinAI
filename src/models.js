// What TorinAI knows about a model: how much it can hold at once, whether it can use tools and see pictures, and what it costs. The facts come
// from the service's own model list, and from what really happened (a refusal, an answer). Nothing is guessed: what is not known stays unknown.
const { okModel, byId } = require('./providers');
const DAY = 864e5, MOST = 80;
const size = (v) => (Number.isInteger(+v) && +v >= 1000 && +v <= 5e7 ? +v : 0), price = (v) => (v !== '' && v != null && Number.isFinite(+v) && +v >= 0 && +v < 10000 ? +v : undefined), has = (l, x) => (Array.isArray(l) ? l.includes(x) : undefined);
// one entry of a list becomes: c tokens it can hold, t tools, p pictures, i and o dollars for a million tokens in and out
function facts(id, m) {
  const f = {}, own = Array.isArray(m.providers) ? m.providers.filter((x) => x && x.status !== 'error') : null, put = (k, v) => { if (v !== undefined && v !== 0 || ((k === 'i' || k === 'o') && v === 0)) f[k] = v; };
  put('c', size(m.inputTokenLimit || m.context_length || m.context_window || m.max_context_length || m.max_input_tokens || (own && Math.max(0, ...own.map((x) => +x.context_length || 0)))));
  const c = m.capabilities || {}, yes = (v) => (typeof v === 'boolean' ? v : v && typeof v.supported === 'boolean' ? v.supported : undefined);
  const tools = [has(m.supported_parameters, 'tools'), yes(c.function_calling), yes(m.supports_tools), has(m.features, 'tools'), own && own.length ? own.some((x) => x.supports_tools) : undefined].find((x) => x !== undefined); if (tools !== undefined) f.t = tools;
  const see = [has((m.architecture || {}).input_modalities, 'image'), yes(c.vision), yes(c.image_input), yes(m.supports_image_input), has(m.features, 'vision')].find((x) => x !== undefined); if (see !== undefined) f.p = see;
  const cost = m.pricing || {}, each = (byId(id) || {}).priced; // dollars for how many tokens the service names, if it names them at all
  if (each) { const i = price(cost.prompt ?? cost.input), o = price(cost.completion ?? cost.output); if (i !== undefined && o !== undefined) { f.i = i * 1e6 / each; f.o = o * 1e6 / each; } }
  return f;
}
const clean = (v) => (v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k, x]) => { const [id, ...m] = k.split('|'); return byId(id) && okModel(m.join('|')) && x && typeof x === 'object'; }).slice(-MOST).map(([k, x]) => [k, { ...(size(x.c) ? { c: size(x.c) } : {}), ...(size(x.l) ? { l: size(x.l), la: +x.la || 0 } : {}), ...(typeof x.t === 'boolean' ? { t: x.t } : {}), ...(typeof x.p === 'boolean' ? { p: x.p } : {}), ...(price(x.i) !== undefined && price(x.o) !== undefined ? { i: price(x.i), o: price(x.o) } : {}), ...(x.nt ? { nt: +x.nt || 0 } : {}), ...(x.np ? { np: +x.np || 0 } : {}), ...(x.ne ? { ne: +x.ne || 0 } : {}) }])) : undefined);

function createModels({ store, now = Date.now }) {
  const lists = new Map(), key = (id, m) => id + '|' + m, saved = () => store.get().known || {};
  const put = (id, m, patch) => { if (!byId(id) || !okModel(m)) return; const all = { ...saved() }, k = key(id, m), next = { ...all[k], ...patch }; if (JSON.stringify(next) === JSON.stringify(all[k])) return; delete all[k]; all[k] = next; store.set({ known: all }); };
  return {
    // the answer of a service to "which models are there"; only what is in use is written down
    list(id, json, used) { const l = Array.isArray(json) ? json : (json && (json.data || json.models)) || []; const m = new Map(); for (const x of l.slice(0, 3000)) if (x && (x.id || x.name)) m.set(String(x.id || x.name).replace(/^models\//, ''), facts(id, x)); lists.set(id, m); this.keep(id, used); },
    keep(id, m) { const f = lists.has(id) && lists.get(id).get(m); if (f && Object.keys(f).length) put(id, m, f); },
    looked: (id) => lists.has(id),
    // something that happened: { tools, pictures: true or false, effort: false, limit: tokens }. A "no" is believed for a day, a limit for a week, so a mistake does not stay
    saw(id, m, e) { const f = saved()[key(id, m)] || {}; if (e.tools === true && (f.t !== true || f.nt)) put(id, m, { t: true, nt: undefined }); if (e.tools === false) put(id, m, { nt: now() }); if (e.pictures === true && (f.p !== true || f.np)) put(id, m, { p: true, np: undefined }); if (e.pictures === false) put(id, m, { np: now() }); if (e.effort === false) put(id, m, { ne: now() }); if (size(e.limit)) put(id, m, { l: size(e.limit), la: now() }); },
    of(id, m) {
      const f = saved()[key(id, m)] || {}, l = f.l && now() - f.la < 7 * DAY ? f.l : 0, p = byId(id) || {}, free = p.cost === 'free';
      return { size: l && f.c ? Math.min(l, f.c) : l || f.c || p.ctx || 0, tools: f.nt && now() - f.nt < DAY ? false : f.t, pictures: f.np && now() - f.np < DAY ? false : f.p, ...(f.ne && now() - f.ne < DAY ? { effort: false } : {}), in: p.keyless ? 0 : f.i, out: p.keyless ? 0 : f.o, free };
    },
    // how many letters of a conversation go along. About three letters are one token; room for the answer is left free. Free plans count requests,
    // so there more may go along; where every token costs money it stays at the old limit
    room(id, m) { const f = this.of(id, m); return f.size ? Math.max(4000, Math.min((f.size - 9500) * 3, f.free ? 160000 : 60000)) : 60000; },
    // dollars, or null when the service does not tell its price
    cost(id, m, i, o) { const f = this.of(id, m); return f.in === undefined || !(i || o) ? null : (i * f.in + o * f.out) / 1e6; },
  };
}
// "maximum context length is 8192 tokens", "Limit 6000, Requested 9120"
const limitIn = (raw) => { const m = /(?:maximum|max|limit)[^\d]{0,60}?(\d{1,3}(?:,\d{3})+|\d{4,8})/i.exec(String(raw)); return m ? size(m[1].replace(/,/g, '')) : 0; };
module.exports = { createModels, facts, clean, limitIn };
