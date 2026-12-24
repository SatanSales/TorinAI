// Saved chats: the words of each conversation (never the pictures), in one file that Windows encrypts for this user account.
// If Windows encryption is not available nothing is written, and chats last only until TorinAI closes.
const { createVault } = require('./vault');
const MAX_CHATS = 500, NEAR = 480, MAX_ITEMS = 200, MAX_TEXT = 60000;

const cleanItem = (i) => (i && (i.kind === 'user' || i.kind === 'bot') && typeof i.text === 'string' ? { kind: i.kind, text: i.text.slice(0, MAX_TEXT) } : null);
function cleanChat(c) {
  if (!c || typeof c.id !== 'string' || !/^[a-z0-9]{6,30}$/.test(c.id) || !Array.isArray(c.items)) return null;
  const items = c.items.map(cleanItem).filter(Boolean).slice(-MAX_ITEMS); if (!items.length) return null;
  return { id: c.id, at: Number.isFinite(c.at) ? c.at : 0, title: titleOf(c.title || items[0].text), items, ...(c.quiet === true ? { quiet: true } : {}) };
}
const titleOf = (t) => String(t || 'Chat').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Chat';

function createChats({ dir, safe, now = Date.now }) {
  const vault = createVault({ dir, name: 'chats', safe, now }), all = () => chats;
  let chats = null;
  function load() { if (!chats) { const raw = vault.read(); chats = Array.isArray(raw) ? raw.map(cleanChat).filter(Boolean) : []; vault.saw(chats); } return chats; }
  return {
    newId: () => now().toString(36) + Math.random().toString(36).slice(2, 8).padEnd(6, '0'),
    list: () => load().map(({ id, at, title, items }) => ({ id, at, title, find: items.map((i) => i.text).join(' ').slice(0, 20000).toLowerCase() })).sort((a, b) => b.at - a.at),
    get: (id) => load().find((c) => c.id === id) || null,
    put(id, items, quiet) { // quiet: the person switched memories off for this chat
      const old = load().find((c) => c.id === id), c = cleanChat({ id, at: now(), title: old && old.title, items, quiet: quiet === true }); if (!c) return;
      chats = [c, ...chats.filter((x) => x.id !== id)].slice(0, MAX_CHATS); vault.later(all);
    },
    remove(id) { load(); chats = chats.filter((c) => c.id !== id); vault.flush(all); },
    clear() { load(); vault.forget(); chats = []; vault.flush(all); },
    near: () => (load().length >= NEAR ? chats.length : 0), // how many there are, once the oldest will soon have to go
    flush: () => vault.flush(),
    available: vault.available,
  };
}
module.exports = { createChats };
