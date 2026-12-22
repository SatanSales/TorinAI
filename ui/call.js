// The phone button, and the small strip the floating bar turns into during a Live guide call: the microphone, the voice, pictures of the one
// shared window, and Mute, Pause and End. Nothing is recorded. The words of the AI are shown only as text.
(() => {
  const phone = $('call'); phone.onclick = () => { if (work) window.utils.open('guide'); else window.api.layout('work', 'guide'); };
  window.utils.onChange(() => { if (window.utils.ready()) phone.style.display = window.utils.isOn('guide') ? '' : 'none'; });
  if (work) return;
  const { el, button } = window.utils, strip = el('section'), dot = el('span', 'cdot'), title = el('b'), words = el('p'), row = el('div', 'cbtns'); strip.id = 'callstrip'; strip.setAttribute('aria-label', 'Live guide call'); words.setAttribute('aria-live', 'polite');
  const top = el('div', 'ctop'); top.append(dot, title);
  let c = null; const say = (s, t) => { dot.dataset.s = s; title.textContent = t; };
  const mute = button('Mute', () => { if (!c) return; c.mute = !c.mute; paint(); }), pause = button('Pause sharing', () => { if (!c) return; c.pause = !c.pause; window.api.guide('pause', c.pause); if (!c.pause) c.base = null; paint(); }), stop = button('End call', () => window.api.guide('stop'), 'cend');
  row.append(mute, pause, stop); strip.append(top, words, row); card.appendChild(strip);
  function paint() { if (!c) return; mute.textContent = c.mute ? 'Unmute' : 'Mute'; pause.textContent = c.pause ? 'Share again' : 'Pause sharing'; mute.setAttribute('aria-pressed', String(!!c.mute)); pause.setAttribute('aria-pressed', String(!!c.pause)); if (c.live) say(c.pause ? 'off' : 'on', c.pause ? 'Sharing is paused' : 'Sharing: ' + c.name); fit(); }

  // ---------- sound in and out ----------
  async function ears(me) {
    me.mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); if (c !== me) return drop(me);
    me.in = new AudioContext({ sampleRate: 16000 }); const src = me.in.createMediaStreamSource(me.mic), p = me.in.createScriptProcessor(2048, 1, 1), none = me.in.createGain(); none.gain.value = 0;
    p.onaudioprocess = (e) => { if (c !== me) return; const f = e.inputBuffer.getChannelData(0), o = new Int16Array(f.length); if (!me.mute) for (let i = 0; i < f.length; i++) o[i] = Math.max(-1, Math.min(1, f[i])) * 32767; window.api.guide('audio', o.buffer); };
    src.connect(p); p.connect(none); none.connect(me.in.destination); me.proc = p;
  }
  function play(me, data) {
    const bin = atob(data), n = bin.length >> 1; if (!n) return; const b = me.out.createBuffer(1, n, 24000), f = b.getChannelData(0); for (let i = 0; i < n; i++) { const v = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8); f[i] = (v > 32767 ? v - 65536 : v) / 32768; }
    const s = me.out.createBufferSource(); s.buffer = b; s.connect(me.out.destination); const t = Math.max(me.next, me.out.currentTime + .04); s.start(t); me.next = t + b.duration; me.playing.add(s); s.onended = () => me.playing.delete(s);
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
  function drop(me) { clearInterval(me.eye); for (const s of [me.mic, me.see]) if (s) s.getTracks().forEach((t) => { t.onended = null; t.stop(); }); if (me.proc) me.proc.onaudioprocess = null; for (const x of [me.in, me.out]) if (x && x.state !== 'closed') x.close().catch(() => {}); if (me.video) me.video.srcObject = null; }
  async function begin(m) {
    if (c) { hush(c); drop(c); } const me = c = { name: m.name, next: 0, playing: new Set(), was: miniOn, out: new AudioContext({ sampleRate: 24000 }), fresh: true };
    words.textContent = ''; body.classList.add('oncall'); setMini(true); say('wait', 'Calling…'); paint();
    try { await ears(me); } catch { if (c === me) window.api.guide('stop', 'TorinAI could not use a microphone. Plug one in, or allow desktop apps to use it in Windows Settings, Privacy, Microphone.'); return; }
    if (c !== me) return; try { await eyes(me); } catch { if (c === me) window.api.guide('stop', 'That window could not be shared. Open it, then choose it again.'); }
  }
  function finish(m) { const me = c; c = null; if (me) { hush(me); drop(me); } body.classList.remove('oncall'); setMini(me ? me.was : false); if (m.text) addMsg(m.text, 'err'); else addMsg('The call has ended.', 'fresh'); }
  window.api.on('guide', (m) => {
    if (!m || typeof m !== 'object') return; if (m.state === 'begin') return begin(m); if (m.state === 'end') return finish(m); const me = c; if (!me) return;
    if (m.state === 'live') { me.live = true; paint(); } else if (m.state === 'again') { me.live = false; me.sent = null; say('wait', 'Connecting again…'); }
    else if (m.state === 'audio') play(me, m.data); else if (m.state === 'flush') { hush(me); me.fresh = true; }
    else if (m.state === 'words' && m.who === 'guide') { if (me.fresh) { words.textContent = ''; me.fresh = false; } words.textContent = (words.textContent + m.text).slice(-600); words.scrollTop = words.scrollHeight; fit(); }
    else if (m.state === 'turn') me.fresh = true;
  });
})();
