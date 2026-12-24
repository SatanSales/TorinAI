// What the person said, as an ordered list of steps: [{ step: 1, tool: 'open' | 'search' | 'reply', args }]. The model on this PC writes the list and
// is shown nothing but the person's own words: no history, no document, no page. The list is not trusted: a name or a query counts only if every
// word of it was said, and only these three tools exist, so the worst a wrong list can do is open or search something the person mentioned.
const { requested } = require('./opener');
const SYSTEM = `You turn what a person said to a voice assistant into an ordered list of steps, numbered from 1. Tools: "open" opens one app, folder, file or website: args {"name"}. "search" searches the web: args {"query"}. "reply" is anything else, to be answered or talked about: args {"text"}, holding their words. One step for each thing asked, in the order said; never leave one out, also not in the middle. After "open", a later "then X" also means open X. "google X" or "look up X" is search. Use the person's own words. If they only chat or ask a question, give one reply step. If they say not to do something, give no step for it.`;
const one = (tool, key) => ({ type: 'object', properties: { step: { type: 'integer' }, tool: { const: tool }, args: { type: 'object', properties: { [key]: { type: 'string' } }, required: [key] } }, required: ['step', 'tool', 'args'] });
const SCHEMA = Object.freeze({ type: 'object', properties: { steps: { type: 'array', maxItems: 8, items: { anyOf: [one('open', 'name'), one('search', 'query'), one('reply', 'text')] } } }, required: ['steps'] });
const ACTION = /\b(open|launch|start|pull|bring|fire|load|boot|search|google|look|find)\b/i;
const words = (s) => String(s).toLowerCase().split(/[^a-z0-9+]+/).filter(Boolean);

// the list as written by the model, held to what was said: numbered here, and a step that does not fit is marked, not quietly lost
function check(list, text) {
  const said = new Set(words(text)), low = String(text).toLowerCase(), out = [], want = requested(text); // what the sentence itself asks for, whatever the model says
  for (const s of [].concat((list && list.steps) || []).slice(0, 8)) {
    const tool = s && s.tool, value = String((s && s.args && (tool === 'open' ? s.args.name : tool === 'search' ? s.args.query : s.args.text)) || '').trim().slice(0, 200);
    if (!['open', 'search', 'reply'].includes(tool) || !value) continue;
    if (tool === 'reply') { out.push({ tool, args: {} }); continue; }
    const w = words(value); if (!w.length) continue;
    const heard = w.every((x) => said.has(x) || /^(my|the|a|an)$/.test(x));
    const at = low.indexOf(w[0]), not = at >= 0 && /\b(don'?t|do not|never|not|how (do|can|to)|why)\b[^.,!?]{0,30}$/.test(low.slice(0, at));
    if (not) continue;
    if (!want[tool]) { out.push({ tool: 'reply', args: {} }); continue; } // talked about, not asked for
    out.push({ tool: heard ? tool : 'unsaid', args: tool === 'open' ? { name: value } : { query: value } });
  }
  return out.map((s, i) => ({ step: i + 1, ...s }));
}
// ask(system, words, schema, signal) -> the parsed JSON of the model, or null
const createSteps = ({ ask }) => async (text, signal) => {
  if (!ACTION.test(text)) return [{ step: 1, tool: 'reply', args: {} }]; // nothing to do but talk: no need to ask the model
  let r = null; try { r = await ask(SYSTEM, String(text).slice(0, 600), SCHEMA, signal); } catch {}
  return r && Array.isArray(r.steps) && r.steps.length ? check(r, text) : null;
};
module.exports = { createSteps, check, SYSTEM, SCHEMA };
