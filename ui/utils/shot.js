utility({ id: 'shot', name: 'Screenshot', about: 'Ask about your screen', icon: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', place: 'button',
  settings: [{ key: 'hide', label: 'Leave TorinAI out of the picture', type: 'toggle', value: true }],
  preview(box, me) { box.appendChild(me.el('div', 'ptext', me.can('screen') ? 'Ready. One press takes one picture.' : 'Needs your permission first.')); },
  open(box, me) { box.append(me.el('p', 'ulead', 'Takes one picture of your screen and puts it in the message box. You see it before anything is sent.'), me.button('Take a screenshot', () => { setView('chat'); $('shot').click(); }, 'on')); } });
