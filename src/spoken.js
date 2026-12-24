// What a person can have done by saying it on a call, besides opening things: reminders, to-dos, memories and starting a task. The app reads the
// words itself; the AI has no part in it. Nothing is saved or started before a spoken yes to a question that repeats exactly what will happen.
// A yes here never allows a tool, a Windows command or a level: those keep their click on the screen.
const YES = /^(yes|yeah|yep|yup|sure|ok|okay|correct|right|exactly|do it|save it|go ahead|please do|start it)\b/i, NO = /^(no|nope|nah|cancel|don'?t|do not|never ?mind|stop|forget it|leave it)\b/i;
const TASK = /^(?:please\s+|can you\s+|could you\s+)?(?:start|make|create|run|begin)\s+(?:a |the |this |new )*task\s*(?:to|that|which|for|:|,)?\s+(.{4,1000})$/i, TODO = /^(?:please\s+|can you\s+|could you\s+)?(?:add|put)\s+(.{2,200}?)\s+(?:to|on)\s+(?:my |the )?(?:to[- ]?do(?:s| list)?|list)$/i;
const MEANT = /^(?:no|nope|wrong|not that(?: one)?)[,.!]?\s+(?:i (?:meant|said|want(?:ed)?)|open)\s+(?:open\s+)?(.{2,120})$/i;
const HOLD = 60000; // a question waits this long for its answer

const tidy = (t) => String(t || '').replace(/\u2019/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '');
function when(time, kind, now) {
  const d = new Date(time), day = (x) => new Date(x).setHours(0, 0, 0, 0), n = Math.round((day(time) - day(now)) / 864e5), at = d.toLocaleTimeString('en-US', { hour: 'numeric', ...(d.getMinutes() ? { minute: '2-digit' } : {}) }).replace(/\u202f/g, ' ');
  if (kind === 'daily') return 'every day at ' + at; if (kind === 'weekdays') return 'on weekdays at ' + at; if (kind === 'weekly') return 'every ' + d.toLocaleDateString('en-US', { weekday: 'long' }) + ' at ' + at;
  return (n === 0 ? 'today' : n === 1 ? 'tomorrow' : d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })) + ' at ' + at;
}

function createSpoken({ plan, memory, start, now = Date.now }) {
  let open = null, opened = 0; const ask = (say, yes, more = {}) => { open = { at: now(), yes, ...more }; return { say }; };
  // the time was missing or not understood: the next thing said may be only the time. Until then nothing can be saved, and a yes is told so
  const lacking = (text, say) => { open = { at: now(), reminder: text, yes: async () => { lacking(text); return 'Nothing is saved yet. I still need the time. Say something like: tomorrow at nine.'; } }; return { say }; };
  function reminder(w) {
    if (!w.time || w.time <= now()) return lacking(w.text,  'When? Say it with a time, like: remind me to ' + w.text[0].toLowerCase() + w.text.slice(1) + ' at 5.');
    return ask(w.text + ', ' + when(w.time, w.kind, now()) + '. Save it?', async () => { const r = await plan.run('reminder-save', { text: w.text, time: w.time, kind: w.kind }); return r.error || 'Saved.'; }, { reminder: w.text });
  }
  function remember(r) {
    if (r.error) return { say: r.error }; const o = r.offer, old = o.old && o.old.text;
    return ask('Remember: ' + o.text.replace(/[.!?]+$/, '') + '. ' + (old ? 'That replaces: ' + old.replace(/[.!?]+$/, '') + '. ' : '') + 'Save it?', async () => { const x = await memory.run('answer', { id: o.id, how: old ? 'new' : 'save' }); return x.error || (x.saved ? 'Saved.' : 'That is still open. Look at the Memory page.'); }, { no: () => memory.run('answer', { id: o.id, how: 'no' }) });
  }
  return {
    // gives back { say } when this was handled here, { words } when it should be read as something else, or nothing
    async hear(raw) {
      const t = tidy(raw); if (!t) return null; const q = open && now() - open.at < HOLD ? open : null; open = null;
      if (q) {
        const again = q.reminder && /^(?:no[,.]?\s+)?(?:(?:i (?:meant|said)|make it|change it to)\s+)?((?:(?:at|on|in|tomorrow|today|tonight|every)\b.*|\d.*|.+(?<=(?:meant|said|make it|change it to)\s.+)))$/i.exec(t), w = again && plan.heard('remind me to ' + q.reminder + ' ' + (/^(at|on|in|tomorrow|today|every)\b/i.test(again[1]) ? '' : 'at ') + again[1]); if (w && w.time) return reminder(w);
        const short = t.split(' ').length <= 6; if (short && YES.test(t)) return { say: await q.yes() }; if (short && NO.test(t)) { if (q.no) await q.no(); return { say: 'Okay, I left it.' }; }
      }
      if (!q && t.split(' ').length <= 4 && /^(?:yes|yeah|yep|ok|okay|please|just)?[,.]?\s*save (?:it|that)\b/i.test(t)) return { say: 'There is nothing waiting to be saved. Say: remind me to, and then what and when.' };
      const m = now() - opened < HOLD && MEANT.exec(t); if (m) return { words: 'open ' + m[1] };
      const r = plan.heard(t); if (r) return reminder(r);
      if (/^(?:please\s+)?remind me to\b/i.test(t)) return { say: 'When should I remind you? Say the whole thing with a time.' };
      const k = TASK.exec(t); if (k) return ask('Start a task: ' + k[1] + '. Shall I?', async () => { const x = await start(k[1]); return x && x.error ? x.error : 'Started. If it needs your okay for something, it asks on the screen.'; });
      const d = TODO.exec(t); if (d) return ask('Add ' + d[1] + ' to your to-dos?', async () => { const x = await plan.run('todo-add', { text: d[1][0].toUpperCase() + d[1].slice(1) }); return x.error || 'Added.'; });
      const s = memory.asked(t, ''); return s ? remember(s) : null;
    },
    opened: () => { opened = now(); }, waiting: () => !!open, forget: () => { open = null; opened = 0; },
  };
}
module.exports = { createSpoken, when };
