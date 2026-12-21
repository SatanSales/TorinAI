// Keeps the person's own Google AI Studio key. It is encrypted with Windows' own protection (Electron safeStorage / DPAPI) before it
// is written, and it is only ever handed to the chat engine inside this process. The screen can ask "is there a key?" and nothing more.
// Honest limit: Windows protection ties the key to this Windows user account; other programs running as the same user could decrypt it.
// Google issues two shapes: the older "AIza..." and, since 2026, "AQ...." keys
const KEY_RE = /^(AIza[0-9A-Za-z_-]{30,60}|AQ\.[0-9A-Za-z_.-]{20,250})$/;

function createKeyStore({ store, safe, memoryOnly = false }) {
  let mem = null; // when encryption is not available the key lives only until the app closes
  const canEncrypt = () => { try { return !!safe && safe.isEncryptionAvailable(); } catch { return false; } };
  return {
    valid: (k) => typeof k === 'string' && KEY_RE.test(k.trim()),
    has() { return !!mem || !!store.get().keyEnc; },
    get() {
      if (mem) return mem;
      const enc = store.get().keyEnc; if (!enc || !canEncrypt()) return null;
      try { const k = safe.decryptString(Buffer.from(enc, 'base64')); return KEY_RE.test(k) ? k : null; } catch { return null; }
    },
    save(k) {
      k = String(k || '').trim();
      if (!KEY_RE.test(k)) return { ok: false, error: 'That does not look like a Google AI Studio key (it starts with AQ. or AIza).' };
      if (canEncrypt() && !memoryOnly) { store.set({ keyEnc: safe.encryptString(k).toString('base64') }); mem = null; store.flush(); return { ok: true, saved: 'encrypted' }; }
      mem = k; store.set({ keyEnc: '' }); store.flush(); return { ok: true, saved: 'session' };
    },
    remove() { mem = null; store.set({ keyEnc: '' }); store.flush(); },
    encryptionAvailable: canEncrypt,
  };
}

module.exports = { createKeyStore, KEY_RE };
