// The Audio panel in the full window: what is playing on this PC, with controls. The bars follow the real sound; nothing is recorded or sent.
(() => {
  if (!work) return;
  const rail = $('rail');
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const NS = 'http://www.w3.org/2000/svg';
  const icon = (d, box = '0 0 24 24') => { const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', box); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.appendChild(p); return s; };
  const button = (id, title, d) => { const b = make('button'); b.type = 'button'; b.id = id; b.title = title; b.setAttribute('aria-label', title); b.appendChild(icon(d)); return b; };

  const pixels = window.pixels;

  // ---------- the parts ----------
  const panel = make('section'); panel.id = 'audiop'; panel.setAttribute('aria-label', 'Audio');
  const head = make('h4'), name = make('span', 'aname', 'AUDIO'), x = make('button', null, '×'); x.type = 'button'; x.id = 'audiox'; x.title = 'Hide the audio panel'; x.setAttribute('aria-label', x.title); head.append(name, x);
  const inner = make('div', 'ab'), title = make('div', 'atitle'), artist = make('div', 'aartist'), row = make('div', 'arow'), cover = make('div', 'acover'), bars = make('canvas', 'abars');
  const ask = make('button', 'on', 'Allow'); ask.type = 'button'; ask.id = 'aallow'; ask.onclick = () => window.utils.allow('audio', 'media');
  bars.setAttribute('aria-hidden', 'true'); row.append(cover, bars);
  const slider = (id, label, max) => { const s = make('input'); s.type = 'range'; s.id = id; s.min = 0; s.max = max; s.step = 1; s.setAttribute('aria-label', label); return s; };
  const seek = slider('aseek', 'Position in the song', 100), times = make('div', 'atimes'), t1 = make('span'), t2 = make('span'); times.append(t1, t2);
  const ctl = make('div', 'actl'), prev = button('aprev', 'Previous', 'M4 5h2v14H4zM20 5v14L8 12z'), play = button('aplay', 'Play', 'M7 4v16l13-8z'), next = button('anext', 'Next', 'M18 5h2v14h-2zM4 5v14l12-7z'); ctl.append(prev, play, next);
  const state = make('div', 'astate'), word = make('b', null, ''); state.append(icon('M3 14h4v7H3zM10 8h4v13h-4zM17 12h4v9h-4z'), word);
  const volume = make('div', 'avol'), vol = slider('avolume', 'Volume of this PC', 100); volume.title = 'Volume of this PC'; volume.append(icon('M3 9v6h4l6 5V4L7 9zM16 8.5a5 5 0 0 1 0 7M18.5 6a9 9 0 0 1 0 12'), vol);
  const gate = make('div', 'agate');
  inner.append(title, artist, ask, row, seek, times, ctl, state, volume); panel.append(head, inner, gate); rail.append(panel);

  // ---------- showing what is playing ----------
  let now = null, closed = false, drawn = '', artShown = null, holdSeek = 0, holdVol = 0;
  try { closed = localStorage.getItem('torin-audio') === '0'; } catch {}
  const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const fill = (s) => s.style.setProperty('--at', (s.max > 0 ? (s.value / s.max) * 100 : 0) + '%');
  const allowed = () => window.utils.can('audio', 'media');
  function lettering() {
    const s = now || {}, no = window.utils.ready() && !allowed(), t = no ? 'Not allowed yet' : s.off ? 'Not available' : s.title || 'Nothing playing', a = no ? 'TorinAI shows what is playing only if you say so.' : s.off ? 'Windows did not share what is playing.' : s.title ? s.artist : 'Start a song or video and it shows up here.';
    const key = [t, a, inner.clientWidth, body.className.replace(/busy|welcoming/g, '')].join('|'); if (key === drawn || !inner.clientWidth) return; drawn = key;
    if (body.classList.contains('desk')) { pixels(name, 'AUDIO', { size: 11, scale: 2, lines: 1, weight: 700 }); pixels(title, t, { size: 13, scale: 2, lines: 2 }); } else { name.textContent = 'Audio'; title.textContent = t; }
    artist.textContent = a; artist.title = a;
  }
  function draw() {
    const s = now || {}, has = !!s.title;
    lettering(); ask.style.display = window.utils.ready() && !allowed() ? '' : 'none';
    panel.classList.toggle('none', !has); panel.classList.toggle('still', !s.playing);
    if ((s.art || '') !== artShown) { artShown = s.art || ''; cover.textContent = ''; if (artShown) { const im = make('img'); im.alt = 'Cover'; im.onerror = () => im.remove(); im.src = 'data:image/' + (artShown.startsWith('/9j/') ? 'jpeg' : 'png') + ';base64,' + artShown; cover.appendChild(im); } }
    seek.disabled = !s.canSeek; seek.style.visibility = times.style.visibility = s.len ? '' : 'hidden'; seek.max = s.len || 1;
    if (Date.now() > holdSeek) seek.value = s.pos || 0;
    t1.textContent = clock(+seek.value); t2.textContent = '-' + clock(Math.max(0, (s.len || 0) - seek.value)); fill(seek);
    for (const b of [prev, play, next]) b.disabled = !has;
    play.querySelector('path').setAttribute('d', s.playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4v16l13-8z'); play.title = s.playing ? 'Pause' : 'Play'; play.setAttribute('aria-label', play.title);
    word.textContent = has ? (s.playing ? 'Playing' : 'Paused') : 'Quiet';
    volume.style.display = s.vol == null ? 'none' : ''; if (s.vol != null && Date.now() > holdVol) vol.value = s.vol; fill(vol);
  }
  window.api.on('media', (s) => { now = s; draw(); sound(); });
  play.onclick = () => { if (now) { now = { ...now, playing: !now.playing }; draw(); } window.api.media('toggle'); }; prev.onclick = () => window.api.media('prev'); next.onclick = () => window.api.media('next');
  seek.oninput = () => { holdSeek = Date.now() + 2500; draw(); }; seek.onchange = () => { holdSeek = Date.now() + 2500; window.api.media('seek', +seek.value); };
  let volT = null; vol.oninput = () => { holdVol = Date.now() + 1500; fill(vol); clearTimeout(volT); volT = setTimeout(() => window.api.media('vol', +vol.value), 60); };

  // ---------- the bars: the real sound of this PC, measured in this window and thrown away ----------
  let ear = null, asking = false, failed = 0, lastFrame = 0; const N = 29, level = new Float32Array(N);
  async function listen() {
    if (ear || asking || failed > 2) return; asking = true;
    try {
      const st = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      st.getVideoTracks().forEach((t) => t.stop());
      if (!st.getAudioTracks().length) throw new Error('no sound');
      const ctx = new AudioContext(), an = ctx.createAnalyser(); an.fftSize = 4096; an.smoothingTimeConstant = .72; an.minDecibels = -85; an.maxDecibels = -18; ctx.createMediaStreamSource(st).connect(an);
      ear = { st, ctx, an, data: new Uint8Array(an.frequencyBinCount) }; st.getAudioTracks()[0].onended = deaf; failed = 0; if (!wanted()) deaf(); else requestAnimationFrame(paint);
    } catch { failed++; } finally { asking = false; panel.classList.toggle('nobars', !ear); }
  }
  function deaf() { if (!ear) return; const e = ear; ear = null; e.st.getTracks().forEach((t) => t.stop()); e.ctx.close().catch(() => {}); level.fill(0); }
  const wanted = () => !closed && allowed() && now && now.playing && window.utils.setting('audio', 'bars') !== false;
  const sound = () => { if (wanted()) listen(); else deaf(); };
  function paint(t) {
    if (!ear) { bars.getContext('2d').clearRect(0, 0, bars.width, bars.height); return; }
    requestAnimationFrame(paint); if (t - lastFrame < 33) return; lastFrame = t;
    const { an, data, ctx } = ear; an.getByteFrequencyData(data); const hz = ctx.sampleRate / an.fftSize;
    const w = bars.width = bars.clientWidth, h = bars.height = bars.clientHeight, g2 = bars.getContext('2d'), step = w / N; g2.fillStyle = getComputedStyle(panel).color;
    for (let i = 0; i < N; i++) { const a = 45 * Math.pow(300, i / N), b = 45 * Math.pow(300, (i + 1) / N); let top = 0; for (let k = Math.floor(a / hz); k <= Math.ceil(b / hz) && k < data.length; k++) top = Math.max(top, data[k]); level[i] = Math.max(top / 255, level[i] - .05); const y = Math.max(2, Math.round(level[i] * h)); g2.fillRect(Math.round(i * step), h - y, Math.max(2, Math.floor(step) - 2), y); }
  }
  window.audioLevels = () => (ear ? [...level] : null);

  // ---------- open and closed ----------
  const off = () => closed || (window.utils.ready() && !window.utils.isOn('audio'));
  const open = () => !off() && allowed() && window.innerWidth >= 860 && !document.hidden;
  let told = null, offT = null;
  function show() {
    const seen = !off() && window.innerWidth >= 860;
    rail.classList.toggle('empty', !seen); body.classList.toggle('nousage', !seen); $('audiobtn').setAttribute('aria-pressed', String(seen));
    // out of sight: stop, but only after a while, because another window often covers this one just for a moment
    clearTimeout(offT); $('audiobtn').style.display = window.utils.ready() && !window.utils.isOn('audio') ? 'none' : ''; if (!allowed()) { now = null; told = false; deaf(); }
    if (open()) { if (!told) { told = true; window.api.media('on'); } } else if (told) offT = setTimeout(() => { told = false; window.api.media('off'); deaf(); }, seen ? 15000 : 0);
    draw(); sound();
  }
  const set = (v) => { closed = v; try { localStorage.setItem('torin-audio', v ? '0' : '1'); } catch {} show(); };
  x.onclick = () => set(true); $('audiobtn').onclick = () => set(!closed);
  window.audioPanel = { isOpen: () => !off(), set: (v) => set(!v) }; window.utils.onChange((id) => { if (!id || id === 'audio') show(); });
  window.addEventListener('resize', show); document.addEventListener('visibilitychange', show); window.api.on('theme', () => setTimeout(() => { drawn = ''; draw(); }, 50));
  show();
})();
