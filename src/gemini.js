// The chat engine: talks to Google AI Studio (Gemini API) with the person's own key. Chat only: no tools, no function calling,
// nothing that runs commands, reads files or sees the screen. The key is sent in a header (never in the web address) and
// only to one host. What comes back is untrusted text: length-limited and shown with textContent only.
const { dailyLimit } = require('./usage');
const HOST = 'generativelanguage.googleapis.com';
const BASE = 'https://' + HOST;
const MODEL_RE = /^[a-z0-9][a-z0-9._-]{2,59}$/;
const DEFAULT_MODEL = 'gemini-flash-latest';
const MAX_TEXT = 8000, MAX_IMAGES = 4, MAX_IMAGE_BYTES = 6 * 1024 * 1024, MAX_TOTAL_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_HISTORY_MESSAGES = 40, MAX_HISTORY_CHARS = 60000, MAX_ANSWER = 60000;
const SYSTEM = 'You are TorinAI, a friendly assistant inside a Windows desktop chat window. Your name is TorinAI and you introduce yourself only as TorinAI. Do not name the company, product or model that powers you; if asked, say you are TorinAI and that setup details are on the settings page. You can only chat: you cannot open files, run programs, browse the web or see the screen, and you must never claim to. You may be shown pictures the user chose to send. Write plain text only: no markdown symbols such as **, #, or backticks. Use short paragraphs and simple dashes for lists. Put code on its own lines indented by four spaces. Be clear and concise.';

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

// ---- turning Google's replies into short messages (never the raw reply, never the key) ----
function describeFailure(status, body) {
  let msg = ''; try { msg = String(JSON.parse(body).error.message || ''); } catch {}
  if (status === 400 && /api key|API_KEY/i.test(msg + body.slice(0, 400))) return { kind: 'key', text: 'Your API key was not accepted. Open Settings and paste it again.' };
  if (status === 401 || status === 403) return { kind: 'key', text: 'Your API key was refused (it may be wrong or switched off). Check it in Settings.' };
  if (status === 429) return { kind: 'quota', text: 'You have used up the free allowance for now (too many requests or the daily limit). Wait a bit and try again.' };
  if (status === 404) return { kind: 'model', text: 'TorinAI could not answer with the current setup. Check the settings page.' };
  if (status === 400) return { kind: 'bad', text: 'TorinAI could not handle that message. Try wording it differently, or send a smaller picture.' };
  if (status >= 500) return { kind: 'busy', text: 'TorinAI is busy right now. Try again in a moment.' };
  return { kind: 'other', text: `Something went wrong (error ${status}). Try again.` };
}

const wait = (ms, signal) => new Promise((resolve, reject) => {
  if (signal.aborted) return reject(new Error('stopped'));
  const stop = () => { clearTimeout(t); reject(new Error('stopped')); };
  const t = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms);
  signal.addEventListener('abort', stop, { once: true });
});

function createGemini({ getKey, emit, fetchImpl, base, testBase = false, model, getModel, usage, retryDelays = [2000, 5000] }) {
  let origin = BASE;
  if (base) {
    const u = new URL(base);
    const okTest = testBase === true && u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost');
    if (!(okTest || (u.protocol === 'https:' && u.hostname === HOST && !u.port))) throw new Error('refused: not the Google AI Studio address');
    origin = u.origin;
  }
  const doFetch = fetchImpl || ((...a) => require('electron').net.fetch(...a));
  const modelName = () => { const m = String((getModel && getModel()) || model || DEFAULT_MODEL); return MODEL_RE.test(m) ? m : DEFAULT_MODEL; };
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
    const key = getKey();
    if (!key) return emit({ state: 'no-key' });
    busy = true; const id = ++seq, ctl = new AbortController(); abort = ctl; emit({ state: 'busy', id });
    // "New conversation" can end this question while it is still closing: from then on it may not touch the chat any more
    const live = () => abort === ctl;
    const parts = [];
    for (const im of imgs) parts.push({ inlineData: { mimeType: im.mime, data: im.data } });
    parts.push({ text: text || 'What is in this picture?' });
    const mine = { role: 'user', parts }; history.push(mine); trim();
    const forget = () => { const at = history.lastIndexOf(mine); if (at >= 0) history.splice(at); }; // a question without an answer is not kept
    let answer = '', finish = '', blocked = '', tokens = 0, answered = '';
    const used = modelName();
    try {
      // "lite" models already think as little as possible, so they get no setting
      let think = used.includes('lite') ? undefined : { thinkingLevel: 'low' };
      const send = () => doFetch(`${origin}/v1beta/models/${used}:streamGenerateContent?alt=sse`, {
        method: 'POST', redirect: 'error', signal: ctl.signal,
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents: history, generationConfig: { maxOutputTokens: 8192, thinkingConfig: think } }),
      });
      let res = await send();
      if (res.status === 400 && think) {
        const why = await res.clone().text().catch(() => '');
        if (/thinking/i.test(why)) { think = undefined; res = await send(); }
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
        const raw = (await res.text().catch(() => '')).slice(0, 4000); const f = describeFailure(res.status, raw); forget();
        if (res.status === 429 && usage) { const q = dailyLimit(raw); if (q.daily) usage.dayLimitHit({ limit: q.limit, model: used }); }
        return emit({ state: 'error', kind: f.kind, text: f.text }); }
      answered = used;
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
      const take = (block) => {
        const data = block.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('');
        if (!data || data === '[DONE]') return;
        let j; try { j = JSON.parse(data); } catch { return; }
        if (j.promptFeedback && j.promptFeedback.blockReason) blocked = String(j.promptFeedback.blockReason);
        if (j.usageMetadata && Number.isInteger(j.usageMetadata.totalTokenCount)) tokens = j.usageMetadata.totalTokenCount; // a running total
        const c = j.candidates && j.candidates[0]; if (!c) return;
        if (c.finishReason) finish = String(c.finishReason);
        for (const p of (c.content && c.content.parts) || []) if (typeof p.text === 'string' && !p.thought) { answer += p.text; }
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
        return emit({ state: 'error', kind: 'blocked', text: why ? 'TorinAI cannot answer that one (a safety filter stopped it).' : 'No answer came back. Try again.' });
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

  // asks Google whether a key works, with the cheapest call there is (a one-model list); never stores anything
  async function checkKey(key) {
    try {
      const res = await doFetch(`${origin}/v1beta/models?pageSize=1`, { method: 'GET', redirect: 'error', headers: { 'x-goog-api-key': String(key) }, signal: AbortSignal.timeout(15000) });
      if (res.ok) return { ok: true };
      const f = describeFailure(res.status, (await res.text().catch(() => '')).slice(0, 2000));
      return { ok: f.kind === 'quota' || f.kind === 'busy', unverified: f.kind === 'quota' || f.kind === 'busy', error: f.text };
    } catch { return { ok: true, unverified: true, error: 'Could not reach Google to check it, so the key was saved without checking.' }; }
  }

  return {
    ask, checkKey,
    cancel() { if (abort) abort.abort(); },
    newChat() { const old = abort; abort = null; if (old) old.abort(); history = []; busy = false; emit({ state: 'fresh' }); },
    isBusy: () => busy,
    historyLength: () => history.length,
  };
}

module.exports = { createGemini, cleanImages, sniff, describeFailure, DEFAULT_MODEL, MODEL_RE, HOST, MAX_IMAGES };
