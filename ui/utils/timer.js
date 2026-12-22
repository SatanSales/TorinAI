(() => {
  const left = (me) => (me.alarm ? Math.max(0, Math.ceil((me.alarm.at - Date.now()) / 1000)) : 0);
  const clock = (s) => (s >= 3600 ? Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0');
  // counts on the screen only while it is shown; the alarm itself is one clock in the main process
  const ticking = (face, me, done) => { const go = () => { face.textContent = me.alarm ? clock(left(me)) : '0:00'; if (!me.alarm && t) { clearInterval(t); t = 0; if (done) done(); } }; let t = me.alarm ? setInterval(go, 250) : 0; go(); return () => clearInterval(t); };
  utility({ id: 'timer', name: 'Timer', about: 'Rings when time is up', icon: 'M12 8v5l3 2M9 2h6M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16z',
    settings: [{ key: 'sound', label: 'Play a sound', type: 'toggle', value: true }],
    preview(box, me) { const f = me.el('div', 'pclock'); box.appendChild(f); return ticking(f, me); },
    open(box, me) {
      const f = me.el('div', 'bigclock'), row = me.el('div', 'chips'), form = me.el('div', 'inrow'), i = me.el('input'), what = me.el('input'); let end = () => {};
      const start = (min) => { if (!(min > 0) || min > 1440) return; me.setAlarm({ at: Date.now() + min * 60000, text: what.value.trim() || 'Time is up' }); show(); };
      const show = () => { end(); end = ticking(f, me, show); row.textContent = ''; if (me.alarm) row.appendChild(me.button('Stop the timer', () => { me.setAlarm(null); show(); }, 'danger')); else for (const m of [1, 5, 10, 25, 60]) row.appendChild(me.button(m + ' min', () => start(m))); form.style.display = me.alarm ? 'none' : ''; };
      i.type = 'number'; i.min = 1; i.max = 1440; i.placeholder = 'Minutes'; i.setAttribute('aria-label', 'Minutes'); i.onkeydown = (e) => { if (e.key === 'Enter') start(+i.value); }; what.type = 'text'; what.maxLength = 100; what.placeholder = 'What for? (optional)'; what.setAttribute('aria-label', 'What for');
      form.append(what, i, me.button('Start', () => start(+i.value), 'on')); box.append(f, form, row); show(); return () => end();
    } });
})();
