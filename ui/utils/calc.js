(() => {
  // works sums out step by step; nothing typed is ever run as code
  function sum(text) {
    const t = text.replace(/\s+/g, '').replace(/[×x]/gi, '*').replace(/÷/g, '/').replace(/,(?=\d{3}(\D|$))/g, '').replace(/π|pi/gi, 'P').replace(/sqrt|√/gi, 'S').match(/\d+\.?\d*(e[+-]?\d+)?|\.\d+|[-+*/^%()PS]/g) || [];
    if (t.join('') !== text.replace(/\s+/g, '').replace(/[×x]/gi, '*').replace(/÷/g, '/').replace(/,(?=\d{3}(\D|$))/g, '').replace(/π|pi/gi, 'P').replace(/sqrt|√/gi, 'S') || !t.length || t.length > 200) return NaN; let i = 0;
    const atom = () => { const k = t[i++]; let v; if (k === '(') { v = add(); if (t[i++] !== ')') v = NaN; } else if (k === 'P') v = Math.PI; else if (k === 'S') v = Math.sqrt(atom()); else v = /^[\d.]/.test(k || '') ? parseFloat(k) : NaN; while (t[i] === '%') { v /= 100; i++; } return v; };
    const sign = () => { if (t[i] === '-') { i++; return -sign(); } if (t[i] === '+') { i++; return sign(); } const a = atom(); if (t[i] === '^') { i++; return Math.pow(a, sign()); } return a; };
    const mul = () => { let a = sign(); while (t[i] === '*' || t[i] === '/' || t[i] === '(' || t[i] === 'P' || t[i] === 'S') { const o = t[i]; if (o === '*' || o === '/') i++; const b = sign(); a = o === '/' ? a / b : a * b; } return a; };
    const add = () => { let a = mul(); while (t[i] === '+' || t[i] === '-') { const o = t[i++], b = mul(); a = o === '+' ? a + b : a - b; } return a; };
    const v = add(); return i === t.length ? v : NaN;
  }
  window.workOut = sum;
  const say = (v, me) => (Number.isFinite(v) ? Number(v.toPrecision(14)).toLocaleString(undefined, { maximumFractionDigits: +me.settings.places }) : '');
  utility({ id: 'calc', name: 'Calculator', about: 'Sums, with history', icon: 'M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01',
    settings: [{ key: 'places', label: 'Digits after the point', type: 'select', value: '6', options: [['2', '2'], ['4', '4'], ['6', '6'], ['10', '10']] }],
    preview(box, me) { const h = (me.data || [])[0]; box.append(me.el('div', 'psum', h ? h.q : '12 × 8'), me.el('div', 'pclock', h ? say(h.a, me) : '96')); },
    open(box, me) {
      const list = (me.data || []).slice(), i = me.el('input', 'calcin'), out = me.el('div', 'bigclock'), pad = me.el('div', 'pad'), hist = me.el('ul', 'todos'); i.type = 'text'; i.maxLength = 200; i.placeholder = 'Type a sum, like 120 * 1.07'; i.setAttribute('aria-label', 'Sum');
      const live = () => { const v = sum(i.value); out.textContent = say(v, me) || (i.value ? '…' : '0'); return v; };
      const go = () => { const v = live(); if (!Number.isFinite(v)) { out.textContent = i.value ? 'That is not a sum I can work out' : '0'; return; } list.unshift({ q: i.value.trim(), a: v }); list.length = Math.min(list.length, 50); me.save(list); i.value = String(Number(v.toPrecision(14))); show(); };
      i.oninput = live; i.onkeydown = (e) => { if (e.key === 'Enter') go(); };
      for (const k of ['7', '8', '9', '÷', '(', '4', '5', '6', '×', ')', '1', '2', '3', '-', '%', '0', '.', 'C', '+', '=']) pad.appendChild(me.button(k, () => { if (k === '=') go(); else if (k === 'C') { i.value = ''; live(); } else { i.value += k; live(); } i.focus(); }, k === '=' ? 'on' : ''));
      const show = () => { hist.textContent = ''; for (const h of list) { const li = me.el('li'); li.append(me.button(h.q + ' = ' + say(h.a, me), () => { i.value = h.q; live(); i.focus(); }, 'hist')); hist.appendChild(li); } };
      const w = me.el('div', 'calc'), l = me.el('div'); l.append(i, out, pad); w.append(l, hist); box.appendChild(w); live(); show(); i.focus();
    } });
})();
