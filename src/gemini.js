// The chat engine: talks to the AI service the person chose (see providers.js) with their own key. Chat only: no tools, no function calling,
// nothing that runs commands, reads files or sees the screen. The key is sent in a header (never in the web address) and
// only to that service. What comes back is untrusted text: length-limited and shown with textContent only.
const { dailyLimit } = require('./usage');
const { byId, readModels, pickModel, authOf, question, piece } = require('./providers');
const HOST = 'generativelanguage.googleapis.com';
const MODEL_RE = /^[a-z0-9][a-z0-9._-]{2,59}$/;
const DEFAULT_MODEL = 'gemini-flash-latest';
const MAX_TEXT = 8000, MAX_IMAGES = 4, MAX_IMAGE_BYTES = 6 * 1024 * 1024, MAX_TOTAL_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_HISTORY_MESSAGES = 40, MAX_HISTORY_CHARS = 60000, MAX_ANSWER = 60000;
const SYSTEM = 'You are TorinAI, a friendly assistant inside a Windows desktop chat window. Your name is TorinAI and you introduce yourself only as TorinAI. Do not name the company, product or model that powers you; if asked, say you are TorinAI and that setup details are on the settings page. You can only chat: you cannot open files, run programs or browse the web, and you must never claim to. You see only the pictures and screenshots the user chose to send. Use short paragraphs. Simple Markdown is shown neatly, so use it where it helps: lists, tables, a few headings in long answers, and fenced code blocks for code. No HTML and no LaTeX. Be clear and concise.';

// ---- pictures: only the four common web formats, checked by their first bytes, never trusted by the name the page gives ----
function sniff(buf) {
  if (buf.length > 12 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.length > 10 && /^GIF8[79]a/.test(buf.toString('latin1', 0, 6))) return 'image/gif';
  return null;
}
function cleanImages(list) {
  if (list == null) return [];
  if (!Array.isArray(list) || list.length > MAX_IMAGES) throw new Error(`You can send up to ${MAX_IMAGES} pictures at a time.`);
  let total = 0; const out = [];
  for (const it of list) {
    const b64 = it && typeof it.data === 'string' ? it.data : '';
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length > MAX_IMAGE_BYTES * 1.4) throw new Error('One of the pictures could not be read or is too big (limit 6 MB each).');
    const buf = Buffer.from(b64, 'base64');
    if (buf.length > MAX_IMAGE_BYTES) throw new Error('One of the pictures is too big (limit 6 MB each).');
    const mime = sniff(buf);
    if (!mime) throw new Error('Only PNG, JPEG, WebP and GIF pictures can be sent.');
    total += buf.length; if (total > MAX_TOTAL_IMAGE_BYTES) throw new Error('The pictures are too big together (limit 12 MB).');
    out.push({ mime, data: buf.toString('base64') });
  }
  return out;
}

// ---- turning a service's replies into short messages (never the raw reply, never the key) ----
function describeFailure(status, body, pictures) {
  let msg = ''; try { msg = String(JSON.parse(body).error.message || ''); } catch {}
  if (status === 400 && /api key|API_KEY/i.test(msg + body.slice(0, 400))) return { kind: 'key', text: 'Your API key was not accepted. Open Settings and paste it again.' };
  if (status === 401 || status === 403) return { kind: 'key', text: 'Your API key was refused (it may be wrong or switched off). Check it in Settings.' };
  if (status === 402 || /insufficient_quota|insufficient balance|credit balance|out of credit|requires more credits/i.test(body)) return { kind: 'credit', text: 'The account behind this key has no credit left. Add credit there, or switch to a free key in Settings.' };
  if (pictures && status < 429 && /image|vision|multimodal|modalit/i.test(body)) return { kind: 'bad', text: 'The chosen model cannot read pictures. Pick another model in Settings, or send words only.' };
  if (status === 429) return { kind: 'quota', text: 'You have used up the free allowance for now (too many requests or the daily limit). Wait a bit and try again.' };
  if (status === 404) return { kind: 'model', text: 'The chosen model is not available any more. Pick another one in Settings.' };
  if (status === 400 || status === 413 || status === 422) return { kind: 'bad', text: 'TorinAI could not handle that message. Try wording it differently, or send a smaller picture.' };
  if (status >= 500) return { kind: 'busy', text: 'TorinAI is busy right now. Try again in a moment.' };
  return { kind: 'other', text: `Something went wrong (error ${status}). Try again.` };
}

const wait = (ms, signal) => new Promise((resolve, reject) => {
  if (signal.aborted) return reject(new Error('stopped'));
  const stop = () => { clearTimeout(t); reject(new Error('stopped')); };
  const t = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms);
  signal.addEventListener('abort', stop, { once: true });
});

function createGemini({ getKey, emit, fetchImpl, base, testBase = false, model, getModel, getService, usage, retryDelays = [2000, 5000] }) {
  // tests may send everything to a stand-in on this PC; nothing else can change where a service lives
  let test = '';
  if (base) {
    const u = new URL(base);
    const okTest = testBase === true && u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost');
    if (!(okTest || (u.protocol === 'https:' && u.hostname === HOST && !u.port))) throw new Error('refused: not the address of an AI service');
    if (okTest) test = u.origin;
  }
  const at = (url) => { if (!test) return url; const u = new URL(url); return test + u.pathname.replace(/\/$/, '') + u.search; };
  const homeOf = (p, url) => at(p.id === 'custom' ? url : p.base);
  const doFetch = fetchImpl || ((...a) => require('electron').net.fetch(...a));
  const modelName = () => { const m = String((getModel && getModel()) || model || DEFAULT_MODEL); return MODEL_RE.test(m) ? m : DEFAULT_MODEL; };
  const service = () => { const s = getService && getService(); const p = byId(s && s.id) || byId('gemini'); return { p, url: (s && s.url) || '', model: p.id === 'gemini' ? modelName() : String((s && s.model) || p.model || '') }; };
  let history = [], busy = false, abort = null, seq = 0;

  const textOf = (m) => m.parts.map((p) => p.text || '').join('');
  function trim() {
    // keep recent turns only; pictures stay for the two newest user turns, older ones become a note
    let users = 0;
    for (let i = history.length - 1; i >= 0; i--) {
      if (history[i].role !== 'user') continue;
      users++;
      if (users > 2) history[i] = { role: 'user', parts: history[i].parts.map((p) => (p.inlineData ? { text: '[a picture was shown here]' } : p)) };
    }
    while (history.length > MAX_HISTORY_MESSAGES || history.reduce((n, m) => n + textOf(m).length, 0) > MAX_HISTORY_CHARS) history.splice(0, 2);
    while (history.length && history[0].role !== 'user') history.shift();
  }

  async function ask(text, images) {
    text = String(text == null ? '' : text).trim();
    let imgs;
    try { imgs = cleanImages(images); } catch (e) { return emit({ state: 'error', text: e.message }); }
    if (!text && !imgs.length) return;
    if (text.length > MAX_TEXT) text = text.slice(0, MAX_TEXT);
    if (busy) return emit({ state: 'error', text: 'Wait for the current answer to finish first.' });
    const { p, url, model: used } = service(), key = getKey(p.id);
    if (!key || (p.id === 'custom' && !url)) return emit({ state: 'no-key' });
    busy = true; const id = ++seq, ctl = new AbortController(); abort = ctl; emit({ state: 'busy', id });
    // "New conversation" can end this question while it is still closing: from then on it may not touch the chat any more
    const live = () => abort === ctl;
    const parts = [];
    for (const im of imgs) parts.push({ inlineData: { mimeType: im.mime, data: im.data } });
    parts.push({ text: text || 'What is in this picture?' });
    const mine = { role: 'user', parts }; history.push(mine); trim();
    const forget = () => { const at = history.lastIndexOf(mine); if (at >= 0) history.splice(at); }; // a question without an answer is not kept
    let answer = '', finish = '', blocked = '', tokens = 0, answered = '';
    let inTok = 0, outTok = 0, broke = false;
    try {
      let plain = false; // the first try asks for extras (less thinking, a token count); a service that refuses them gets a plain question
      const send = () => { const q = question(p, homeOf(p, url), { model: used, system: SYSTEM, history, plain }); return doFetch(q.url, { method: 'POST', redirect: 'error', signal: ctl.signal, headers: { 'content-type': 'application/json', ...authOf(p, key), ...q.headers }, body: JSON.stringify(q.body) }); };
      let res = await send();
      if (res.status === 400 || res.status === 422) {
        const why = await res.clone().text().catch(() => '');
        if (/thinking|stream_options|extra|unrecognized|unsupported param/i.test(why)) { plain = true; res = await send(); }
      }
      // an overloaded server often answers a moment later; a "too many requests" reply (429) is never retried
      for (const ms of retryDelays) {
        if (res.status !== 500 && res.status !== 503) break;
        await res.text().catch(() => '');
        await wait(ms, ctl.signal);
        res = await send();
      }
      if (!live()) return;
      if (!res.ok) {
        const raw = (await res.text().catch(() => '')).slice(0, 4000); const f = describeFailure(res.status, raw, imgs.length > 0); forget();
        if (res.status === 429 && usage) { const q = dailyLimit(raw); if (q.daily) usage.dayLimitHit({ limit: q.limit, model: used }); }
        return emit({ state: 'error', kind: f.kind, text: f.text }); }
      answered = used;
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '', raw = ''; const updates = {};
      const take = (block) => {
        const data = block.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('');
        if (!data || data === '[DONE]') return;
        let j; try { j = JSON.parse(data); } catch { return; }
        const got = piece(p, j);
        if (got.failed) broke = true;
        if (got.blocked) blocked = String(got.blocked);
        if (got.finish) finish = String(got.finish);
        if (got.tokens !== undefined) tokens = got.tokens; // a running total
        if (got.inTokens) inTok = got.inTokens; if (got.outTokens) outTok = got.outTokens; if (inTok + outTok) tokens = inTok + outTok;
        if (got.update) { const all = updates[got.block] = ((updates[got.block] || '') + got.update).slice(0, MAX_ANSWER); if (all.trim() && live()) emit({ state: 'update', id, block: got.block, text: all }); }
        if (!got.text) return;
        raw += got.text; answer = raw.replace(/^\s*<think>[\s\S]*?(<\/think>\s*|$)/, ''); // some models write their thinking into the answer
        if (answer.length > MAX_ANSWER) answer = answer.slice(0, MAX_ANSWER);
        if (answer && live()) emit({ state: 'answer', id, text: answer });
      };
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true }).replace(/\r\n/g, '\n');
        let i; while ((i = buf.indexOf('\n\n')) >= 0) { take(buf.slice(0, i)); buf = buf.slice(i + 2); }
      }
      if (buf.trim()) take(buf);
      if (!live()) return;
      if (!answer) {
        forget();
        const why = blocked || (/SAFETY|RECITATION|BLOCKLIST|PROHIBITED/.test(finish) ? finish : '');
        return emit({ state: 'error', kind: 'blocked', text: broke ? 'TorinAI is busy right now. Try again in a moment.' : why ? 'TorinAI cannot answer that one (a safety filter stopped it).' : 'No answer came back. Try again.' });
      }
      history.push({ role: 'model', parts: [{ text: answer }] });
      emit({ state: 'done', id, text: answer, cut: finish === 'MAX_TOKENS' });
    } catch (e) {
      if (!live()) return;
      if (ctl.signal.aborted) { if (answer) history.push({ role: 'model', parts: [{ text: answer }] }); else forget(); return emit({ state: 'done', id, text: answer, stopped: true }); }
      forget();
      emit({ state: 'error', kind: 'network', text: 'TorinAI could not connect. Check your internet connection and try again.' });
    } finally { if (live()) { busy = false; abort = null; } if (answered && usage) usage.record({ tokens, model: answered }); }
  }

  // writes down a short recording (16 kHz WAV) with a service that can; the recording is not kept
  async function transcribe(wav, p, key) {
    const bytes = typeof wav === 'string' && wav.length < 6000000 && /^[A-Za-z0-9+/]+={0,2}$/.test(wav) ? Buffer.from(wav, 'base64') : null;
    if (!bytes || bytes.length < 100 || bytes.toString('latin1', 0, 4) !== 'RIFF') return { ok: false, error: 'The recording could not be read. Try again.' };
    try {
      let res;
      if (p.kind === 'gemini') {
        const body = { contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'audio/wav', data: wav } }, { text: 'Write down exactly what is said in this recording, in the language it is said in. Reply with only those words. If nobody speaks, reply with nothing.' }] }], generationConfig: { maxOutputTokens: 4096 } };
        res = await doFetch(`${homeOf(p)}/v1beta/models/${p.voice}:generateContent`, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json', ...authOf(p, key) }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
      } else {
        const form = new FormData(); form.append('model', p.voice); form.append('file', new Blob([bytes], { type: 'audio/wav' }), 'speech.wav');
        res = await doFetch(homeOf(p) + '/audio/transcriptions', { method: 'POST', redirect: 'error', headers: authOf(p, key), body: form, signal: AbortSignal.timeout(60000) });
      }
      if (!res.ok) { const f = describeFailure(res.status, (await res.text().catch(() => '')).slice(0, 4000)); return { ok: false, setup: f.kind === 'key' || f.kind === 'credit', error: f.kind === 'model' || f.kind === 'bad' ? 'Your AI service could not write that down.' : f.text }; }
      const j = await res.json(); if (usage) usage.record({ tokens: j.usageMetadata && j.usageMetadata.totalTokenCount, model: modelName() });
      const text = String(p.kind === 'gemini' ? ((((j.candidates || [])[0] || {}).content || {}).parts || []).filter((x) => !x.thought).map((x) => x.text || '').join('') : j.text || '').trim().slice(0, MAX_TEXT);
      return text ? { ok: true, text } : { ok: false, error: 'No words were heard. Try again a little closer to the microphone.' };
    } catch { return { ok: false, error: 'TorinAI could not connect. Check your internet connection and try again.' }; }
  }

  const look = (url, p, key) => doFetch(url, { method: 'GET', redirect: 'error', headers: authOf(p, String(key)), signal: AbortSignal.timeout(15000) });

  // asks the service whether a key works, with the cheapest call there is; never stores anything
  async function checkKey(key, id = 'gemini', url = '') {
    const p = byId(id);
    try {
      let res;
      if (p.checkByAsking) { // its model list is open to everyone, so only a real (one word) question proves the key
        const m = pickModel(p, await listModels(key, id, url)); if (!m) return { ok: true, unverified: true, error: 'It will be checked with your first message.' };
        res = await doFetch(homeOf(p, url) + '/chat/completions', { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json', ...authOf(p, String(key)) }, body: JSON.stringify({ model: m, max_tokens: 1, messages: [{ role: 'user', content: 'hi' }] }), signal: AbortSignal.timeout(30000) });
      } else res = await look(p.kind === 'gemini' ? homeOf(p) + '/v1beta/models?pageSize=1' : p.check ? at(p.check) : homeOf(p, url) + '/models', p, key);
      if (res.ok) return { ok: true };
      const f = describeFailure(res.status, (await res.text().catch(() => '')).slice(0, 2000));
      if (f.kind === 'key') return { ok: false, unverified: false, error: 'This key was not accepted. Copy the whole key again, or check that you chose the right service.' };
      return { ok: true, unverified: true, error: f.kind === 'quota' || f.kind === 'credit' ? f.text : 'It could not be checked just now, so it will be tried with your first message.' };
    } catch { return { ok: true, unverified: true, error: 'It could not be checked (no connection), so it was saved without checking.' }; }
  }

  // the names of the models this key can use, chat models only
  async function listModels(key, id, url = '') {
    const p = byId(id); if (!p || !key) return [];
    try {
      const res = await look(p.kind === 'gemini' ? homeOf(p) + '/v1beta/models?pageSize=200' : p.list ? at(p.list) : homeOf(p, url) + '/models', p, key);
      return res.ok ? readModels(await res.json()) : [];
    } catch { return []; }
  }

  return {
    ask, checkKey, listModels, transcribe,
    // carries on with a saved chat: only its words, as pairs of question and answer
    load(items) {
      const old = abort; abort = null; if (old) old.abort(); busy = false; history = [];
      items.forEach((m, i) => { const q = items[i - 1]; if (m.kind === 'bot' && q && q.kind === 'user') history.push({ role: 'user', parts: [{ text: q.text }] }, { role: 'model', parts: [{ text: m.text }] }); });
      trim();
    },
    cancel() { if (abort) abort.abort(); },
    newChat() { const old = abort; abort = null; if (old) old.abort(); history = []; busy = false; emit({ state: 'fresh' }); },
    isBusy: () => busy,
    historyLength: () => history.length,
  };
}

module.exports = { createGemini, cleanImages, sniff, describeFailure, DEFAULT_MODEL, MODEL_RE, HOST, MAX_IMAGES };
