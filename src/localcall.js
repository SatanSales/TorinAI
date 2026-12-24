// A voice call that stays on this PC: the words are written down here (speech.js), answered by the model on this PC, and read aloud by a natural
// voice on this PC (say.js), or by a voice of Windows where that one is not set up. The person clicks once and talks; about 1.3 s of silence ends their turn. The AI has no tools on a call. Nothing said is saved, and nothing is sent anywhere else.
const TALK = `You are TorinAI, on a voice call with a person, on their Windows PC. Talk like a warm, quick-witted friend on the phone.
Answer in one to three short spoken sentences. No lists, no headings, no symbols, no emoji. Ask something back when it keeps the talk going.
Your name is TorinAI; do not name the company or model behind you. If you did not catch something, say so.`;
const SHUT = `\nOn a call you cannot open, change or look up anything on the PC or the web, so never claim to. They can switch on "Open apps, folders and websites" under Security & Permissions.`;
const OPENS = `\nOpening apps and searching the web work on this call: the app does it from their words before you hear them. So never say you cannot open something. If they wanted something opened or looked up and you are asked about it, ask them to say "open" or "search for" and the name. Never claim that you yourself have done it.`;
const JOBS = `\nThe app itself also saves reminders, to-dos and memories and starts tasks on this call, when the person says "remind me to", "add ... to my list", "remember that" or "start a task to". You cannot do it yourself, so never claim you did; tell them those words.`;
const QUIET_END = 5 * 60000, KEEP = 16;

// whole sentences go to the voice as soon as they are there; what is left stays for later
function cut(text) {
  const parts = []; let rest = text, m;
  while ((m = /^([\s\S]*?[.!?…](?=["')\]]?\s)["')\]]?|[\s\S]*?\n)\s*/.exec(rest))) { if (m[1].trim()) parts.push(m[1].trim()); rest = rest.slice(m[0].length); }
  return { parts, rest };
}

// the very first piece of an answer may end at a comma, so that the voice starts without waiting for a long sentence
const opening = (text) => { const m = /^([\s\S]{12,}?[,;:])\s+(?=\S)/.exec(text); return m && !/[.!?]/.test(m[1]) ? { part: m[1], rest: text.slice(m[0].length) } : null; };

function createLocalCall({ speech, talk, model, emit, voice = null, opener = null, jobs = null, over = () => {}, now = Date.now }) {
  let c = null;
  const end = (text = '') => { const me = c; if (!me) return; c = null; clearInterval(me.watch); if (me.ctl) me.ctl.abort(); emit({ state: 'end', text }); over(); };
  const hush = () => { if (c && c.ctl) { c.ctl.abort(); c.ctl = null; } };
  // one thing that goes wrong does not end the call: it is said, and the person can go on. Three in a row do
  const trouble = (me, text) => { if (c !== me) return; me.bad = (me.bad || 0) + 1; if (me.bad > 2) return end(text); emit({ state: 'speak', text: 'Something went wrong there. Please say it again.' }); emit({ state: 'turn' }); };
  // the model cannot save or set anything on a call; the app can. If it says it did, that is not said aloud
  const CLAIM = /\b(?:i(?:'ve| have|'ll| will)?|it(?:'s| is| has been)?|that(?:'s| is| has been)?|your|the|reminder|task|memory|note)\b[^.?!]{0,40}\b(?:reminder|task|note|memory|list|alarm|timer|it|that)\b[^.?!]{0,25}\b(?:saved|set|added|scheduled|created|started|noted)\b|\bi(?:'ve| have|'ll| will)?(?: just)? (?:saved?|set|added?|scheduled?|created?|started?|remind)\b[^.?!]{0,30}\b(?:reminder|task|list|alarm|timer|that|it|you)\b/i;
  async function reply(me, ctl, fixed = '', rest = false, left = '') {
    let pending = '', said = '', voiced = Promise.resolve();
    const live = () => c === me && !ctl.signal.aborted;
    // the sentences are voiced one after another, so they are heard in order; without the natural voice, or if it fails, the screen reads them
    const speak = (t) => { if (!live()) return; said += (said ? ' ' : '') + t; voiced = voiced.then(async () => {
      if (!live()) return; let data = null;
      if (voice && me.who && voice.ready()) try { data = await voice.sound(t, ctl.signal, me.who); } catch {}
      if (live()) emit({ state: 'speak', text: t, ...(data ? { data: data.toString('base64') } : {}) });
    }); };
    // what the app itself has to say (something was opened) needs no model
    if (fixed) speak(fixed); let held = false; const tell = (t) => { if (!CLAIM.test(t.replace(/\u2019/g, "'"))) return speak(t); if (!held) speak('I have not saved or started anything. Say it as: remind me to, and then what and when.'); held = true; };
    const r = fixed && !rest ? { ok: true } : await talk({ model: model(), system: TALK + (opener && opener.on() ? OPENS : SHUT) + (jobs ? JOBS : '') + (fixed ? `\nThe app has just done this for what they said: "${fixed}" Do not repeat it. Answer only the other things they asked for.` : ''), // after something was opened the model sees only what is left of the sentence, so it does not talk about the opening again
      history: left ? [...me.history.slice(0, -1), { role: 'user', text: left }] : me.history, signal: ctl.signal, onText: (d) => { const x = cut(pending + d); pending = x.rest; x.parts.forEach(tell); const o = !said && opening(pending); if (o) { pending = o.rest; tell(o.part); } } });
    if (c !== me) return;
    if (!ctl.signal.aborted) { if (!r.ok) return me.talked ? trouble(me, r.text) : end(r.text); me.bad = 0; if (pending.trim()) tell(pending.trim()); if (!said) speak('Sorry, I have nothing for that. Say it another way?'); await voiced; if (live()) emit({ state: 'turn' }); if (c !== me) return; }
    if (said) me.history.push({ role: 'model', text: said }); // after an interruption it remembers what it got to say
    me.history.splice(0, Math.max(0, me.history.length - KEEP));
  }
  return {
    active: () => !!c,
    // who: the natural voice to use, or nothing for the voice of Windows chosen on the screen
    start(who = 'heart') {
      if (jobs) jobs.forget(); if (c) return { error: 'A call is already running.' };
      const me = c = { who, history: [{ role: 'user', text: '(The person just called you. Say hello and ask what you can do for them, in one short sentence. You know nothing about their day, so do not mention it.)' }], at: now(), ctl: new AbortController() };
      me.watch = setInterval(() => { if (c === me && now() - me.at > QUIET_END) end('The call ended because nothing happened for 5 minutes.'); }, 10000); if (me.watch.unref) me.watch.unref();
      emit({ state: 'begin', talk: true, local: true });
      if (opener) opener.warm(); if (voice && voice.warm && who) voice.warm();
      // the hello also loads the model and checks the speech files, before the person says anything
      const ctl = me.ctl; speech.check().then(() => { if (c !== me) return; emit({ state: 'live' }); return reply(me, ctl); }).catch((e) => { if (c === me) end(e.message); });
      return { ok: true };
    },
    async hear(data) {
      const me = c; if (!me || typeof data !== 'string' || data.length > 3000000 || !/^UklGR[A-Za-z0-9+/]+={0,2}$/.test(data)) return;
      hush(); const ctl = me.ctl = new AbortController(); me.at = now(); me.talked = true; emit({ state: 'think' });
      try {
        const words = await speech.words(Buffer.from(data, 'base64'), ctl.signal);
        if (c !== me || ctl.signal.aborted) return;
        if (!words) return emit({ state: 'unheard' });
        emit({ state: 'heard', text: words }); me.history.push({ role: 'user', text: words });
        const job = jobs ? await jobs.hear(words) : null; if (c !== me || ctl.signal.aborted) return; if (job && job.say) return await reply(me, ctl, job.say);
        const done = opener ? await opener.open((job && job.words) || words, { signal: ctl.signal, step: (t) => { if (c === me) emit({ state: 'doing', text: t }); } }) : null;
        if (c !== me || ctl.signal.aborted) return;
        if (done && done.opened && jobs) jobs.opened();
        await reply(me, ctl, done ? done.say : '', !!(done && done.rest), (done && done.left) || '');
      } catch (e) { if (c === me && !ctl.signal.aborted) { if (e.runtime) end(e.message + ' Press "Set up TorinAI" in Settings to get it.'); else trouble(me, e.message); } }
    },
    hush() { if (c) { c.at = now(); hush(); } },
    stop: (text) => end(text),
  };
}
module.exports = { createLocalCall, cut, opening, TALK };
