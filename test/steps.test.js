// Tasks against a stand-in server that is as strict as the real services: signed messages must come back unchanged, every request for a tool needs
// its own result in the right place, and what the services call an error is answered with one. All three request formats.
const test = require('node:test'); const assert = require('node:assert'); const http = require('http'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { createGemini } = require('../src/gemini'), { createEngine } = require('../src/engine'), { createPermissions } = require('../src/permissions'), { createAudit } = require('../src/audit'), { createBroker } = require('../src/broker'), { createTools } = require('../src/tools');
const safe = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from('x' + s), decryptString: (b) => b.toString().slice(1) };
async function rig(reply, service = 'gemini', model = 'm1') {
  const seen = []; const srv = http.createServer((q, res) => { let b = ''; q.on('data', (c) => (b += c)); q.on('end', () => { const j = JSON.parse(b); seen.push({ url: q.url, body: j, headers: q.headers }); const [code, out] = reply(j, seen.length, q.url); res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(out)); }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); srv.unref(); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'torin-st-')), use = { id: service, model };
  const chat = createGemini({ getKey: () => 'KEY-' + use.id, emit: () => {}, fetchImpl: fetch, base: 'http://127.0.0.1:' + srv.address().port, testBase: true, getService: () => ({ id: use.id, model: use.model }), getModel: () => use.model, retryDelays: [1, 1] });
  const audit = createAudit({ dir, safe }), perms = createPermissions({ dir, safe, log: (k, t) => audit.add(k, t) }), tools = createTools({}), broker = createBroker({ perms, audit, tools, arm: 0 }), engine = createEngine({ dir, safe, turn: chat.step, broker, perms, audit, tools }); perms.confirm(perms.propose('tool', 'calculator').ticket);
  return { seen, use, engine, chat, run: async () => { const r = engine.start({ goal: 'work it out', planFirst: false }); await engine.idle(); return engine.list().find((t) => t.id === r.id); }, close: () => { srv.close(); srv.closeAllConnections(); } };
}
const bad = (m) => [400, { error: { message: m } }];
// a strict service in each format: two tools at once, then one more, then the answer
const FORMATS = {
  gemini: (j) => {
    const c = j.contents; for (let i = 0; i < c.length; i++) if (c[i].role === 'model') { const calls = c[i].parts.filter((p) => p.functionCall); if (calls.length && !calls[0].thoughtSignature) return bad('missing a thought_signature'); const r = c[i + 1]; if (calls.length && (!r || r.role !== 'user' || r.parts.length !== calls.length || r.parts.some((p, k) => !p.functionResponse || p.functionResponse.id !== calls[k].functionCall.id || p.functionResponse.name !== calls[k].functionCall.name))) return bad('function response parts do not match'); }
    const n = c.filter((x) => x.role === 'model').length, call = (id, sum, sig) => ({ functionCall: { id, name: 'calculator', args: { sum } }, ...(sig ? { thoughtSignature: sig } : {}) }); const parts = [[{ text: 'thinking', thought: true }, call('a', '1+1', 'S1'), call('b', '2+2')], [call('c', '3+3', 'S2')], [{ text: 'All done.' }]][n];
    return [200, { candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP' }], usageMetadata: { totalTokenCount: 10 } }];
  },
  openai: (j) => {
    const m = j.messages; for (let i = 0; i < m.length; i++) if (m[i].tool_calls) { if (m[i].reasoning_content !== 'because') return bad('reasoning_content must be passed back'); m[i].tool_calls.forEach((c, k) => { const r = m[i + 1 + k]; if (!r || r.role !== 'tool' || r.tool_call_id !== c.id) throw new Error('unanswered'); }); }
    const n = m.filter((x) => x.role === 'assistant').length, call = (id, sum) => ({ id, type: 'function', function: { name: 'calculator', arguments: JSON.stringify({ sum }) } });
    return [200, { choices: [{ message: [{ role: 'assistant', content: null, reasoning_content: 'because', tool_calls: [call('a', '1+1'), call('b', '2+2')] }, { role: 'assistant', content: '', reasoning_content: 'because', tool_calls: [call('c', '3+3')] }, { role: 'assistant', content: 'All done.' }][n], finish_reason: n < 2 ? 'tool_calls' : 'stop' }], usage: { total_tokens: 10 } }];
  },
  anthropic: (j) => {
    const m = j.messages; for (let i = 0; i < m.length; i++) if (m[i].role === 'assistant') { const calls = m[i].content.filter((x) => x.type === 'tool_use'), r = m[i + 1]; if (m[i].content[0].type !== 'thinking' || m[i].content[0].signature !== 'sg') return bad('thinking blocks cannot be modified'); if (calls.length && (r.role !== 'user' || r.content.slice(0, calls.length).some((x, k) => x.type !== 'tool_result' || x.tool_use_id !== calls[k].id))) return bad('tool_use ids were found without tool_result blocks'); }
    const n = m.filter((x) => x.role === 'assistant').length, call = (id, sum) => ({ type: 'tool_use', id, name: 'calculator', input: { sum } }), th = { type: 'thinking', thinking: '', signature: 'sg' };
    return [200, { content: [[th, call('a', '1+1'), call('b', '2+2')], [th, call('c', '3+3')], [th, { type: 'text', text: 'All done.' }]][n], stop_reason: n < 2 ? 'tool_use' : 'end_turn', usage: { input_tokens: 5, output_tokens: 5 } }];
  }
};
for (const [service, format] of [['gemini', 'gemini'], ['groq', 'openai'], ['deepseek', 'openai'], ['anthropic', 'anthropic']]) test('a task with several tools works in the format of ' + service, async () => {
  const r = await rig(FORMATS[format], service), t = await r.run(); r.close(); assert.deepStrictEqual([t.state, t.note, t.result, t.steps.map((s) => s.state).join()], ['done', '', 'All done.', 'done,done,done']); assert.strictEqual(r.seen.length, 3); assert.deepStrictEqual([t.used.requests, t.used.tokens], [3, 30]);
  assert.ok(r.seen.every((q) => JSON.stringify(q.body.tools) === JSON.stringify(r.seen[0].body.tools)), 'the same tools every time'); assert.ok(!r.seen.some((q) => (q.url + JSON.stringify(q.body)).includes('KEY-')), 'the key is only in the header'); assert.ok(Object.values(r.seen[0].headers).some((v) => String(v).includes('KEY-' + service)));
});
test('changing the service in the middle of a task: what was done goes along as words, never another service\'s signed messages', async () => {
  let first = true; const r = await rig((j, n) => { if (j.contents && n === 2 && first) { first = false; return [403, { error: { message: 'no' } }]; } return j.contents ? FORMATS.gemini(j) : [200, { choices: [{ message: { role: 'assistant', content: 'From the other one.' } }], usage: { total_tokens: 1 } }]; }); let t = await r.run(); assert.strictEqual(t.state, 'paused'); assert.ok(t.note.length > 10, t.note);
  r.use.id = 'groq'; r.engine.resume(t.id); await r.engine.idle(); r.close(); t = r.engine.list()[0]; assert.deepStrictEqual([t.state, t.result, t.steps.length], ['done', 'From the other one.', 2]); const m = r.seen[2].body.messages; assert.strictEqual(m.length, 2); assert.match(m[1].content, /You used calculator with \{"sum":"1\+1"\}/); assert.ok(!JSON.stringify(m).includes('S1'));
});
test('a model without tools, a busy service, a cut-off or blocked answer and broken arguments end in plain words, and nothing is run', async () => {
  let r = await rig(() => bad('`tool calling` is not supported with this model'), 'groq'), t = await r.run(); r.close(); assert.match(t.note, /cannot use tools\. Pick another model/);
  r = await rig((j, n) => (n === 1 ? [400, { error: { code: 'tool_use_failed', message: 'Failed to call a function' } }] : FORMATS.openai(j)), 'groq'); t = await r.run(); r.close(); assert.strictEqual(t.state, 'done', 'a badly written request is asked for once more');
  r = await rig((j, n) => (n < 3 ? [503, {}] : FORMATS.gemini(j))); t = await r.run(); r.close(); assert.deepStrictEqual([t.state, t.used.requests], ['done', 5]);
  r = await rig(() => [429, { error: { message: 'slow down' } }]); t = await r.run(); r.close(); assert.deepStrictEqual([t.state, r.seen.length, t.more], ['paused', 1, true]);
  r = await rig(() => [200, { content: [{ type: 'text', text: 'I started' }, { type: 'tool_use', id: 'a', name: 'calculator', input: {} }], stop_reason: 'max_tokens', usage: {} }], 'anthropic'); t = await r.run(); r.close(); assert.deepStrictEqual([t.steps.length, /cut off/.test(t.note)], [0, true]);
  r = await rig(() => [200, { content: [{ type: 'tool_use', id: 'a', name: 'calculator', input: { sum: '1' } }], stop_reason: 'refusal', usage: {} }], 'anthropic'); t = await r.run(); r.close(); assert.deepStrictEqual([t.steps.length, t.state], [0, 'paused']);
  r = await rig((j) => [200, { choices: [{ message: j.messages.length > 2 ? { role: 'assistant', content: 'ok' } : { role: 'assistant', content: null, tool_calls: [{ id: 'a', type: 'function', function: { name: 'calculator', arguments: '{"sum": "1+' } }] } }] }], 'groq'); t = await r.run(); r.close(); assert.deepStrictEqual([t.state, t.steps[0].state], ['done', 'refused']);
});
test('more than eight tools at once: every request gets its answer, so the service accepts the next message', async () => {
  const r = await rig((j) => { const m = j.messages, a = m.find((x) => x.tool_calls); if (a) { assert.strictEqual(m.filter((x) => x.role === 'tool').length, 11); return [200, { choices: [{ message: { role: 'assistant', content: 'ok' } }] }]; } return [200, { choices: [{ message: { role: 'assistant', content: null, tool_calls: Array.from({ length: 11 }, (_, i) => ({ id: 'k' + i, type: 'function', function: { name: 'calculator', arguments: `{"sum":"${i}+1"}` } })) } }] }]; }, 'groq'), t = await r.run(); r.close(); assert.deepStrictEqual([t.state, t.steps.length], ['done', 8]);
});
