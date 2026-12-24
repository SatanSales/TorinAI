// What the person allowed the AI to use. Everything starts switched off. Only the person's own screen can reach propose() and confirm() (see
// main.js); the AI, the engine and the tools can only ask can(). Switching on always takes two steps: this file hands out the text to read
// together with a ticket, and only that ticket can switch it on. Switching off is one step and is written down at once.
const crypto = require('crypto');
const { createVault } = require('./vault');
const { VERSION, LEVELS, WARNING, TOOLS, rank, toolOf } = require('./capabilities');
const TICKET = 10 * 60000, READ = 1500; // a ticket lasts ten minutes; the serious texts need at least a moment on the screen

function createPermissions({ dir, safe, now = Date.now, log = () => {}, changed = () => {} }) {
  const vault = createVault({ dir, name: 'permissions', safe, now });
  const nothing = () => ({ version: VERSION, level: 'restricted', on: {}, always: {}, folder: '' });
  let state = null; const tickets = new Map();
  // a file that is damaged, from another version or does not fit means: nothing is allowed
  function get() {
    if (state) return state; const raw = vault.read(); state = nothing();
    if (raw && raw.version === VERSION && rank(raw.level) >= 0) {
      state.level = raw.level; if (typeof raw.folder === 'string') state.folder = raw.folder.slice(0, 1000);
      for (const t of TOOLS) { if (raw.on && raw.on[t.id] === true && rank(t.level) <= rank(raw.level) && (t.id !== 'save' || state.folder)) state.on[t.id] = true; if (raw.always && raw.always[t.id] === true) state.always[t.id] = true; }
    }
    return state;
  }
  let unsaved = false; const keep = () => { unsaved = !vault.flush(get); changed(); };
  const can = (id) => { const t = toolOf(id), s = get(); return !!t && s.on[id] === true && rank(t.level) <= rank(s.level); };
  return {
    can,
    always: (id) => get().always[id] === true,
    level: () => get().level,
    folder: () => get().folder,
    enabled: () => TOOLS.filter((t) => can(t.id)).map((t) => t.id),
    // step one: what has to be read. Nothing changes yet
    propose(kind, id) {
      const s = get(), t = kind === 'tool' ? toolOf(id) : null, l = kind === 'level' ? LEVELS[rank(id)] : null;
      if (!t && !l) return { error: 'Unknown choice.' };
      if (t && rank(t.level) > rank(s.level)) return { error: 'This tool needs the level "' + LEVELS[rank(t.level)].name + '". Choose that level first.' };
      if (l && rank(id) <= rank(s.level)) return { error: 'No question is needed for this.' };
      for (const [k, x] of tickets) if (now() - x.at > TICKET || x.kind + x.id === kind + id) tickets.delete(k);
      const ticket = crypto.randomUUID(), serious = id === 'advanced' || !!(t && t.danger); tickets.set(ticket, { kind, id, at: now(), serious });
      return { ticket, kind, id, serious, tick: serious ? (t ? t.tick : WARNING.tick) : '', folder: id === 'save' };
    },
    // step two: the person's yes to exactly that ticket, usable once
    confirm(ticket, p = {}) {
      const x = tickets.get(String(ticket)), s = get(); if (!x) return { error: 'That question is no longer open. Press the switch again.' };
      if (now() - x.at > TICKET) { tickets.delete(ticket); return { error: 'That question is no longer open. Press the switch again.' }; }
      if (x.serious && p.understood !== true) return { error: 'Tick the box first.' };
      if (x.serious && now() - x.at < READ) return { error: 'Please read it first.' };
      if (x.id === 'save' && !p.folder) return { error: 'Choose a folder first.' };
      tickets.delete(ticket);
      if (x.kind === 'level') { if (rank(x.id) <= rank(s.level)) return { error: 'No question is needed for this.' }; s.level = x.id; log('permission', 'You chose the level "' + LEVELS[rank(x.id)].name + '"');
        // the owner's rule: choosing Advanced is the yes to everything it holds. Saving files is the one that still needs a folder to be chosen
        if (x.id === 'advanced') { for (const t of TOOLS) if (t.id !== 'save' || s.folder) s.on[t.id] = true; log('permission', 'All tools were switched on with that level'); } }
      else { if (rank(toolOf(x.id).level) > rank(s.level)) return { error: 'The level was changed meanwhile.' }; if (x.id === 'save') s.folder = String(p.folder).slice(0, 1000); s.on[x.id] = true; log('permission', 'You switched on "' + toolOf(x.id).name + '"'); }
      keep(); return { ok: true };
    },
    // a lower level takes every tool above it away
    lower(id) {
      const s = get(); if (rank(id) < 0 || rank(id) >= rank(s.level)) return { error: 'Unknown choice.' };
      // Advanced switched opening on by itself, so leaving Advanced takes it away again; it can be allowed on its own afterwards
      if (s.level === 'advanced') delete s.on.open; s.level = id; for (const t of TOOLS) if (rank(t.level) > rank(id)) delete s.on[t.id]; tickets.clear(); log('permission', 'You went back to the level "' + LEVELS[rank(id)].name + '"'); keep(); return { ok: true };
    },
    off(id) { const t = toolOf(id), s = get(); if (!t) return { error: 'Unknown choice.' }; if (s.on[id]) { delete s.on[id]; if (id === 'save') s.folder = ''; log('permission', 'You switched off "' + t.name + '"'); keep(); } return { ok: true }; },
    allOff() { state = { ...nothing(), always: get().always }; tickets.clear(); log('permission', 'You switched everything off'); keep(); return { ok: true }; },
    setAlways(id, on) { const t = toolOf(id), s = get(); if (!t) return { error: 'Unknown choice.' }; if (on === true) s.always[id] = true; else delete s.always[id]; log('permission', (on === true ? 'Always ask before "' : 'No longer always ask before "') + t.name + '"'); keep(); return { ok: true }; },
    state: () => { const s = get(); return { level: s.level, folder: s.folder, saved: vault.available() && !unsaved, tools: TOOLS.map((t) => ({ id: t.id, on: can(t.id), always: s.always[t.id] === true })) }; },
  };
}
module.exports = { createPermissions };
