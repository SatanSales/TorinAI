// Saved chats: the words of each conversation (never the pictures), in one file that Windows encrypts for this user account.
// If Windows encryption is not available nothing is written, and chats last only until TorinAI closes.
const fs = require('fs');
const path = require('path');
const MAX_CHATS = 500, MAX_ITEMS = 200, MAX_TEXT = 60000;

const cleanItem = (i) => (i && (i.kind === 'user' || i.kind === 'bot') && typeof i.text === 'string' ? { kind: i.kind, text: i.text.slice(0, MAX_TEXT) } : null);
function cleanChat(c) {
  if (!c || typeof c.id !== 'string' || !/^[a-z0-9]{6,30}$/.test(c.id) || !Array.isArray(c.items)) return null;
  const items = c.items.map(cleanItem).filter(Boolean).slice(-MAX_ITEMS); if (!items.length) return null;
  return { id: c.id, at: Number.isFinite(c.at) ? c.at : 0, title: titleOf(c.title || items[0].text), items };
}
const titleOf = (t) => String(t || 'Chat').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Chat';

function createChats({ dir, safe, now = Date.now }) {
  const file = path.join(dir, 'chats.bin');
  const can = () => { try { return !!safe && safe.isEncryptionAvailable(); } catch { return false; } };
  let chats = null, timer = null, blocked = false;
  function load() {
    if (chats) return chats;
    chats = [];
    if (!fs.existsSync(file)) return chats;
    try { chats = JSON.parse(safe.decryptString(fs.readFileSync(file))).map(cleanChat).filter(Boolean); }
    catch { try { fs.renameSync(file, path.join(dir, 'chats-unreadable-' + now() + '.bin')); } catch { blocked = true; } } // never write over chats that could not be read
    return chats;
  }
  function flush() {
    clearTimeout(timer); timer = null;
    if (!chats || blocked || !can()) return;
    try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file + '.new', safe.encryptString(JSON.stringify(chats))); fs.renameSync(file + '.new', file); } catch {}
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(flush, 400); };
  return {
    newId: () => now().toString(36) + Math.random().toString(36).slice(2, 8).padEnd(6, '0'),
    list: () => load().map(({ id, at, title, items }) => ({ id, at, title, find: items.map((i) => i.text).join(' ').slice(0, 20000).toLowerCase() })).sort((a, b) => b.at - a.at),
    get: (id) => load().find((c) => c.id === id) || null,
    put(id, items) {
      const old = load().find((c) => c.id === id), c = cleanChat({ id, at: now(), title: old && old.title, items }); if (!c) return;
      chats = [c, ...chats.filter((x) => x.id !== id)].slice(0, MAX_CHATS); later();
    },
    remove(id) { load(); chats = chats.filter((c) => c.id !== id); flush(); },
    clear() { load(); chats = []; flush(); },
    flush() { if (timer) flush(); },
    available: can,
  };
}
module.exports = { createChats };
