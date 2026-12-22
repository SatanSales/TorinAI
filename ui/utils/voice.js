utility({ id: 'voice', name: 'Voice typing', about: 'Talk instead of typing', icon: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21', place: 'button',
  settings: [{ key: 'seconds', label: 'Stop by itself after', type: 'select', value: '120', options: [['30', '30 seconds'], ['60', '1 minute'], ['120', '2 minutes']] }],
  preview(box, me) { box.appendChild(me.el('div', 'ptext', me.can('microphone') ? 'Ready. Press the microphone and talk.' : 'Needs your permission first.')); },
  open(box, me) { box.append(me.el('p', 'ulead', 'Press the microphone, talk, and press it again. Your words land in the message box and are not sent by themselves.'), me.button('Start talking', () => { setView('chat'); $('mic').click(); }, 'on')); } });
