// The whole bridge between TorinAI's own screen and the main process. It carries a typed message (with chosen pictures),
// saved chats, the music buttons, the microphone button, the utilities, the Live guide call, window controls and the key box. It is attached only to TorinAI's own pages. There is deliberately NO call that returns the key.
const { contextBridge, ipcRenderer } = require('electron');
const EVENTS = new Set(['chat', 'theme', 'shown', 'view', 'key', 'usage', 'media', 'chats', 'hidden', 'utility', 'guide']);
const send = (ch, ...a) => ipcRenderer.send(ch, ...a);
contextBridge.exposeInMainWorld('api', Object.freeze({
  ask: (text, images, again) => send('ask', { again: again === true, text: String(text == null ? '' : text).slice(0, 8000), images: Array.isArray(images) ? images.slice(0, 4).map((i) => ({ data: String(i && i.data) })) : [] }),
  newChat: () => send('new-chat'),
  cancel: () => send('cancel'),
  useBackup: () => send('use-backup'),
  openChat: (id) => send('chat-open', String(id)),
  deleteChat: (id) => send('chat-delete', String(id)),
  clearChats: () => send('chats-clear'),
  getChats: () => ipcRenderer.invoke('chats-get'),
  getUtilities: () => ipcRenderer.invoke('utilities-get'),
  setUtility: (id, patch) => ipcRenderer.invoke('utility-set', { id: String(id), patch }),
  runUtility: (id, op, args) => ipcRenderer.invoke('utility-run', { id: String(id), op: String(op), args }),
  guide: (what, data) => send('guide-in', { do: String(what), data }),
  media: (what, n) => send('media', { do: String(what), n: Number(n) }),
  transcribe: (wav) => ipcRenderer.invoke('transcribe', String(wav).slice(0, 6000001)),
  layout: (name, view) => send('layout', name === 'work' ? 'work' : 'compact', view === 'settings' || view === 'guide' ? view : ''),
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
  setSettings: (p) => ipcRenderer.invoke('settings-set', { theme: p && p.theme, model: p && p.model, myLimit: p && p.myLimit, service: p && p.service, saveChats: p && p.saveChats }),
  on: (ch, fn) => { if (EVENTS.has(ch) && typeof fn === 'function') ipcRenderer.on(ch, (_e, d) => fn(d)); },
}));
