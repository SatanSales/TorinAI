utility({ id: 'todo', name: 'To-do', about: 'Things to get done', icon: 'M4 6l2 2 3-4M12 6h8M4 13l2 2 3-4M12 13h8M4 20l2 2 3-4M12 20h8',
  settings: [{ key: 'hide', label: 'Hide finished things', type: 'toggle', value: false }],
  preview(box, me) { const left = (me.data || []).filter((t) => !t.done); if (!left.length) { box.appendChild(me.el('div', 'ptext', me.data && me.data.length ? 'All done.' : 'Nothing to do yet.')); return; } for (const t of left.slice(0, 4)) box.appendChild(me.el('div', 'ptodo', t.text)); if (left.length > 4) box.appendChild(me.el('div', 'pmore', '+ ' + (left.length - 4) + ' more')); },
  open(box, me) {
    const list = (me.data || []).slice(), form = me.el('div', 'inrow'), i = me.el('input'), ul = me.el('ul', 'todos'); i.type = 'text'; i.maxLength = 300; i.placeholder = 'Add something and press Enter'; i.setAttribute('aria-label', 'New thing to do');
    const add = () => { const t = i.value.trim(); if (!t) return; list.unshift({ text: t, done: false }); i.value = ''; me.save(list); show(); i.focus(); };
    i.onkeydown = (e) => { if (e.key === 'Enter') add(); }; form.append(i, me.button('Add', add, 'on'));
    const show = () => { ul.textContent = ''; list.forEach((t, n) => { if (t.done && me.settings.hide) return; const li = me.el('li', t.done ? 'done' : ''), l = me.el('label'), c = me.el('input'), x = me.button('×', () => { list.splice(n, 1); me.save(list); show(); }, 'nx'); x.setAttribute('aria-label', 'Remove: ' + t.text); c.type = 'checkbox'; c.checked = t.done; c.onchange = () => { t.done = c.checked; me.save(list); show(); }; l.append(c, me.el('span', '', t.text)); li.append(l, x); ul.appendChild(li); }); if (!ul.children.length) ul.appendChild(me.el('li', 'dim', 'Nothing here.')); };
    box.append(form, ul); show(); i.focus();
  } });
