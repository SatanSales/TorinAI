// Words drawn small and enlarged, so any text gets the pixel look without installing a font.
window.pixels = (into, text, { size, scale, lines = 1, weight = 400, center = false }) => {
  const w = Math.floor((into.clientWidth || 260) / scale), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  const font = `${weight} ${size}px 'Cascadia Mono', Consolas, monospace`; x.font = font;
  // plain letters sit on whole pixels, so every "a" looks the same; other scripts are drawn as they are, because their letters can join
  const grid = /^[\x20-\x7e\u00a0-\u024f\u2018-\u201d\u2026]*$/.test(text), step = Math.max(1, Math.round(x.measureText('M').width)), wide = (s) => (grid ? s.length * step : x.measureText(s).width);
  const rows = []; let row = '';
  for (let word of text.split(/\s+/).filter(Boolean)) {
    if (row && wide(row + ' ' + word) <= w) { row += ' ' + word; continue; }
    if (row) rows.push(row);
    while (wide(word) > w && word.length > 1) { let n = word.length; while (n > 1 && wide(word.slice(0, n)) > w) n--; rows.push(word.slice(0, n)); word = word.slice(n); }
    row = word;
  }
  if (row) rows.push(row);
  if (rows.length > lines) { rows.length = lines; let last = rows[lines - 1]; while (last && wide(last + '…') > w) last = last.slice(0, -1); rows[lines - 1] = last + '…'; }
  const high = Math.ceil(size * 1.3); c.width = Math.max(1, center ? w : Math.min(w, Math.ceil(Math.max(0, ...rows.map(wide))))); c.height = Math.max(1, high * rows.length);
  x.font = font; x.textBaseline = 'middle'; x.fillStyle = '#000'; rows.forEach((r, i) => { const y = Math.round(high * (i + .5)), from = center ? Math.max(0, Math.round((w - wide(r)) / 2)) : 0; if (grid) for (let k = 0; k < r.length; k++) x.fillText(r[k], from + k * step, y); else x.fillText(r, from, y); });
  const im = x.getImageData(0, 0, c.width, c.height); for (let i = 3; i < im.data.length; i += 4) im.data[i] = im.data[i] > 127 ? 255 : 0; x.putImageData(im, 0, 0);
  // drawn in black and coloured afterwards: Windows thickens light letters, which made some strokes twice as wide as others
  x.globalCompositeOperation = 'source-in'; x.fillStyle = getComputedStyle(into).color; x.fillRect(0, 0, c.width, c.height);
  c.style.width = c.width * scale + 'px'; c.style.height = c.height * scale + 'px'; c.style.imageRendering = 'pixelated'; c.style.display = 'block';
  into.textContent = ''; into.appendChild(c); into.setAttribute('role', 'img'); into.setAttribute('aria-label', text); into.title = text;
};
