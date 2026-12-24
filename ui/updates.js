// "New versions" in Settings, and one line in the chat when a new version is ready.
(() => {
  const text = $('updtext'), look = $('updcheck'), now = $('updnow'), auto = $('updauto'); let told = '';
  function show(u) {
    if (!u) return; const v = window.appVersion || '';
    text.textContent = 'You have version ' + v + '. ' + ({ code: 'This copy runs from the code, so it does not update by itself.', checking: 'Looking for a new version…', getting: 'Getting version ' + u.version + '… ' + u.percent + '%', ready: 'Version ' + u.version + ' is ready. It installs when you quit TorinAI, or right now.', latest: 'That is the newest one.', failed: 'Could not look for a new version. Check your internet and try again later.' }[u.state] || '');
    look.hidden = u.state === 'code'; look.disabled = ['checking', 'getting', 'ready'].includes(u.state); now.hidden = u.state !== 'ready'; auto.disabled = u.state === 'code';
    if (u.state === 'ready' && told !== u.version) { $('updgrp').open = true; told = u.version; actions(addMsg('A new version of TorinAI is ready. It installs by itself when you quit.', 'fresh'), [['Restart now', () => window.api.update('install')]]); }
  }
  look.onclick = () => window.api.update('check'); now.onclick = () => window.api.update('install'); auto.onchange = () => window.api.setSettings({ autoUpdate: auto.checked });
  window.api.on('update', show); const load = () => window.api.getUpdate().then((u) => { auto.checked = u.auto; show(u); }).catch(() => {}); window.addEventListener('settings', load); if (window.appVersion) load();
})();
