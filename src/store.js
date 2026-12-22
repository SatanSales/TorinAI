// What TorinAI saves: look, window position, the chosen model name, and the person's own keys in ENCRYPTED form (see keystore.js).
// Also today's request and token COUNTS. No conversation text (that is chats.js) and no pictures.
const fs = require('fs');
const path = require('path');

const DEFAULTS = Object.freeze({ theme: 'desk', autoUpdate: true, uiMode: 'compact', workBounds: null, barAnchor: null, model: 'gemini-flash-latest', keyEnc: '', usage: null, myLimit: 0, service: 'gemini', keyring: null, models: null, customUrl: '', saveChats: true });
const { byId, okModel, cleanUrl } = require('./providers');
const ENC = /^[A-Za-z0-9+/=]{1,4000}$/;
const perService = (v, ok) => (v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([id, x]) => byId(id) && id !== 'gemini' && typeof x === 'string' && ok(x))) : undefined);
const num = (n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 100000;
const whole = (n) => (Number.isInteger(n) && n >= 0 && n < 1e12 ? n : 0);
const CLEAN = {
  theme: (v) => (['desk', 'dark', 'light', 'system'].includes(v) ? v : undefined),
  uiMode: (v) => (v === 'work' || v === 'compact' ? v : undefined),
  workBounds: (v) => (v && num(v.x) && num(v.y) && num(v.width) && num(v.height) && v.width >= 300 && v.height >= 300 ? { x: Math.round(v.x), y: Math.round(v.y), width: Math.round(v.width), height: Math.round(v.height) } : undefined),
  model: (v) => (typeof v === 'string' && /^[a-z0-9][a-z0-9._-]{2,59}$/.test(v.trim()) ? v.trim() : undefined),
  keyEnc: (v) => (v === '' || (typeof v === 'string' && v.length < 4000 && /^[A-Za-z0-9+/=]+$/.test(v)) ? v : undefined),
  myLimit: (v) => (Number.isInteger(v) && v >= 0 && v <= 10000000 ? v : undefined),
  usage: (v) => (v && typeof v === 'object' && /^\d{4}-\d\d-\d\d$/.test(v.day) ? { day: v.day, requests: whole(v.requests), tokens: whole(v.tokens), reported: whole(v.reported), spent: v.spent === true, model: v.model && okModel(v.model) ? v.model : '' } : undefined),
  saveChats: (v) => (typeof v === 'boolean' ? v : undefined),
  autoUpdate: (v) => (typeof v === 'boolean' ? v : undefined),
  service: (v) => (byId(v) ? v : undefined),
  keyring: (v) => perService(v, (x) => ENC.test(x)),
  models: (v) => perService(v, okModel),
  customUrl: (v) => (typeof v === 'string' ? cleanUrl(v) : undefined),
  barAnchor: (v) => (v && num(v.x) && num(v.y) ? { x: Math.round(v.x), y: Math.round(v.y) } : undefined),
};

function createStore(dir) {
  const file = path.join(dir, 'settings.json');
  let data = { ...DEFAULTS };
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const k of Object.keys(CLEAN)) { const v = CLEAN[k](raw[k]); if (v !== undefined) data[k] = v; }
  } catch {}
  let timer = null;
  const flush = () => { try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, JSON.stringify(data)); } catch {} };
  return {
    get: () => ({ ...data }),
    set(patch) {
      for (const k of Object.keys(patch || {})) { if (!CLEAN[k]) continue; const v = CLEAN[k](patch[k]); if (v !== undefined) data[k] = v; }
      clearTimeout(timer); timer = setTimeout(flush, 300);
    },
    flush,
  };
}

module.exports = { createStore, DEFAULTS };
