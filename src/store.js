// What TorinAI saves: look, window position, the chosen model name, and the person's own keys in ENCRYPTED form (see keystore.js).
// Also today's request and token COUNTS. No conversation text (that is chats.js) and no pictures.
const fs = require('fs');
const path = require('path');

const DEFAULTS = Object.freeze({ theme: 'desk', autoUpdate: true, uiMode: 'compact', workBounds: null, barAnchor: null, model: 'gemini-flash-latest', keyEnc: '', usage: null, myLimit: 0, service: 'gemini', keyring: null, models: null, customUrl: '', saveChats: true, shortcut: true, fast: false, offered: false, calls: false, known: null, backup: 'ask', level: 'balanced', lookup: 'ask' });
const { byId, SEARCH, okModel, cleanUrl } = require('./providers');
const { clean: cleanFacts } = require('./models');
const { lines, ownDay } = require('./usage');
const { LEVELS } = require('./levels');
const ENC = /^[A-Za-z0-9+/=]{1,4000}$/;
const perService = (v, ok, also) => (v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([id, x]) => (byId(id) || id === also) && id !== 'gemini' && typeof x === 'string' && ok(x))) : undefined);
const num = (n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 100000;
const whole = (n) => (Number.isInteger(n) && n >= 0 && n < 1e12 ? n : 0);
const CLEAN = {
  theme: (v) => (['desk', 'gilded', 'winter', 'emerald', 'dark', 'light', 'system'].includes(v) ? v : undefined),
  uiMode: (v) => (v === 'work' || v === 'compact' ? v : undefined),
  workBounds: (v) => (v && num(v.x) && num(v.y) && num(v.width) && num(v.height) && v.width >= 300 && v.height >= 300 ? { x: Math.round(v.x), y: Math.round(v.y), width: Math.round(v.width), height: Math.round(v.height) } : undefined),
  model: (v) => (typeof v === 'string' && /^[a-z0-9][a-z0-9._-]{2,59}$/.test(v.trim()) ? v.trim() : undefined),
  keyEnc: (v) => (v === '' || (typeof v === 'string' && v.length < 4000 && /^[A-Za-z0-9+/=]+$/.test(v)) ? v : undefined),
  level: (v) => (LEVELS.includes(v) ? v : undefined),
  lookup: (v) => (['ask', 'on', 'off'].includes(v) ? v : undefined), // may the chat look facts up on Wikipedia (lookup.js)
  myLimit: (v) => (Number.isInteger(v) && v >= 0 && v <= 10000000 ? v : undefined),
  usage: (v) => (v && typeof v === 'object' && /^\d{4}-\d\d-\d\d$/.test(v.day) ? { day: v.day, requests: whole(v.requests), tokens: whole(v.tokens), reported: whole(v.reported), spent: v.spent === true, model: v.model && okModel(v.model) ? v.model : '', by: lines(v.by, byId), ...(ownDay(v.here) ? { here: ownDay(v.here) } : {}), past: (Array.isArray(v.past) ? v.past : []).filter((d) => d && /^\d{4}-\d\d-\d\d$/.test(d.day)).slice(-30).map((d) => ({ day: d.day, by: lines(d.by, byId) })) } : undefined),
  known: (v) => cleanFacts(v), // what the models in use can do (models.js)
  backup: (v) => (['ask', 'free', 'any'].includes(v) ? v : undefined), // may another saved key step in by itself
  saveChats: (v) => (typeof v === 'boolean' ? v : undefined),
  calls: (v) => (typeof v === 'boolean' ? v : undefined), // may the microphone be used for a call with TorinAI
  shortcut: (v) => (typeof v === 'boolean' ? v : undefined), // the keys that start talking from anywhere
  fast: (v) => (typeof v === 'boolean' ? v : undefined), // faster writing by the model on this PC (fast.js)
  offered: (v) => (typeof v === 'boolean' ? v : undefined), // starting with Windows was offered once
  localCalls: (v) => (typeof v === 'boolean' ? v : undefined), // the same for a call that stays on this PC
  autoUpdate: (v) => (typeof v === 'boolean' ? v : undefined),
  service: (v) => (byId(v) ? v : undefined),
  keyring: (v) => perService(v, (x) => ENC.test(x), SEARCH.id),
  models: (v) => perService(v, okModel),
  customUrl: (v) => (typeof v === 'string' ? cleanUrl(v) : undefined),
  barAnchor: (v) => (v && num(v.x) && num(v.y) ? { x: Math.round(v.x), y: Math.round(v.y) } : undefined),
};

function createStore(dir) {
  const file = path.join(dir, 'settings.json');
  let data = { ...DEFAULTS };
  // a file damaged by a crash or a power cut is set aside and the last good copy is used: the keys are in here
  const read = (f) => { try { const raw = JSON.parse(fs.readFileSync(f, 'utf8')); return raw && typeof raw === 'object' ? raw : null; } catch { return null; } };
  let raw = read(file); const damaged = !raw && fs.existsSync(file);
  if (damaged) try { fs.renameSync(file, path.join(dir, 'settings-unreadable-' + Date.now() + '.json')); } catch {}
  if (!raw) raw = read(file + '.bak');
  // from a newer TorinAI: another shape is never written over; settings and choices that are unknown here are kept, without any effect
  const newer = !!raw && '$format' in raw && raw.$format !== 1, kept = {}, others = {};
  if (raw) for (const [k, v] of Object.entries(raw)) if (!CLEAN[k] || (v !== null && CLEAN[k](v) === undefined)) kept[k] = v;
  if (raw) for (const k of ['keyring', 'models']) if (raw[k] && typeof raw[k] === 'object') others[k] = Object.fromEntries(Object.entries(raw[k]).filter(([id, x]) => typeof x === 'string' && !byId(id) && id !== SEARCH.id));
  const full = () => { const out = { ...data, ...kept }; for (const k of Object.keys(others)) if (Object.keys(others[k]).length) out[k] = { ...others[k], ...out[k] }; return out; };
  if (raw) for (const k of Object.keys(CLEAN)) { const v = CLEAN[k](raw[k]); if (v !== undefined) data[k] = v; }
  let timer = null;
  // written next to the old file first, so there is always one whole file; false when nothing could be written
  const flush = () => { clearTimeout(timer); if (newer) return false; try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file + '.new', JSON.stringify(full())); fs.renameSync(file + '.new', file); } catch { return false; } try { fs.copyFileSync(file, file + '.bak'); } catch {} return true; };
  return {
    get: () => ({ ...data }),
    set(patch) {
      for (const k of Object.keys(patch || {})) { if (!CLEAN[k]) continue; const v = CLEAN[k](patch[k]); if (v !== undefined) { data[k] = v; delete kept[k]; } }
      clearTimeout(timer); timer = setTimeout(flush, 300);
    },
    flush, newer,
  };
}

module.exports = { createStore, DEFAULTS };
