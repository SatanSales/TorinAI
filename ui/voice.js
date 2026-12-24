// Voice typing (press the microphone, talk, press again: the words land in the message box, nothing is sent by itself) and reading answers aloud.
// Reading aloud uses the voices of this PC. Voice typing sends the recording to an AI service the person has a key for, and it is not kept.
(() => {
  const mic = $('mic'); let rec = null, stopT = null, wait = false, meter = null;
  // how loud the voice is right now (0 to 1), only while voice typing is on; the scene behind the window moves with it
  window.voiceLevel = () => { if (!meter) return 0; meter.an.getFloatTimeDomainData(meter.data); let s = 0; for (const v of meter.data) s += v * v; return Math.min(1, Math.sqrt(s / meter.data.length) * 7); };
  function measure(st) { try { const ctx = new AudioContext(), an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(st).connect(an); meter = { ctx, an, data: new Float32Array(an.fftSize) }; } catch { meter = null; } }
  function unmeasure() { if (meter) meter.ctx.close().catch(() => {}); meter = null; }
  const look = (s) => { mic.dataset.s = s; mic.title = { on: 'Stop and write it down', wait: 'Writing it down…', off: 'Voice typing: press, talk, press again' }[s]; mic.setAttribute('aria-label', mic.title); mic.disabled = s === 'wait'; cmd.placeholder = { on: 'Listening… press the microphone again when you are done', wait: 'Writing it down…', off: 'Ask anything…' }[s]; };
  // the recording as plain 16 kHz sound, a format every service reads
  async function wav(blob) {
    const ctx = new AudioContext({ sampleRate: 16000 }); let b; try { b = await ctx.decodeAudioData(await blob.arrayBuffer()); } finally { ctx.close(); }
    const s = b.getChannelData(0), v = new DataView(new ArrayBuffer(44 + s.length * 2)); const put = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    put(0, 'RIFF'); v.setUint32(4, 36 + s.length * 2, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); put(36, 'data'); v.setUint32(40, s.length * 2, true);
    let top = 0; for (let i = 0; i < s.length; i++) { const x = Math.max(-1, Math.min(1, s[i])); top = Math.max(top, Math.abs(x)); v.setInt16(44 + i * 2, x * 32767, true); }
    return { seconds: b.duration, quiet: top < .008, data: (await asUrl(new Blob([v.buffer]))).split(',')[1] };
  }
  const say = (t, fix) => { const el = addMsg(t, 'err'); if (fix) actions(el, [['Open Settings', goSettings]]); };
  async function finish(blob) {
    look('wait');
    try {
      const w = await wav(blob);
      if (w.seconds < .4) return;
      if (w.quiet) return say('The microphone heard nothing. Check in Windows Settings that the right microphone is chosen and switched on.');
      const r = await window.api.transcribe(w.data);
      if (!r || !r.ok) return say((r && r.error) || 'That could not be written down. Try again.', r && r.setup);
      cmd.value = (cmd.value.trim() ? cmd.value.trimEnd() + ' ' : '') + r.text; cmd.dispatchEvent(new Event('input')); cmd.focus();
    } catch { say('That could not be written down. Try again.'); } finally { look('off'); }
  }
  mic.onclick = async () => {
    if (wait) return; if (rec) return rec.stop(); if (current.voice === false) return say(hasKey ? 'Voice typing needs a key from a service that understands speech. The free Google key in Settings can do it.' : 'Voice typing needs a key first. The free Google key in Settings can do it.', true); // said before the talking, not after
    if (!(await window.utils.allow('voice', 'microphone'))) return;
    hush(); wait = true;
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true }), parts = [], r = new MediaRecorder(st);
      r.ondataavailable = (e) => parts.push(e.data); r.onstop = () => { clearTimeout(stopT); unmeasure(); st.getTracks().forEach((t) => t.stop()); rec = null; finish(new Blob(parts, { type: r.mimeType })); };
      r.start(); rec = r; measure(st); look('on'); stopT = setTimeout(() => r.state === 'recording' && r.stop(), (+window.utils.setting('voice', 'seconds') || 120) * 1000);
    } catch { say('TorinAI could not use a microphone. Plug one in, or allow desktop apps to use it in Windows Settings, Privacy, Microphone.'); look('off'); } finally { wait = false; }
  };
  window.api.on('hidden', () => { if (rec) rec.stop(); hush(); }); // closing or switching the window ends both; being covered by another window does not
  window.api.on('guide', (m) => { if (m && m.state === 'begin') { if (rec) rec.stop(); hush(); } }); // a call needs the microphone and the quiet
  look('off');

  // ---------- reading aloud ----------
  let reading = null;
  const tell = (what, long = 0) => window.dispatchEvent(new CustomEvent('reading', { detail: { do: what, long } })); // for the character on the command bar
  // a natural voice made on this PC, where its files are there; otherwise the voices of Windows
  const NATURAL = [['heart', 'Heart (female)'], ['puck', 'Puck (male)']];
  let natural = false, sound = null, turn = 0;
  const stored = () => { try { return localStorage.getItem('torin-voice') || ''; } catch { return ''; } };
  const voices = () => speechSynthesis.getVoices().filter((v) => v.localService);
  const chosen = () => voices().find((v) => v.name === stored()) || null;
  // which natural voice is in use: none when a voice of Windows was picked
  window.naturalVoice = () => (!natural || stored() === 'windows' || chosen() ? '' : stored() === 'natural:puck' ? 'puck' : 'heart');
  function silence() { turn++; speechSynthesis.cancel(); if (sound) { sound.close().catch(() => {}); sound = null; } }
  function hush() { silence(); if (reading) { tell('stop'); reading.textContent = 'Read aloud'; reading = null; } }
  function windows(bits, done) {
    const v = chosen(); let last;
    for (const t of bits) { last = new SpeechSynthesisUtterance(t); if (v) last.voice = v; last.onstart = () => tell('start'); last.onboundary = (e) => tell('word', e.charLength || 5); speechSynthesis.speak(last); }
    if (!last) return done(); last.onend = done;
  }
  // one sentence is made while the one before it is heard
  async function speak(bits, done) {
    const who = window.naturalVoice(), mine = turn; if (!who) return windows(bits, done);
    const out = sound = new AudioContext({ sampleRate: 24000 }); let next = 0, last = null;
    for (let i = 0; i < bits.length; i++) {
      const r = await window.api.say(bits[i], who); if (mine !== turn) return;
      if (!r || r.data === null) return windows(bits.slice(i), done);
      const bin = atob(r.data), n = bin.length >> 1; if (!n) continue; const b = out.createBuffer(1, n, 24000), f = b.getChannelData(0);
      for (let j = 0; j < n; j++) { const x = bin.charCodeAt(j * 2) | (bin.charCodeAt(j * 2 + 1) << 8); f[j] = (x > 32767 ? x - 65536 : x) / 32768; }
      const src = out.createBufferSource(); src.buffer = b; src.connect(out.destination); const t = Math.max(next, out.currentTime + .05); src.start(t); next = t + b.duration; last = src; tell('start'); tell('word', bits[i].length);
    }
    const end = () => { if (mine === turn) done(); }; if (!last) return end(); setTimeout(end, Math.max(0, next - out.currentTime) * 1000 + 100);
  }
  window.readAloud = (text, b) => {
    const again = reading === b; hush(); if (again) return;
    if (!window.naturalVoice() && !voices().length) { say('This PC has no voice installed. Add one in Windows Settings, Time and language, Speech.'); return; }
    reading = b; b.textContent = 'Stop reading';
    const bits = (text.match(/[^.!?\n]+[.!?]*\s*/g) || [text]).map((t) => t.trim()).filter(Boolean);
    speak(bits, () => { if (reading === b) hush(); }).catch(() => hush());
  };
  const pick = $('voice');
  const list = () => {
    pick.textContent = ''; if (natural) for (const [id, name] of NATURAL) option(pick, 'natural:' + id, name);
    option(pick, natural ? 'windows' : '', 'Standard voice of this PC'); for (const v of voices()) option(pick, v.name, v.name);
    pick.value = window.naturalVoice() ? 'natural:' + window.naturalVoice() : chosen() ? chosen().name : natural ? 'windows' : '';
  };
  speechSynthesis.onvoiceschanged = list; list(); window.api.say('').then((r) => { natural = !!(r && r.ready); list(); }).catch(() => {});
  pick.onchange = () => { try { localStorage.setItem('torin-voice', pick.value); } catch {} hush(); speak(['Hi, I am TorinAI.'], () => {}).catch(() => {}); };
})();
