utility({ id: 'sketch', name: 'Sketch', about: 'Draw, then ask about it', icon: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',
  settings: [{ key: 'paper', label: 'Paper', type: 'select', value: '#fbf6ea', options: [['#fbf6ea', 'Light'], ['#141011', 'Dark']] }],
  preview(box, me) { if (!me.data) { box.appendChild(me.el('div', 'ptext', 'An empty sheet.')); return; } const i = me.el('img', 'pfill'); i.alt = 'Your sketch'; i.src = me.data; box.appendChild(i); },
  open(box, me) {
    const W = 1200, H = 675, c = me.el('canvas', 'paper'), g = c.getContext('2d'), bar = me.el('div', 'chips'), undo = []; c.width = W; c.height = H; c.setAttribute('aria-label', 'Drawing sheet'); let color = me.settings.paper === '#141011' ? '#ffffff' : '#1b1b1b', size = 5, last = null, dirty = false;
    const blank = () => { g.fillStyle = me.settings.paper; g.fillRect(0, 0, W, H); }; blank(); if (me.data) { const i = new Image(); i.onload = () => { if (!dirty) g.drawImage(i, 0, 0, W, H); }; i.src = me.data; }
    const save = () => me.save(c.toDataURL('image/jpeg', .9)), at = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
    c.onpointerdown = (e) => { if (e.button) return; dirty = true; undo.push(g.getImageData(0, 0, W, H)); if (undo.length > 8) undo.shift(); c.setPointerCapture(e.pointerId); last = at(e); g.fillStyle = color; g.beginPath(); g.arc(last[0], last[1], size / 2, 0, 7); g.fill(); };
    c.onpointermove = (e) => { if (!last) return; const p = at(e); g.strokeStyle = color; g.lineWidth = size; g.lineCap = 'round'; g.beginPath(); g.moveTo(...last); g.lineTo(...p); g.stroke(); last = p; }; c.onpointerup = c.onpointercancel = () => { if (last) { last = null; save(); } };
    const mark = (cls, b) => { bar.querySelectorAll('.' + cls).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); };
    for (const [k, n] of [['#1b1b1b', 'Black'], ['#ffffff', 'White'], ['#d3301c', 'Red'], ['#f07a2b', 'Orange'], ['#2f7fe0', 'Blue'], ['#3a9b52', 'Green']]) { const b = me.button('', () => { color = k; mark('ink', b); }, 'ink'); b.style.background = k; b.title = n; b.setAttribute('aria-label', n); b.setAttribute('aria-pressed', String(k === color)); bar.appendChild(b); }
    for (const [n, s] of [['Thin', 5], ['Thick', 16]]) { const b = me.button(n, () => { size = s; mark('pen', b); }, 'pen'); b.setAttribute('aria-pressed', String(s === size)); bar.appendChild(b); }
    bar.append(me.button('Undo', () => { const u = undo.pop(); if (u) { g.putImageData(u, 0, 0); save(); } }), me.button('Clear', () => { undo.push(g.getImageData(0, 0, W, H)); dirty = true; blank(); save(); }), me.button('Ask about it', () => { setView('chat'); cmd.focus(); if (attached.length + reading >= 4) return addMsg('You can send up to 4 pictures at a time.', 'err'); const url = c.toDataURL('image/png'); attached.push({ url, data: url.slice(url.indexOf(',') + 1) }); renderThumbs(); }, 'on'));
    box.append(bar, c);
  } });
