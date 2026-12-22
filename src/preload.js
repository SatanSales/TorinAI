// The whole bridge between TorinAI's own screen and the main process. It carries a typed message (with chosen pictures),
// window controls and the key box. It is attached only to TorinAI's own pages. There is deliberately NO call that returns the key.
const { contextBridge, ipcRenderer } = require('electron');
const EVENTS = new Set(['chat', 'theme', 'shown', 'view', 'key', 'usage']);
const send = (ch, ...a) => ipcRenderer.send(ch, ...a);
contextBridge.exposeInMainWorld('api', Object.freeze({
  ask: (text, images) => send('ask', { text: String(text == null ? '' : text).slice(0, 8000), images: Array.isArray(images) ? images.slice(0, 4).map((i) => ({ data: String(i && i.data) })) : [] }),
  newChat: () => send('new-chat'),
  cancel: () => send('cancel'),
  layout: (name, view) => send('layout', name === 'work' ? 'work' : 'compact', view === 'settings' ? 'settings' : ''),
  size: (s) => send('size', { w: Number(s && s.w), h: Number(s && s.h) }),
  drag: (k) => send('drag', k === 'start' ? 'start' : 'end'),
  hide: () => send('hide'),
  quit: () => send('quit'),
  openKeyPage: (id) => send('open-keypage', String(id || '')),
  saveKey: (key, service, url) => ipcRenderer.invoke('key-save', { key: String(key).slice(0, 401), service: String(service || ''), url: String(url || '').slice(0, 300) }),
  removeKey: () => ipcRenderer.invoke('key-remove'),
  getModels: () => ipcRenderer.invoke('models-get'),
  getUsage: () => ipcRenderer.invoke('usage-get'),
  getSettings: () => ipcRenderer.invoke('settings-get'),
  setSettings: (p) => ipcRenderer.invoke('settings-set', { theme: p && p.theme, model: p && p.model, myLimit: p && p.myLimit, service: p && p.service }),
  on: (ch, fn) => { if (EVENTS.has(ch) && typeof fn === 'function') ipcRenderer.on(ch, (_e, d) => fn(d)); },
}));
