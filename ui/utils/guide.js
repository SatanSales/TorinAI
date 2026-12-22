// Live guide: choosing the one window to share and starting the call. The call itself is ui/call.js (the small strip) and src/guide.js.
utility({ id: 'guide', name: 'Live guide', about: 'A call that walks you through it', icon: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2zM15 4a5 5 0 0 1 5 5',
  settings: [{ key: 'speak', label: 'Say the next step by itself when the window changes', type: 'toggle', value: true }, { key: 'mark', label: 'Mark where to click', type: 'toggle', value: true }],
  place: 'call',
  preview(box, me) { box.appendChild(me.el('div', 'ptext', 'Share one window, say what you want to do, and TorinAI talks you through it one step at a time. You do the clicking.')); },
  open(box, me) {
    let picked = null, off = false; const goal = me.el('input', 'ggoal'), tiles = me.el('div', 'gtiles'), note = me.el('div', 'fnote'), row = me.el('div', 'chips'); note.setAttribute('role', 'status');
    goal.type = 'text'; goal.maxLength = 300; goal.placeholder = 'What do you want to do? You can also just say it on the call.'; goal.setAttribute('aria-label', 'What do you want to do?');
    const go = me.button('Start call', async () => { if (!picked) return; go.disabled = true; note.textContent = 'Starting the call…'; const r = await me.run('start', { id: picked, goal: goal.value }); if (off) return; if (r && r.error) fail(r); else note.textContent = 'The call is running in the small strip.'; go.disabled = !picked; }, 'on'); go.disabled = true;
    const fail = (r) => { note.textContent = r.error + ' '; if (r.setup) note.appendChild(me.button('Open Settings', () => setView('settings'))); };
    const find = me.button('Choose a window', async () => {
      note.textContent = 'Looking for open windows…'; const r = await me.run('windows'); if (off) return; if (!r || r.error) return fail(r || { error: 'That did not work.' });
      find.textContent = 'Look again'; tiles.textContent = ''; picked = null; go.disabled = true; note.textContent = r.windows.length ? 'Click the window TorinAI should see. It sees only that one.' : 'No other window is open. Open the one you need help with, then look again.';
      for (const w of r.windows) { const b = me.button('', () => { picked = w.id; go.disabled = false; for (const x of tiles.children) x.setAttribute('aria-pressed', String(x === b)); note.textContent = 'Ready. TorinAI will see only: ' + w.name; }, 'gtile'), im = me.el('img'); im.alt = ''; if (w.picture) im.src = w.picture; b.append(im, me.el('span', '', w.name)); b.title = w.name; b.setAttribute('aria-pressed', 'false'); tiles.appendChild(b); }
    });
    row.append(find, go);
    box.append(me.el('p', 'ulead', 'Pick one window and start the call. TorinAI looks at it, tells you one step at a time and marks where to click. It never clicks or types for you.'), goal, row, note, tiles,
      me.el('p', 'dim', 'During a call your voice and pictures of that one window go to the AI service your Google key is from. On the free plan it may use them to improve its products, so close private things first. TorinAI keeps no recording.'));
    return () => { off = true; };
  } });
