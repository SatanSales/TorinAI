// The phone button (a voice call with TorinAI, nothing else), and the small strip the floating bar turns into during a call: the microphone, the
// voice, Mute and End call. A Live guide call (started under Utilities) uses the same strip and adds pictures of the one shared window and Pause.
// Nothing is recorded. The words of the AI are shown only as text.
(() => {
  const phone = $('call'), ASK = ['Use your microphone during a call', 'Only while a call is running. Your voice goes to the AI service your Google key is from, and TorinAI answers out loud. It does not see your screen. On the free plan the service may use calls to improve its products. TorinAI keeps no recording.'];
  const MINE = ['Use your microphone during a call', 'It listens from the start of the call until you click to stop or end the call, also while you use other windows. Anything it can hear counts, a video or another person too. Your words are written down and answered on this PC, and a voice of Windows reads the answer. Nothing is sent anywhere, and TorinAI keeps no recording.'];
  let dialing = false;
  const show = (on) => { phone.dataset.s = on ? 'on' : 'off'; phone.title = on ? 'End the call' : 'Call TorinAI and talk'; phone.setAttribute('aria-label', on ? 'End the call' : 'Call TorinAI'); };
  const dial = async () => {
    if (phone.dataset.s === 'on') return window.api.guide('stop'); if (dialing) return; dialing = true;
    try {
      const who = window.naturalVoice(); let r = await window.api.call(false, who);
      // a call that stays on this PC asks its own question, and its yes does not count for the other kind
      if (r && r.ask && r.local) { if (!(await window.utils.question('TorinAI', MINE, 'in Settings, Chats and voice', () => true))) return; r = await window.api.call(true, who); }
      else if (r && r.ask) { if (!(await window.utils.question('TorinAI', ASK, 'in Settings, Chats and voice', () => window.api.setSettings({ calls: true })))) return; r = await window.api.call(false, who); }
      if (r && r.error) { const e = addMsg(r.error, 'err'); if (r.setup) actions(e, [['Open Settings', goKeys]]); }
    } catch { addMsg('The call could not start. Try again.', 'err'); } finally { dialing = false; }
  }; phone.onclick = dial;
  // two choices about calls that live on this screen only
  const kept = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v === '1'; } catch { return d; } }; for (const [id, k, d] of [['cueson', 'torin-cues', true], ['bargeon', 'torin-barge', false]]) { $(id).checked = kept(k, d); $(id).onchange = () => { try { localStorage.setItem(k, $(id).checked ? '1' : '0'); } catch {} }; }
  window.api.getSettings().then((s) => { $('keyson').checked = s.shortcut !== false; if (s.keys) $('keysname').textContent = s.keys.replace('Control', 'Ctrl').replace(/\+/g, ' + ') + ' starts a call from any program, while TorinAI runs (also hidden in the tray)'; $('winon').checked = s.atStart === true; }).catch(() => {}); $('keyson').onchange = () => window.api.setSettings({ shortcut: $('keyson').checked }); $('winon').onchange = () => window.api.setSettings({ atStart: $('winon').checked });
  const time = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  show(false); window.api.on('guide', (m) => { if (m && m.state === 'allowed') $('callson').checked = m.on === true; });
  if (work) { window.api.on('guide', (m) => { if (!m) return; if (m.state === 'begin') show(true); else if (m.state === 'end') { show(false); if (m.text) addMsg(m.text, 'err'); } }); return; }
  const { el, button } = window.utils, strip = el('section'), dot = el('span', 'cdot'), title = el('b'), words = el('p'), row = el('div', 'cbtns'); strip.id = 'callstrip'; strip.setAttribute('aria-label', 'Call'); words.setAttribute('aria-live', 'polite');
  // on a voice call the strip also shows who is there: the samurai, sound bars that move with whoever is talking, and how long it has been
  const face = el('span', 'cface'), film = el('video'), icon = el('img'), clock = el('span', 'ctime'), waves = el('span', 'cwaves'), bars = [0, 1, 2, 3, 4].map(() => waves.appendChild(el('i'))); film.muted = film.loop = film.playsInline = true; icon.src = '../assets/icon.png'; icon.alt = ''; face.append(film, icon); for (const x of [face, waves]) x.setAttribute('aria-hidden', 'true');
  const top = el('div', 'ctop'); top.append(dot, face, title, waves, clock);
  let c = null; const say = (s, t) => { dot.dataset.s = s; title.textContent = t; };
  const mute = button('Mute', () => { if (!c) return; c.mute = !c.mute; paint(); }), pause = button('Pause sharing', () => { if (!c) return; c.pause = !c.pause; window.api.guide('pause', c.pause); if (!c.pause) c.base = null; paint(); }), stop = button('End call', () => window.api.guide('stop'), 'cend');
  row.append(mute, pause, stop); strip.append(top, words, row); card.appendChild(strip);
  function paint() { if (!c) return; mute.textContent = c.mute ? 'Unmute' : 'Mute'; pause.textContent = c.pause ? 'Share again' : 'Pause sharing'; mute.setAttribute('aria-pressed', String(!!c.mute)); pause.setAttribute('aria-pressed', String(!!c.pause)); strip.classList.toggle('talk', !!c.talk); pause.hidden = !!c.talk; if (c.live && c.talk) pulse(c); else if (c.live) say(c.pause ? 'off' : 'on', c.pause ? 'Sharing is paused' : 'Sharing: ' + c.name); fit(); }

  // ---------- a call on this PC: one click and then just talk; a short silence ends your turn; the answer is read by a voice on this PC ----------
  const talkKey = button('Click to talk', () => {}, 'chold'); talkKey.hidden = true; row.insertBefore(talkKey, stop);
  const quiet = () => window.speechSynthesis.cancel();
  function speak(text) {
    const u = new SpeechSynthesisUtterance(text), mine = speechSynthesis.getVoices().filter((v) => v.localService); let n = ''; try { n = localStorage.getItem('torin-voice') || ''; } catch {}
    const v = mine.find((x) => x.name === n) || mine.find((x) => x.lang.startsWith('en')) || mine[0]; if (v) u.voice = v; u.rate = 1.08; speechSynthesis.speak(u);
  }
  // a turn is over after about 1.3 s of silence (10 pieces of 128 ms), so a pause before "then" does not split a request. While TorinAI thinks or talks, the microphone is not listened to, so it never hears itself
  const SILENCE = 10, MOST = 470, BEFORE = 3, AFTER = 500;
  const busy = (me) => me.busy || me.playing.size > 0 || speechSynthesis.speaking;
  const reset = (me) => { me.pieces = []; me.spoke = 0; me.still = 0; me.holding = false; };
  function label(me) { const t = !me.open ? 'Click to talk' : busy(me) ? 'Click to interrupt' : 'Listening… click to stop'; if (talkKey.textContent !== t) talkKey.textContent = t; talkKey.setAttribute('aria-pressed', String(!!me.open)); }
  // a short quiet tone: higher when it starts to listen, one tick when your turn was heard
  function tone(me, hz, ms) { if (!kept('torin-cues', true) || me.out.state === 'closed') return; const o = me.out.createOscillator(), g = me.out.createGain(), t = me.out.currentTime; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05, t + .01); g.gain.linearRampToValueAtTime(0, t + ms / 1000); o.connect(g); g.connect(me.out.destination); o.start(t); o.stop(t + ms / 1000 + .02); }
  function press() {
    const me = c; if (!me || !me.local || !me.live || !me.mic) return;
    if (busy(me)) { quiet(); hush(me); window.api.guide('hush'); me.busy = false; me.thinking = false; me.fresh = true; me.open = true; me.deaf = 0; } else me.open = !me.open;
    if (me.open) { tone(me, 660, 90); me.deaf = Date.now() + 180; } reset(me); label(me);
  }
  // each piece from the microphone: speech is what is clearly louder than the room has been
  function heed(me, o, rms) {
    // talking over the natural voice stops it, if the person chose that: clearly loud for about half a second
    if (me.open && me.playing.size && kept('torin-barge', false)) { me.over = rms > Math.max(.05, me.floor * 8) ? (me.over || 0) + 1 : 0; if (me.over >= 4) { me.over = 0; press(); } return; }
    if (!me.open || busy(me)) { if (me.open) me.deaf = Date.now() + AFTER; return reset(me); }
    if (Date.now() < me.deaf) return;
    const loud = rms > Math.max(.012, me.floor * 3);
    me.floor = rms < me.floor ? rms : me.floor + (rms - me.floor) * (loud ? .002 : .05);
    me.pieces.push(o); if (loud) { me.spoke++; me.still = 0; } else me.still++;
    if (!me.spoke) { if (me.pieces.length > BEFORE) me.pieces.shift(); return; }
    me.holding = true;
    if (me.still >= SILENCE || me.pieces.length >= MOST) { if (me.spoke >= 3) send(me); else reset(me); }
  }
  function send(me) {
    const n = me.pieces.reduce((a, p) => a + p.length, 0), b = new ArrayBuffer(44 + n * 2), d = new DataView(b), put = (o, t) => [...t].forEach((x, i) => d.setUint8(o + i, x.charCodeAt(0)));
    put(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); put(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 16000, true); d.setUint32(28, 32000, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); put(36, 'data'); d.setUint32(40, n * 2, true);
    let at = 44; for (const p of me.pieces) for (const x of p) { d.setInt16(at, x, true); at += 2; }
    reset(me); tone(me, 990, 45);
    let s = ''; const bytes = new Uint8Array(b); for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
    me.busy = true; me.thinking = true; me.fresh = true; window.api.guide('say', btoa(s)); label(me);
  }
  talkKey.addEventListener('click', press);
  window.addEventListener('keydown', (e) => { if (e.code === 'Space' && c && c.local && !e.ctrlKey && !e.altKey) { e.preventDefault(); if (!e.repeat) press(); } });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space' && c && c.local) e.preventDefault(); });

  // what the person is connected to: the model on this PC, or a service over the internet with their key
  const via = (me) => (me.local ? 'Local' : 'API');
  // ten times a second on a voice call: who is talking, how loud, and the time
  function pulse(me) {
    if (c !== me || !me.live) return; const talking = me.playing.size > 0 || (me.local && speechSynthesis.speaking); let loud = me.mute || (me.local && !me.holding) ? 0 : me.loud || 0; if (me.local) label(me);
    if (talking && me.local && !me.playing.size) loud = .45; else if (talking) { me.ear.getFloatTimeDomainData(me.wave); let s = 0; for (const v of me.wave) s += v * v; loud = Math.sqrt(s / me.wave.length) * 5; }
    const t = Date.now(); if (!me.since) me.since = t; say(talking || !me.mute ? 'on' : 'off', 'TorinAI · ' + via(me)); strip.dataset.who = talking ? 'torin' : me.mute ? 'mute' : 'you'; clock.textContent = (talking ? '' : me.local ? (me.holding ? 'Listening, ' : me.thinking ? 'Got it, thinking, ' : !me.open ? 'Not listening, ' : 'Your turn, ') : me.mute ? 'Muted, ' : 'Listening, ') + time(t - me.since);
    bars.forEach((b, i) => { b.style.transform = 'scaleY(' + Math.max(.14, Math.min(1, loud * (.75 + .5 * Math.abs(Math.sin(t / 130 + i * 1.7))))).toFixed(2) + ')'; });
  }
  function meet(me) { // the samurai of the chosen theme, or the icon where he is switched off
    const him = body.classList.contains('hasavatar'); film.hidden = !him; icon.hidden = him; if (him) { const t = document.documentElement.dataset.theme; film.src = '../assets/samurai/idle-' + (['winter', 'gilded', 'emerald'].includes(t) ? t : 'autumn') + '.webm'; if (!matchMedia('(prefers-reduced-motion: reduce)').matches) film.play().catch(() => {}); }
    me.ear = me.out.createAnalyser(); me.ear.fftSize = 512; me.wave = new Float32Array(512); me.ear.connect(me.out.destination); me.beat = setInterval(() => pulse(me), 100);
  }

  // ---------- sound in and out ----------
  async function ears(me) {
    me.mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); if (c !== me) return drop(me);
    me.in = new AudioContext({ sampleRate: 16000 }); const src = me.in.createMediaStreamSource(me.mic), p = me.in.createScriptProcessor(2048, 1, 1), none = me.in.createGain(); none.gain.value = 0;
    p.onaudioprocess = (e) => { if (c !== me) return; const f = e.inputBuffer.getChannelData(0), o = new Int16Array(f.length); let sum = 0; if (!me.mute) for (let i = 0; i < f.length; i++) { o[i] = Math.max(-1, Math.min(1, f[i])) * 32767; sum += f[i] * f[i]; } const rms = Math.sqrt(sum / f.length); me.loud = rms * 7;
      // on this PC nothing is kept unless listening was switched on, and a minute at most
      if (me.local) heed(me, o, rms); else window.api.guide('audio', o.buffer); };
    src.connect(p); p.connect(none); none.connect(me.in.destination); me.proc = p;
  }
  function play(me, data) {
    const bin = atob(data), n = bin.length >> 1; if (!n) return; const b = me.out.createBuffer(1, n, 24000), f = b.getChannelData(0); for (let i = 0; i < n; i++) { const v = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8); f[i] = (v > 32767 ? v - 65536 : v) / 32768; }
    const s = me.out.createBufferSource(); s.buffer = b; s.connect(me.ear || me.out.destination); const t = Math.max(me.next, me.out.currentTime + .04); s.start(t); me.next = t + b.duration; me.playing.add(s); s.onended = () => me.playing.delete(s);
  }
  const hush = (me) => { for (const s of me.playing) try { s.stop(); } catch {} me.playing.clear(); me.next = 0; };

  // ---------- pictures of the shared window: one a second at most, fewer while nothing moves ----------
  const GW = 96, GH = 54, small = document.createElement('canvas'), big = document.createElement('canvas'); small.width = GW; small.height = GH; const sx = small.getContext('2d', { willReadFrequently: true });
  const differ = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 14) n++; return n; };
  async function eyes(me) {
    me.see = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 } }); if (c !== me) return drop(me);
    const v = me.video = document.createElement('video'); v.muted = true; v.srcObject = me.see; me.see.getVideoTracks()[0].onended = () => { if (c === me) window.api.guide('gone'); }; await v.play();
    me.eye = setInterval(() => look(me), 500);
  }
  function look(me) {
    const v = me.video; if (c !== me || me.pause || !me.live || !v.videoWidth) return;
    sx.drawImage(v, 0, 0, GW, GH); const d = sx.getImageData(0, 0, GW, GH).data, g = new Uint8Array(GW * GH); for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 10;
    const t = Date.now(), moved = me.last ? differ(g, me.last) : 999, since = t - (me.sentAt || 0);
    if ((!me.sent || differ(g, me.sent) > 0 || since > 5000) && since >= 950) {
      const size = v.videoWidth + 'x' + v.videoHeight; if (size !== me.size) { me.size = size; window.api.guide('size', { w: v.videoWidth, t: v.videoHeight }); }
      const k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)); big.width = Math.round(v.videoWidth * k); big.height = Math.round(v.videoHeight * k); big.getContext('2d').drawImage(v, 0, 0, big.width, big.height);
      window.api.guide('frame', big.toDataURL('image/jpeg', .72).split(',')[1]); me.sent = g; me.sentAt = t;
    }
    // a change counts once it has settled: something is different from the last time TorinAI spoke up, and it stopped moving. The new picture goes first.
    if (!me.base) me.base = g; else if (moved < 2 && differ(g, me.base) >= 3 && me.sent && differ(g, me.sent) < 2) { me.base = g; window.api.guide('changed'); }
    me.last = g;
  }

  // ---------- the call ----------
  function drop(me) { if (me.local) quiet(); me.holding = false; clearInterval(me.eye); clearInterval(me.beat); film.pause(); film.removeAttribute('src'); for (const s of [me.mic, me.see]) if (s) s.getTracks().forEach((t) => { t.onended = null; t.stop(); }); if (me.proc) me.proc.onaudioprocess = null; for (const x of [me.in, me.out]) if (x && x.state !== 'closed') x.close().catch(() => {}); if (me.video) me.video.srcObject = null; }
  async function begin(m) {
    if (c) { hush(c); drop(c); } const me = c = { name: m.name, talk: m.talk === true, local: m.local === true, pieces: [], open: m.local === true, busy: true, spoke: 0, still: 0, floor: .004, deaf: 0, next: 0, playing: new Set(), was: miniOn, out: new AudioContext({ sampleRate: 24000 }), fresh: true };
    show(true); words.textContent = clock.textContent = ''; strip.dataset.who = ''; if (me.talk) meet(me); body.classList.add('oncall'); setMini(true); say('wait', me.talk ? 'Calling… ' + via(me) : 'Calling…'); paint(); mute.hidden = me.local; talkKey.hidden = !me.local;
    try { await ears(me); } catch { if (c === me) window.api.guide('stop', 'TorinAI could not use a microphone. Plug one in, or allow desktop apps to use it in Windows Settings, Privacy, Microphone.'); return; }
    if (c !== me || me.talk) return; try { await eyes(me); } catch { if (c === me) window.api.guide('stop', 'That window could not be shared. Open it, then choose it again.'); }
  }
  function finish(m) { const me = c; c = null; show(false); if (me) { hush(me); drop(me); } body.classList.remove('oncall'); setMini(me ? me.was : false); if (m.text) addMsg(m.text, 'err'); else addMsg(me && me.talk && me.since ? 'The call has ended after ' + time(Date.now() - me.since) + '.' : 'The call has ended.', 'fresh'); }
  window.api.on('guide', (m) => {
    if (!m || typeof m !== 'object') return; if (m.state === 'dial') { if (!c) dial(); return; } if (m.state === 'press') return press(); if (m.state === 'begin') return begin(m); if (m.state === 'end') return finish(m); const me = c; if (!me) return;
    if (m.state === 'live') { me.live = true; paint(); } else if (m.state === 'again') { me.live = false; me.sent = null; say('wait', 'Connecting again…'); clock.textContent = ''; }
    else if (m.state === 'audio') play(me, m.data); else if (m.state === 'flush') { hush(me); me.fresh = true; }
    else if (m.state === 'words' && m.who === 'guide') { if (me.fresh) { words.textContent = ''; me.fresh = false; } words.textContent = (words.textContent + m.text).slice(-600); words.scrollTop = words.scrollHeight; fit(); }
    else if (m.state === 'turn') { me.fresh = true; me.busy = false; me.thinking = false; }
    else if (m.state === 'doing') { words.textContent = (words.textContent + ' ▸ ' + m.text + '.').trim().slice(-600); words.scrollTop = words.scrollHeight; me.fresh = false; fit(); }
    else if (m.state === 'think') me.thinking = true; else if (m.state === 'heard') { words.textContent = 'You: ' + m.text; me.fresh = true; fit(); }
    else if (m.state === 'unheard') { me.thinking = false; me.busy = false; words.textContent = 'I did not catch that. Say it again.'; fit(); }
    else if (m.state === 'speak' && me.local) { me.thinking = false; if (me.fresh) { words.textContent = ''; me.fresh = false; } words.textContent = (words.textContent + ' ' + m.text).trim().slice(-600); words.scrollTop = words.scrollHeight; fit(); if (m.data) play(me, m.data); else speak(m.text); }
  });
})();
