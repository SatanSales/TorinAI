// The AI services TorinAI can use, each with the person's own key. Fixed addresses, so a key only ever goes to the service it belongs to;
// the one exception is "custom", where the person types the address. Three ways of talking cover all of them: gemini, openai (the
// common format most services copy) and anthropic. These names are shown only in the key section of Settings.
const PROVIDERS = [
  { id: 'gemini', name: 'Google AI Studio (Gemini)', cost: 'free', apart: true, kind: 'gemini', base: 'https://generativelanguage.googleapis.com', page: 'https://aistudio.google.com/apikey', key: /^(AIza[0-9A-Za-z_-]{30,60}|AQ\.[0-9A-Za-z_.-]{20,250})$/, model: 'gemini-flash-latest', prefer: [/^gemini-flash-latest$/, /flash/], voice: 'gemini-flash-latest' },
  { id: 'groq', name: 'Groq', cost: 'free', apart: true, kind: 'openai', base: 'https://api.groq.com/openai/v1', page: 'https://console.groq.com/keys', key: /^gsk_/, prefer: [/gpt-oss-120b/, /versatile/], voice: 'whisper-large-v3-turbo' },
  { id: 'openrouter', name: 'OpenRouter', cost: 'free', priced: 1, kind: 'openai', base: 'https://openrouter.ai/api/v1', check: 'https://openrouter.ai/api/v1/key', page: 'https://openrouter.ai/settings/keys', key: /^sk-or-/, model: 'openrouter/free', prefer: [/^openrouter\/free$/, /:free$/] },
  { id: 'nvidia', name: 'NVIDIA', cost: 'free', kind: 'openai', base: 'https://integrate.api.nvidia.com/v1', checkByAsking: true, page: 'https://build.nvidia.com', key: /^nvapi-/, prefer: [/nemotron.*super/, /nemotron.*ultra/, /nemotron/] },
  { id: 'cohere', name: 'Cohere', cost: 'free', kind: 'openai', base: 'https://api.cohere.ai/compatibility/v1', check: 'https://api.cohere.com/v1/models?page_size=1', list: 'https://api.cohere.com/v1/models?endpoint=chat&page_size=200', page: 'https://dashboard.cohere.com/api-keys', key: null, prefer: [/^command-a/, /^command/] },
  { id: 'huggingface', name: 'Hugging Face', cost: 'free', kind: 'openai', base: 'https://router.huggingface.co/v1', check: 'https://huggingface.co/api/whoami-v2', page: 'https://huggingface.co/settings/tokens', key: /^hf_/, prefer: [/gpt-oss-120b$/, /gpt-oss/] },
  { id: 'openai', name: 'OpenAI (ChatGPT)', cost: 'paid', kind: 'openai', base: 'https://api.openai.com/v1', page: 'https://platform.openai.com/api-keys', key: /^sk-(proj|svcacct|admin)-|^sk-.*T3BlbkFJ/, prefer: [/^gpt-[\d.]+-mini$/, /^gpt-[\d.]+$/, /^gpt-/], voice: 'gpt-transcribe' },
  { id: 'anthropic', name: 'Anthropic (Claude)', cost: 'paid', kind: 'anthropic', base: 'https://api.anthropic.com/v1', list: 'https://api.anthropic.com/v1/models?limit=100', page: 'https://console.anthropic.com/settings/keys', key: /^sk-ant-/, prefer: [/haiku/, /sonnet/] },
  { id: 'xai', name: 'xAI (Grok)', cost: 'paid', kind: 'openai', base: 'https://api.x.ai/v1', page: 'https://console.x.ai', key: /^xai-/, prefer: [/^grok.*(fast|mini)/, /^grok/] },
  { id: 'deepseek', name: 'DeepSeek', cost: 'paid', kind: 'openai', base: 'https://api.deepseek.com', page: 'https://platform.deepseek.com/api_keys', key: /^sk-[0-9a-f]{32}$/, prefer: [/flash|chat/] },
  { id: 'mistral', name: 'Mistral', cost: 'paid', kind: 'openai', base: 'https://api.mistral.ai/v1', page: 'https://console.mistral.ai/api-keys', key: null, prefer: [/^mistral-small-latest$/, /^mistral-(small|medium)/] },
  { id: 'cerebras', name: 'Cerebras', cost: 'paid', kind: 'openai', base: 'https://api.cerebras.ai/v1', page: 'https://cloud.cerebras.ai', key: /^csk-/, prefer: [/gpt-oss-120b/] },
  { id: 'perplexity', name: 'Perplexity', cost: 'paid', kind: 'openai', base: 'https://api.perplexity.ai', check: 'https://api.perplexity.ai/v1/models', list: 'https://api.perplexity.ai/v1/models', page: 'https://console.perplexity.ai', key: /^pplx-/, model: 'sonar', prefer: [/^sonar$/] },
  { id: 'together', name: 'Together', cost: 'paid', priced: 1e6, kind: 'openai', base: 'https://api.together.xyz/v1', page: 'https://api.together.ai/settings/api-keys', key: /^tgp_/, prefer: [/gpt-oss-120b/, /turbo/i] },
  { id: 'fireworks', name: 'Fireworks', cost: 'paid', kind: 'openai', base: 'https://api.fireworks.ai/inference/v1', page: 'https://app.fireworks.ai/settings/users/api-keys', key: /^fw_/, prefer: [/gpt-oss-120b/, /kimi|glm|deepseek/] },
  // a program on this PC: no key, a fixed address that only this PC can reach; ctx is the context the setup steps ask for
  { id: 'local', name: 'This PC (Ollama)', cost: 'free', kind: 'openai', base: 'http://127.0.0.1:11434/v1', page: 'https://ollama.com/download/windows', key: null, keyless: true, ctx: 16384, prefer: [] },
  { id: 'custom', name: 'Another service (type its address)', cost: '', kind: 'openai', base: '', page: '', key: null, prefer: [] },
];
// the one service that is not an AI: a wider web search for tasks, only when the person adds a key of their own
const SEARCH = Object.freeze({ id: 'search', name: 'Tavily (web search)', key: /^tvly-[\w-]{10,200}$/, url: 'https://api.tavily.com/search', check: 'https://api.tavily.com/usage', page: 'https://app.tavily.com/home', auth: (key) => ({ authorization: 'Bearer ' + key }) });
const byId = (id) => PROVIDERS.find((p) => p.id === id) || null;
const MODEL_RE = /^[A-Za-z0-9@][A-Za-z0-9@._:/~-]{1,119}$/;
const okModel = (m) => typeof m === 'string' && MODEL_RE.test(m) && !m.includes('..');

// which service a key belongs to, from the way it starts; null when several services use keys that look like this
const detect = (key) => (PROVIDERS.find((p) => p.key && p.key.test(key)) || {}).id || null;

// a pasted key often brings along quotes, "Bearer", NAME= or invisible letters
const bare = (t) => t.trim().replace(/^(['"`])(.*)\1$/, '$2').trim();
const tidyKey = (t) => bare(bare(bare(String(t || '').replace(/[\u200b-\u200d\u2060\ufeff]/g, '')).replace(/^(?:export\s+)?[A-Z][A-Z0-9_]{2,60}\s*=\s*(?=\S)/, '')).replace(/^bearer\s+/i, ''));

// an address typed by the person: https only (plain http just for this PC, for local AI programs)
function cleanUrl(text) {
  let u; try { u = new URL(String(text || '').trim()); } catch { return ''; }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  if (u.username || u.password || u.search || u.hash || !(u.protocol === 'https:' || (u.protocol === 'http:' && local))) return '';
  return (u.origin + u.pathname).replace(/\/+$/, '').replace(/\/chat\/completions$/, '').slice(0, 300);
}

// lists also hold voice, picture and search models; leave those out and choose a sensible one
const NOT_CHAT = /embed|whisper|tts|audio|realtime|image|moderation|guard|safety|rerank|transcri|dall-e|sora|video|veo|imagen|lyria|ocr|translate|detector|parse|robotics|computer-use|aqa|clip|reward|starcoder|codex|instruct-\d{4}|davinci|babbage/i;
function readModels(j) {
  const list = Array.isArray(j) ? j : (j && (j.data || j.models)) || [];
  return list.filter((m) => m && (!m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent')))
    .map((m) => ({ id: String(m.id || m.name || '').replace(/^models\//, ''), at: Number(m.created) || 0 }))
    .filter((m) => okModel(m.id) && !NOT_CHAT.test(m.id)).sort((a, b) => b.at - a.at).map((m) => m.id).slice(0, 500);
}
// which of the person's services can write down speech: the one in use if it can, then free ones, then paid ones
function voiceService(ids, current) {
  const can = PROVIDERS.filter((p) => p.voice && ids.includes(p.id));
  return can.find((p) => p.id === current) || can.find((p) => p.cost === 'free') || can[0] || null;
}
// another saved service to offer when one cannot answer: free ones first
const backupFor = (ids, tried) => { const left = PROVIDERS.filter((p) => ids.includes(p.id) && !tried.includes(p.id)); return left.find((p) => p.cost === 'free') || left[0] || null; };
function pickModel(p, ids) {
  for (const re of p.prefer) { const hit = ids.find((m) => re.test(m)); if (hit) return hit; }
  return p.model || ids[0] || '';
}

// other models of the same free service, for when the chosen one is overloaded, silent or closed to this key. A "latest" name is the newest model
// under another name, so the newest is left out then. Paid services keep the model the person chose: another one could cost more
function spareModels(p, ids, used) {
  if (p.cost !== 'free' || p.keyless) return [];
  const v = (m) => Number((/-(\d+(?:\.\d+)?)-/.exec(m) || [0, 0])[1]), newest = (re) => ids.filter((m) => re.test(m)).sort((a, b) => v(b) - v(a)); let l;
  if (p.kind === 'gemini') { const full = newest(/^gemini-[\d.]+-flash$/), lite = [...ids.filter((m) => m === 'gemini-flash-lite-latest'), ...newest(/^gemini-[\d.]+-flash-lite$/)]; if (/latest$/.test(used)) full.shift(); l = []; for (let i = 0; i < Math.max(full.length, lite.length); i++) l.push(full[i], lite[i]); }
  else l = p.prefer.flatMap((re) => ids.filter((m) => re.test(m)));
  return [...new Set(l)].filter((m) => m && m !== used).slice(0, 4);
}

// which value a service's own setting gets, or null where there is no setting that is known to work
const CLAUDE = /^claude-(?:(?:fable|mythos)-|(?:opus|sonnet|haiku)-5|opus-4-[5-8]|sonnet-4-6)/, OPENAI = /(?:^|\/)(?:gpt-oss|gpt-[5-9]|o[1-9])(?![a-z])/;
function effortOf(p, model, level) {
  const i = ['fast', 'balanced', 'deep', 'max'].indexOf(level); if (i < 0) return null;
  if (p.kind === 'gemini') return /^gemma/.test(model) ? null : ['low', 'low', 'medium', 'high'][i];
  if (p.kind === 'anthropic') return CLAUDE.test(model) ? ['low', 'medium', 'high', /^claude-opus-4-5/.test(model) ? 'high' : /-4-6/.test(model) ? 'max' : 'xhigh'][i] : null;
  return OPENAI.test(model) ? ['low', 'medium', 'high', 'high'][i] : null;
}

// ---- the three ways of asking. The conversation is kept in one shape and translated here ----
const textOf = (m) => m.parts.map((p) => p.text || '').filter(Boolean).join('\n');
const authOf = (p, key) => (p.kind === 'gemini' ? { 'x-goog-api-key': key } : p.kind === 'anthropic' ? { 'x-api-key': key, 'anthropic-version': '2023-06-01' } : { authorization: 'Bearer ' + key });
// these models write short progress updates while they work (thinking they do anyway, so asking for the updates costs nothing extra)
const UPDATES = /^claude-(fable-5|mythos-5-[1-9]|(opus|sonnet)-5-[5-9])/, UPDATES_BETA = 'thinking-display-updates-2026-08-18';
// effort: the value of the service's own setting (levels.js); without one nothing about it is sent, except that thinking is off on this PC
function question(p, base, { model, system, history, plain, effort }) {
  const deep = !plain && ['medium', 'high', 'xhigh', 'max'].indexOf(effort); // thinking counts as part of the answer, so more of it needs more room
  if (p.kind === 'gemini') return { url: `${base}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
    body: { systemInstruction: { parts: [{ text: system }] }, contents: history, generationConfig: { maxOutputTokens: deep > 0 ? 32768 : deep === 0 ? 16384 : 8192, thinkingConfig: plain || (model.includes('lite') && !(deep >= 0)) ? undefined : { thinkingLevel: effort || 'low' } } } };
  const updates = p.kind === 'anthropic' && !plain && UPDATES.test(model);
  if (p.kind === 'anthropic') return { url: base + '/messages', headers: updates ? { 'anthropic-beta': UPDATES_BETA } : {}, body: { model, system, max_tokens: deep > 1 ? 64000 : deep === 1 ? 32000 : deep === 0 ? 16000 : 8192, stream: true, ...(effort && !plain ? { output_config: { effort } } : {}), ...(updates ? { thinking: { type: 'adaptive', display: 'updates' } } : {}),
    messages: history.map((m) => ({ role: m.role === 'model' ? 'assistant' : 'user', content: m.parts.map((x) => (x.inlineData ? { type: 'image', source: { type: 'base64', media_type: x.inlineData.mimeType, data: x.inlineData.data } } : { type: 'text', text: x.text })) })) } };
  const messages = [{ role: 'system', content: system }, ...history.map((m) => ({ role: m.role === 'model' ? 'assistant' : 'user',
    content: m.parts.some((x) => x.inlineData) ? m.parts.map((x) => (x.inlineData ? { type: 'image_url', image_url: { url: `data:${x.inlineData.mimeType};base64,${x.inlineData.data}` } } : { type: 'text', text: x.text })) : textOf(m) }))];
  // on this PC long thinking is off, so that the first words come soon; the answer levels do the work there instead
  return { url: base + '/chat/completions', body: { model, messages, stream: true, ...(plain ? {} : { stream_options: { include_usage: true }, ...(effort ? (p.id === 'openrouter' ? { reasoning: { effort } } : { reasoning_effort: effort }) : p.keyless ? { reasoning_effort: 'none' } : {}) }) } };
}
// the tokens that went in and came out, and the price where the service says it itself; only what is really there
function spent(p, j) {
  const n = (v) => (Number.isInteger(v) && v >= 0 ? v : undefined), u = (p.kind === 'gemini' ? j.usageMetadata : j.usage) || {}, r = p.kind === 'gemini' ? { in: n(u.promptTokenCount), out: u.candidatesTokenCount === undefined && u.thoughtsTokenCount === undefined ? undefined : (n(u.candidatesTokenCount) || 0) + (n(u.thoughtsTokenCount) || 0) } : p.kind === 'anthropic' ? { in: n(u.input_tokens), out: n(u.output_tokens) } : { in: n(u.prompt_tokens), out: n(u.completion_tokens), paid: p.id === 'openrouter' && Number.isFinite(u.cost) && u.cost >= 0 ? u.cost : undefined };
  for (const k of Object.keys(r)) if (r[k] === undefined) delete r[k]; return r;
}
// one piece of a streamed reply -> { text, update, block, finish, blocked, tokens, failed }. With display "updates" the reasoning comes back empty,
// so every thinking block that has text is a progress update
function piece(p, j) {
  const n = (v) => (Number.isInteger(v) ? v : undefined);
  if (j.error || j.type === 'error') return { failed: true };
  if (p.kind === 'gemini') {
    const c = (j.candidates && j.candidates[0]) || {};
    return { text: ((c.content && c.content.parts) || []).filter((x) => typeof x.text === 'string' && !x.thought).map((x) => x.text).join(''), finish: c.finishReason, blocked: j.promptFeedback && j.promptFeedback.blockReason, tokens: n(j.usageMetadata && j.usageMetadata.totalTokenCount), ...spent(p, j) };
  }
  if (p.kind === 'anthropic') {
    if (j.type === 'message_start') return { inTokens: n(j.message && j.message.usage && j.message.usage.input_tokens), ...spent(p, j.message || {}) };
    if (j.type === 'message_delta') return { outTokens: n(j.usage && j.usage.output_tokens), out: n(j.usage && j.usage.output_tokens), finish: { max_tokens: 'MAX_TOKENS', refusal: 'SAFETY' }[j.delta && j.delta.stop_reason] };
    if (j.type === 'content_block_delta' && j.delta && j.delta.type === 'thinking_delta') return { update: String(j.delta.thinking || ''), block: n(j.index) || 0 };
    return { text: j.type === 'content_block_delta' && j.delta && j.delta.type === 'text_delta' ? String(j.delta.text) : '' };
  }
  const c = (j.choices && j.choices[0]) || {}, said = c.delta && c.delta.content;
  return { text: typeof said === 'string' ? said : Array.isArray(said) ? said.filter((x) => x && x.type === 'text').map((x) => x.text).join('') : '', finish: { length: 'MAX_TOKENS', content_filter: 'SAFETY' }[c.finish_reason], tokens: n(j.usage && j.usage.total_tokens), ...spent(p, j) };
}

// ---- tasks (engine.js): the same three ways, with a list of tools, and the answer in one piece. A task is kept as neutral turns:
// { role: 'user', text } | { role: 'model', text, calls: [{ id, name, args }], raw, by } | { role: 'tools', results: [{ id, name, text, bad }] }
// "raw" is the service's own message. It goes back unchanged, because some services sign their thinking and refuse a changed one.
function toolQuestion(p, base, { model, system, turns, tools, plain }) {
  if (p.kind === 'gemini') return { url: `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`, body: { systemInstruction: { parts: [{ text: system }] },
    contents: turns.map((t) => (t.role === 'user' ? { role: 'user', parts: [{ text: t.text }] } : t.role === 'model' ? t.raw : { role: 'user', parts: t.results.map((r) => ({ functionResponse: { ...(r.own ? { id: r.id } : {}), name: r.name, response: r.bad ? { error: r.text } : { result: r.text } } })) })),
    tools: tools.length ? [{ functionDeclarations: tools }] : undefined, generationConfig: { maxOutputTokens: 8192, thinkingConfig: plain || model.includes('lite') ? undefined : { thinkingLevel: 'low' } } } };
  if (p.kind === 'anthropic') return { url: base + '/messages', headers: {}, body: { model, system, max_tokens: 16000, tools: tools.length ? tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })) : undefined,
    messages: turns.map((t) => (t.role === 'user' ? { role: 'user', content: [{ type: 'text', text: t.text }] } : t.role === 'model' ? t.raw : { role: 'user', content: t.results.map((r) => ({ type: 'tool_result', tool_use_id: r.id, content: r.text, ...(r.bad ? { is_error: true } : {}) })) })) } };
  return { url: base + '/chat/completions', body: { model, tools: tools.length ? tools.map((t) => ({ type: 'function', function: t })) : undefined,
    messages: [{ role: 'system', content: system }, ...turns.flatMap((t) => (t.role === 'user' ? [{ role: 'user', content: t.text }] : t.role === 'model' ? [t.raw] : t.results.map((r) => ({ role: 'tool', tool_call_id: r.id, content: r.text }))))] } };
}
// -> { text, calls, raw, tokens, cut, blocked }. Requests for tools from an answer that was cut off or blocked are not used
const args = (v) => { if (v && typeof v === 'object') return v; try { return JSON.parse(v || '{}'); } catch { return null; } };
function toolAnswer(p, j) {
  const n = (v) => (Number.isInteger(v) ? v : 0), id = (v, i) => (typeof v === 'string' && v ? v.slice(0, 200) : 'call-' + i);
  if (p.kind === 'gemini') {
    const c = (j.candidates && j.candidates[0]) || {}, parts = (c.content && Array.isArray(c.content.parts) && c.content.parts) || [];
    return { text: parts.filter((x) => typeof x.text === 'string' && !x.thought).map((x) => x.text).join(''), calls: parts.filter((x) => x.functionCall).map((x, i) => ({ id: id(x.functionCall.id, i), own: !!x.functionCall.id, name: String(x.functionCall.name), args: args(x.functionCall.args || {}) })),
      raw: { role: 'model', parts }, ...spent(p, j), tokens: n(j.usageMetadata && j.usageMetadata.totalTokenCount), cut: c.finishReason === 'MAX_TOKENS', blocked: !!(j.promptFeedback && j.promptFeedback.blockReason) || /SAFETY|RECITATION|BLOCKLIST|PROHIBITED/.test(c.finishReason || '') };
  }
  if (p.kind === 'anthropic') {
    const parts = Array.isArray(j.content) ? j.content : [], u = j.usage || {};
    return { text: parts.filter((x) => x.type === 'text').map((x) => x.text).join(''), calls: parts.filter((x) => x.type === 'tool_use').map((x, i) => ({ id: id(x.id, i), name: String(x.name), args: args(x.input) })), raw: { role: 'assistant', content: parts }, ...spent(p, j), tokens: n(u.input_tokens) + n(u.output_tokens), cut: j.stop_reason === 'max_tokens', blocked: j.stop_reason === 'refusal' };
  }
  const c = (j.choices && j.choices[0]) || {}, m = c.message || {}, asked = Array.isArray(m.tool_calls) ? m.tool_calls.filter((x) => x && x.function) : [], words = typeof m.content === 'string' ? m.content : Array.isArray(m.content) ? m.content.filter((x) => x && x.type === 'text').map((x) => x.text).join('') : '';
  const calls = asked.map((x, i) => ({ id: id(x.id, i), name: String(x.function.name), args: args(x.function.arguments) }));
  const raw = { role: 'assistant', content: words || (calls.length ? null : ''), ...(calls.length ? { tool_calls: asked.map((x, i) => ({ ...x, id: calls[i].id, type: 'function' })) } : {}) }; for (const k of ['reasoning_content', 'reasoning_details']) if (m[k]) raw[k] = m[k];
  return { text: words.replace(/^\s*<think>[\s\S]*?(<\/think>\s*|$)/, ''), calls, raw, ...spent(p, j), tokens: n(j.usage && j.usage.total_tokens), cut: c.finish_reason === 'length', blocked: c.finish_reason === 'content_filter' };
}

// live voice calls that can also see: only this service offers them free, and they use the same key
const LIVE = Object.freeze({ id: 'gemini', url: 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent', models: ['gemini-4-live', 'gemini-live-1'] });

module.exports = { LIVE, PROVIDERS, SEARCH, byId, detect, tidyKey, cleanUrl, okModel, readModels, pickModel, spareModels, voiceService, backupFor, authOf, effortOf, question, piece, toolQuestion, toolAnswer };
