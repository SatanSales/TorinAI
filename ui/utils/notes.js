utility({ id: 'notes', name: 'Notes', about: 'Quick notes', icon: 'M5 3h11l3 3v15H5zM8 9h8M8 13h8M8 17h5',
  settings: [{ key: 'size', label: 'Text size', type: 'select', value: 'normal', options: [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']] }],
  preview(box, me) { const n = (me.data || [])[0]; box.appendChild(me.el('div', 'ptext', n && n.text ? n.text.slice(0, 220) : 'Write something down.')); },
  open(box, me) {
    let list = (me.data || []).slice(), at = 0; const side = me.el('div', 'nlist'), area = me.el('textarea', 'narea size-' + me.settings.size); area.maxLength = 50000; area.placeholder = 'Write here. It saves by itself.'; area.setAttribute('aria-label', 'Note');
    const save = () => me.save(list), name = (n) => n.text.trim().split('\n')[0].slice(0, 40) || 'New note';
    const show = () => { side.textContent = ''; side.appendChild(me.button('+ New note', () => { list.unshift({ text: '' }); at = 0; save(); show(); area.focus(); }, 'on'));
      list.forEach((n, i) => { const r = me.el('div', 'nrow'), b = me.button(name(n), () => { at = i; show(); area.focus(); }), x = me.button('×', (b2) => { if (b2.textContent === '×' && n.text.trim()) { b2.textContent = 'Delete?'; setTimeout(() => { b2.textContent = '×'; }, 4000); return; } list.splice(i, 1); at = 0; save(); show(); }, 'nx'); x.setAttribute('aria-label', 'Delete note'); if (i === at) b.setAttribute('aria-current', 'true'); r.append(b, x); side.appendChild(r); });
      area.value = list[at] ? list[at].text : ''; };
    let t = null; area.oninput = () => { if (!list.length) { list = [{ text: '' }]; at = 0; } list[at].text = area.value; clearTimeout(t); t = setTimeout(() => { t = null; save(); const b = side.querySelectorAll('.nrow button:first-child')[at]; if (b) b.textContent = name(list[at]); else show(); }, 300); };
    const w = me.el('div', 'notes'); w.append(side, area); box.appendChild(w); show(); area.focus();
    return () => { if (t) { clearTimeout(t); save(); } };
  } });
