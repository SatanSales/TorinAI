// What is playing, in the instrument strip of the floating bar: cover, title, moving bars and play / pause. Same permission as the Audio panel, and only while the bar is in sight.
(() => {
  if (work) return;
  const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  const box = el('div'), cover = el('span', 'hcover'), text = el('span', 'htext'), title = el('b'), artist = el('span'), bars = el('canvas'), play = el('button'); box.id = 'hmedia'; box.hidden = true; play.id = 'hplay'; play.type = 'button'; bars.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), shape = document.createElementNS('http://www.w3.org/2000/svg', 'path'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.append(shape); play.append(svg);
  text.append(title, artist); box.append(cover, text, bars, play); $('bdash').prepend(box);
  const can = () => window.utils.can('audio', 'media') && window.utils.isOn('audio'), inSight = () => can() && !document.hidden && body.classList.contains('desk') && !body.classList.contains('mini') && !body.classList.contains('oncall');
  let now = null, art = null, told = false, later = null, last = 0; const level = new Float32Array(7);
  const ear = window.makeEar({ wanted: () => inSight() && !!now && now.playing && window.utils.setting('audio', 'bars') !== false, onChange: () => { box.classList.toggle('nobars', !ear.on()); }, onStart: () => requestAnimationFrame(paint) });
  function paint(t) {
    const x = bars.getContext('2d'); if (!ear.on()) { x.clearRect(0, 0, bars.width, bars.height); return; }
    requestAnimationFrame(paint); if (t - last < 33) return; last = t; ear.read(level); const w = bars.width = 34, h = bars.height = 22; x.fillStyle = getComputedStyle(bars).color; level.forEach((v, i) => { const y = Math.max(2, Math.round(v * h)); x.fillRect(i * 5, h - y, 3, y); });
  }
  function draw() {
    const s = now || {}; box.hidden = !can() || !s.title; title.textContent = s.title || ''; artist.textContent = s.artist || ''; text.title = [s.title, s.artist].filter(Boolean).join(', ');
    if ((s.art || '') !== art) { art = s.art || ''; cover.textContent = ''; if (art) { const im = el('img'); im.alt = ''; im.onerror = () => im.remove(); im.src = 'data:image/' + (art.startsWith('/9j/') ? 'jpeg' : 'png') + ';base64,' + art; cover.append(im); } }
    shape.setAttribute('d', s.playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4v16l13-8z'); play.title = s.playing ? 'Pause' : 'Play'; play.setAttribute('aria-label', play.title); ear.sync();
  }
  function sync() {
    clearTimeout(later); if (inSight()) { if (!told) { told = true; window.api.media('on'); } } else if (told) later = setTimeout(() => { told = false; now = null; window.api.media('off'); draw(); }, can() ? 4000 : 0);
    draw();
  }
  play.onclick = () => { if (now) { now = { ...now, playing: !now.playing }; draw(); } window.api.media('toggle'); };
  window.api.on('media', (s) => { now = s; draw(); }); window.utils.onChange((id) => { if (!id || id === 'audio') sync(); }); document.addEventListener('visibilitychange', sync);
  let was = ''; new MutationObserver(() => { const c = ['desk', 'mini', 'oncall'].map((n) => body.classList.contains(n)).join(); if (c !== was) { was = c; sync(); } }).observe(body, { attributes: true, attributeFilter: ['class'] });
  sync();
})();
