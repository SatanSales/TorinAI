// The phone button (a voice call with TorinAI, nothing else), and the small strip the floating bar turns into during a call: the microphone, the
// voice, Mute and End call. A Live guide call (started under Utilities) uses the same strip and adds pictures of the one shared window and Pause.
// Nothing is recorded. The words of the AI are shown only as text.
(() => {
  const phone = $('call'), ASK = ['Use your microphone during a call', 'Only while a call is running. Your voice goes to the AI service your Google key is from, and TorinAI answers out loud. It does not see your screen. On the free plan the service may use calls to improve its products. TorinAI keeps no recording.'];
  let dialing = false;
  const show = (on) => { phone.dataset.s = on ? 'on' : 'off'; phone.title = on ? 'End the call' : 'Call TorinAI and talk'; phone.setAttribute('aria-label', on ? 'End the call' : 'Call TorinAI'); };
  phone.onclick = async () => {
    if (phone.dataset.s === 'on') return window.api.guide('stop'); if (dialing) return; dialing = true;
    try {
      let r = await window.api.call();
      if (r && r.ask) { if (!(await window.utils.question('TorinAI', ASK, 'in Settings, Chats and voice', () => window.api.setSettings({ calls: true })))) return; r = await window.api.call(); }
      if (r && r.error) { const e = addMsg(r.error, 'err'); if (r.setup) actions(e, [['Open Settings', goSettings]]); }
    } catch { addMsg('The call could not start. Try again.', 'err'); } finally { dialing = false; }
  };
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

  // ten times a second on a voice call: who is talking, how loud, and the time
  function pulse(me) {
    if (c !== me || !me.live) return; const talking = me.playing.size > 0; let loud = me.mute ? 0 : me.loud || 0;
    if (talking) { me.ear.getFloatTimeDomainData(me.wave); let s = 0; for (const v of me.wave) s += v * v; loud = Math.sqrt(s / me.wave.length) * 5; }
    const t = Date.now(); if (!me.since) me.since = t; say(talking || !me.mute ? 'on' : 'off', 'TorinAI'); strip.dataset.who = talking ? 'torin' : me.mute ? 'mute' : 'you'; clock.textContent = (talking ? '' : me.mute ? 'Muted, ' : 'Listening, ') + time(t - me.since);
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
    p.onaudioprocess = (e) => { if (c !== me) return; const f = e.inputBuffer.getChannelData(0), o = new Int16Array(f.length); let sum = 0; if (!me.mute) for (let i = 0; i < f.length; i++) { o[i] = Math.max(-1, Math.min(1, f[i])) * 32767; sum += f[i] * f[i]; } me.loud = Math.sqrt(sum / f.length) * 7; window.api.guide('audio', o.buffer); };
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
  function drop(me) { clearInterval(me.eye); clearInterval(me.beat); film.pause(); film.removeAttribute('src'); for (const s of [me.mic, me.see]) if (s) s.getTracks().forEach((t) => { t.onended = null; t.stop(); }); if (me.proc) me.proc.onaudioprocess = null; for (const x of [me.in, me.out]) if (x && x.state !== 'closed') x.close().catch(() => {}); if (me.video) me.video.srcObject = null; }
  async function begin(m) {
    if (c) { hush(c); drop(c); } const me = c = { name: m.name, talk: m.talk === true, next: 0, playing: new Set(), was: miniOn, out: new AudioContext({ sampleRate: 24000 }), fresh: true };
    show(true); words.textContent = clock.textContent = ''; strip.dataset.who = ''; if (me.talk) meet(me); body.classList.add('oncall'); setMini(true); say('wait', 'Calling…'); paint();
    try { await ears(me); } catch { if (c === me) window.api.guide('stop', 'TorinAI could not use a microphone. Plug one in, or allow desktop apps to use it in Windows Settings, Privacy, Microphone.'); return; }
    if (c !== me || me.talk) return; try { await eyes(me); } catch { if (c === me) window.api.guide('stop', 'That window could not be shared. Open it, then choose it again.'); }
  }
  function finish(m) { const me = c; c = null; show(false); if (me) { hush(me); drop(me); } body.classList.remove('oncall'); setMini(me ? me.was : false); if (m.text) addMsg(m.text, 'err'); else addMsg(me && me.talk && me.since ? 'The call has ended after ' + time(Date.now() - me.since) + '.' : 'The call has ended.', 'fresh'); }
  window.api.on('guide', (m) => {
    if (!m || typeof m !== 'object') return; if (m.state === 'begin') return begin(m); if (m.state === 'end') return finish(m); const me = c; if (!me) return;
    if (m.state === 'live') { me.live = true; paint(); } else if (m.state === 'again') { me.live = false; me.sent = null; say('wait', 'Connecting again…'); clock.textContent = ''; }
    else if (m.state === 'audio') play(me, m.data); else if (m.state === 'flush') { hush(me); me.fresh = true; }
    else if (m.state === 'words' && m.who === 'guide') { if (me.fresh) { words.textContent = ''; me.fresh = false; } words.textContent = (words.textContent + m.text).slice(-600); words.scrollTop = words.scrollHeight; fit(); }
    else if (m.state === 'turn') me.fresh = true;
  });
})();
