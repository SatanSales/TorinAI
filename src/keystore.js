// Keeps the person's own keys, one per AI service. Each is encrypted with Windows' own protection (Electron safeStorage / DPAPI) before
// it is written, and is only ever handed to the chat engine inside this process. The screen can ask "is there a key?" and nothing more.
// Honest limit: Windows protection ties the key to this Windows user account; other programs running as the same user could decrypt it.
const { PROVIDERS, SEARCH, byId } = require('./providers');
const ANY = /^[\x21-\x7e]{8,400}$/;

function createKeyStore({ store, safe, memoryOnly = false }) {
  const mem = {}; // when encryption is not available a key lives only until the app closes
  const canEncrypt = () => { try { return !!safe && safe.isEncryptionAvailable(); } catch { return false; } };
  // the first version kept a single key in keyEnc; that is still where the first service's key lives
  const saved = (id) => (id === 'gemini' ? store.get().keyEnc : (store.get().keyring || {})[id]) || '';
  const put = (id, enc) => { if (id === 'gemini') store.set({ keyEnc: enc }); else { const r = { ...(store.get().keyring || {}) }; if (enc) r[id] = enc; else delete r[id]; store.set({ keyring: r }); } return store.flush(); };
  const fits = (k, id) => (id === 'gemini' ? byId('gemini').key.test(k) : id === SEARCH.id ? SEARCH.key.test(k) : ANY.test(k));
  // a saved key that Windows cannot unlock (another account, a reset password) is no key; what was tried is remembered, because this is asked often
  const tried = {};
  function open(id) {
    const enc = saved(id); if (!enc || !canEncrypt()) return null;
    if (!tried[id] || tried[id].enc !== enc) { let ok = false; try { ok = fits(safe.decryptString(Buffer.from(enc, 'base64')), id); } catch {} tried[id] = { enc, ok }; }
    return tried[id].ok ? enc : null;
  }
  // a program on this PC needs no key: it counts as set up once the person chose a model for it
  const keyless = (id) => !!(byId(id) || {}).keyless, chosen = (id) => keyless(id) && !!(store.get().models || {})[id];
  const has = (id = 'gemini') => chosen(id) || !!mem[id] || !!open(id);
  return {
    valid: (k, id = 'gemini') => typeof k === 'string' && fits(k.trim(), id),
    has,
    locked: () => PROVIDERS.map((p) => p.id).filter((id) => saved(id) && canEncrypt() && !has(id)),
    get(id = 'gemini') {
      if (keyless(id)) return chosen(id) ? 'this-pc-no-key' : null;
      if (mem[id]) return mem[id];
      const enc = open(id); if (!enc) return null;
      try { const k = safe.decryptString(Buffer.from(enc, 'base64')); return fits(k, id) ? k : null; } catch { return null; }
    },
    save(k, id = 'gemini') {
      k = String(k || '').trim();
      if (keyless(id)) return { ok: false, error: 'A model on this PC needs no key.' };
      if ((!byId(id) && id !== SEARCH.id) || !fits(k, id)) return { ok: false, error: 'That does not look like a key. Copy the whole key and paste it again.' };
      if (canEncrypt() && !memoryOnly) { const kept = put(id, safe.encryptString(k).toString('base64')); delete mem[id]; return { ok: true, saved: kept === false ? 'session' : 'encrypted' }; }
      mem[id] = k; put(id, ''); return { ok: true, saved: 'session' };
    },
    remove(id = 'gemini') { delete mem[id]; if (keyless(id)) { const m = { ...(store.get().models || {}) }; delete m[id]; store.set({ models: m }); store.flush(); } else put(id, ''); },
    encryptionAvailable: canEncrypt,
  };
}

module.exports = { createKeyStore };
