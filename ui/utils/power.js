(() => {
  const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), day = (t) => (new Date(t).toDateString() === new Date().toDateString() ? '' : ' tomorrow');
  const left = (t) => { const s = Math.max(0, Math.round((t - Date.now()) / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? h + ' h ' + m + ' min' : m ? m + ' min ' + (m < 5 ? (s % 60) + ' s' : '') : s + ' s'; };
  // "20", "20 min", "2h", "1 h 30", "1:30" -> whole minutes, or 0
  const read = (text) => { const t = text.trim().toLowerCase(); let m = /^(\d{1,4})\s*(?:m|min|mins|minutes?)?$/.exec(t); if (m) return +m[1]; m = /^(\d{1,2})\s*(?:h|hours?|hrs?|:)\s*(?:(\d{1,2})\s*(?:m|min|mins|minutes?)?)?$/.exec(t); return m ? m[1] * 60 + (+m[2] || 0) : 0; };
  utility({ id: 'power', name: 'Shutdown timer', about: 'Turn this PC off later', icon: 'M12 3v9M6.500 6.500a8 8 0 1 0 11 0',
    settings: [],
    preview(box, me) {
      let at = 0; const t = me.el('div', 'ptext'); box.append(t); const show = () => { t.textContent = at > Date.now() ? 'Shuts down at ' + clock(at) + day(at) + ', in ' + left(at) + '.' : 'Pick a time, and this PC turns itself off.'; };
      const load = async () => { if (me.can('shutdown')) at = (await me.run('get')).at || 0; show(); }; load(); const beat = setInterval(show, 1000), end = me.listen(load); return () => { clearInterval(beat); end(); };
    },
    open(box, me) {
      let at = 0; const now = me.el('div', 'pwnow'), big = me.el('b'), small = me.el('span', 'dim'), row = me.el('div', 'inrow pwrow'), pick = me.el('select'), own = me.el('input'), hint = me.el('div', 'dim pwhint'), note = me.el('div', 'fnote'), acts = me.el('div', 'chips'); note.setAttribute('role', 'status');
      for (const [v, text] of [['15', '15 minutes'], ['30', '30 minutes'], ['45', '45 minutes'], ['60', '60 minutes'], ['', 'My own time']]) { const o = me.el('option', '', text); o.value = v; pick.append(o); } pick.value = '30'; pick.setAttribute('aria-label', 'Shut down in');
      own.type = 'text'; own.maxLength = 12; own.value = '30'; own.placeholder = 'Minutes, or 1h 30m'; own.setAttribute('aria-label', 'Your own time, in minutes');
      const good = () => { const m = read(own.value); return m >= 1 && m <= 1440 ? m : 0; };
      const say = (t) => { note.textContent = t || ''; }, go = me.button('Schedule shutdown', () => plan(), 'on'), off = me.button('Cancel shutdown', () => cancel(), 'danger');
      const paint = () => {
        const on = at > Date.now(), m = good(); now.dataset.on = on; big.textContent = on ? 'Shuts down at ' + clock(at) + day(at) : 'No shutdown planned here'; small.textContent = on ? 'in ' + left(at) : '';
        go.textContent = on ? 'Change the time' : 'Schedule shutdown'; go.disabled = !m; off.textContent = on ? 'Cancel shutdown' : 'Cancel any shutdown'; off.title = on ? '' : 'Also calls off one that another program planned'; const t = Date.now() + m * 60000; hint.textContent = m ? 'That is at ' + clock(t) + day(t) + '.' : own.value.trim() ? 'Type a time from 1 minute to 24 hours, like 20, 90 or 1h 30m.' : 'Type the minutes.';
      };
      pick.onchange = () => { if (pick.value) own.value = pick.value; else { own.value = ''; own.focus(); } paint(); };
      own.oninput = () => { const m = String(read(own.value)); pick.value = [...pick.options].some((o) => o.value === m) ? m : ''; paint(); }; own.onkeydown = (e) => { if (e.key === 'Enter' && good()) { e.preventDefault(); plan(); } };
      const load = async () => { if (me.can('shutdown')) at = (await me.run('get')).at || 0; else at = 0; paint(); };
      async function plan() { const m = good(); if (!m) return; go.disabled = true; const r = await me.run('plan', { minutes: m }); if (r.at) at = r.at; say(r.error || 'Planned. It also happens when TorinAI is closed.'); if (r.error) await load(); paint(); }
      async function cancel() { off.disabled = true; const r = await me.run('cancel'); off.disabled = false; if (!r.error) at = 0; say(r.error || (r.none ? 'No shutdown was planned.' : 'Cancelled. This PC stays on.')); paint(); }
      row.append(pick, own, go); now.append(big, small); acts.append(off);
      box.append(me.el('p', 'ulead', 'Choose a time, or type your own in the box.'), now, row, hint, acts, note, me.el('p', 'pwwarn', 'Save your work first. When the time is up, Windows closes every program, and anything not saved is lost. TorinAI warns you 5 minutes before if it is open.'));
      paint(); load(); const beat = setInterval(paint, 1000), end = me.listen(load); return () => { clearInterval(beat); end(); };
    } });
})();
