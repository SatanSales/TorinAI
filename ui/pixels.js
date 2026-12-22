// Words drawn small and enlarged, so any text gets the pixel look without installing a font.
window.pixels = (into, text, { size, scale, lines = 1, weight = 400 }) => {
  const w = Math.floor((into.clientWidth || 260) / scale), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  const font = `${weight} ${size}px 'Cascadia Mono', Consolas, monospace`; x.font = font;
  const rows = []; let row = '';
  for (let word of text.split(/\s+/).filter(Boolean)) {
    if (row && x.measureText(row + ' ' + word).width <= w) { row += ' ' + word; continue; }
    if (row) rows.push(row);
    while (x.measureText(word).width > w && word.length > 1) { let n = word.length; while (n > 1 && x.measureText(word.slice(0, n)).width > w) n--; rows.push(word.slice(0, n)); word = word.slice(n); }
    row = word;
  }
  if (row) rows.push(row);
  if (rows.length > lines) { rows.length = lines; let last = rows[lines - 1]; while (last && x.measureText(last + '…').width > w) last = last.slice(0, -1); rows[lines - 1] = last + '…'; }
  const high = Math.ceil(size * 1.3); c.width = Math.max(1, w); c.height = Math.max(1, high * rows.length);
  x.font = font; x.textBaseline = 'middle'; x.fillStyle = getComputedStyle(into).color; rows.forEach((r, i) => x.fillText(r, 0, high * (i + .5)));
  const im = x.getImageData(0, 0, c.width, c.height); for (let i = 3; i < im.data.length; i += 4) im.data[i] = im.data[i] > 105 ? 255 : 0; x.putImageData(im, 0, 0);
  c.style.width = c.width * scale + 'px'; c.style.height = c.height * scale + 'px'; c.style.imageRendering = 'pixelated'; c.style.display = 'block';
  into.textContent = ''; into.appendChild(c); into.setAttribute('role', 'img'); into.setAttribute('aria-label', text); into.title = text;
};
