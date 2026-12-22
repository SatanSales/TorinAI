// The Audio panel itself is ui/audio.js; this is its card, page, settings and permission.
utility({ id: 'audio', name: 'Audio', about: 'What is playing on this PC', icon: 'M5 20V11M12 20V4M19 20v-6', place: 'panel',
  settings: [{ key: 'bars', label: 'Moving bars', type: 'toggle', value: true }],
  preview(box, me) { const p = window.audioPanel; box.appendChild(me.el('div', 'ptext', !me.can('media') ? 'Needs your permission first.' : p.isOpen() ? 'The panel is showing on the right.' : 'The panel is hidden.')); },
  open(box, me) {
    const p = window.audioPanel, t = me.el('p', 'ulead', 'Shows the song or video that is playing on this PC, in a panel on the right.'), row = me.el('div', 'chips');
    const show = () => { row.textContent = ''; if (!me.can('media')) row.appendChild(me.button('Allow and show', async () => { if (await me.allow('media')) p.set(true); show(); }, 'on')); else row.appendChild(me.button(p.isOpen() ? 'Hide the panel' : 'Show the panel', () => { p.set(!p.isOpen()); show(); }, 'on')); };
    box.append(t, row); show();
  } });
