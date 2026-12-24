// Entry point: starts TorinAI for real (tests use createApp from main.js directly).
const { app, dialog, Menu } = require('electron');
const path = require('path');
const { createApp } = require('./main');

app.setName('TorinAI');
app.setAppUserModelId(app.isPackaged ? require('../package.json').build?.appId || 'local.torinai.chat' : process.execPath); // so that Windows shows TorinAI's notifications
app.setPath('userData', path.join(app.getPath('appData'), 'TorinAI'));
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let a = null;
  app.on('second-instance', () => { if (a) a.show(); });
  app.whenReady().then(async () => { Menu.setApplicationMenu(null); a = createApp({ hidden: process.argv.includes('--quiet') }); await a.start(); })
    .catch((e) => { dialog.showErrorBox('TorinAI could not start', String(e && e.message || e)); app.quit(); });
  app.on('before-quit', () => { if (a) a.stop(); });
  app.on('window-all-closed', () => {});
}
