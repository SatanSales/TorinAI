// Opens things: an installed app, a folder or a document of the person, or a website. It can only open. It takes no command and passes nothing to
// what it opens. On a call it acts at once, only on the person's own spoken words and only when they switched that on under Security &
// Permissions; in a task the AI may ask for it, and the person is asked every time (broker.js). Programs are never opened as files.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const ROOT = process.env.SystemRoot || 'C:\\Windows';
const SHELL = path.join(ROOT, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const LIST = "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-StartApps | Select-Object Name, AppID | ConvertTo-Json -Compress";
const DOCS = /\.(pdf|docx?|xlsx?|pptx?|txt|md|rtf|csv|png|jpe?g|gif|webp|mp3|wav|mp4|mkv|mov)$/i;
const SITES = Object.freeze({ youtube: 'youtube.com', google: 'google.com', gmail: 'mail.google.com', netflix: 'netflix.com', twitch: 'twitch.tv', reddit: 'reddit.com', github: 'github.com', amazon: 'amazon.com', instagram: 'instagram.com', tiktok: 'tiktok.com', twitter: 'x.com', facebook: 'facebook.com', wikipedia: 'wikipedia.org', googledrive: 'drive.google.com', googledocs: 'docs.google.com' });

// What the person asked for, wherever in the sentence they said it: "can you help me open Notepad and Spotify so we can write" → open, "Notepad and
// Spotify so we can write". A sentence that says not to, or asks how, is left alone. Which words are names is settled by what is on this PC.
const OPEN = /\b(open|launch|start|pull up|bring up|fire up|load up|boot up)\b(?:\s+up\b)?\s+/i;
const NOT = /(\b(don'?t|do not|never|not|stop|without|how|why|whether|should|if|when|did|was|were|is|are)\b)[^.!?,]{0,30}$/i;
const PLEASE = '(?:(?:hey|hi|hello|after that|ok|okay|yo|so|um|uh|alright|torin|torinai|please|now|also|then|just|can you|could you|would you|will you|help me|let\'?s|i want you to|i want to|i\'?d like you to|i need you to|go ahead and|go and)\\b[\\s,]*)*';
const LOOK = new RegExp('^' + PLEASE + '(?:(?:search(?: (?:the web|web|the internet|online|google))?(?: up)?(?: for| about)?|(?:run|do) an? (?:quick )?(?:web |online |google |internet )?search(?: for| on| about)?|look up|google(?! (?:chrome|drive|docs|maps)\\b))\\s+(.+?)|(?:look for|find|look)\\s+(.+?)\\s+(?:on the web|on the internet|online|on google))(?:[\\s,]+(?:on the web|on the internet|online|on google|for me|please|now))*[\\s.!?]*$', 'i');
const LEAD = new RegExp('^' + PLEASE + '$', 'i');
const tidy = (s) => s.replace(/(?:[\s,]+(?:for me|please|now|here|apps|can you|could you|will you|would you|real quick|thanks|thank you|on the web|on the internet|online|on google))+$/i, '').replace(/^(?:(?:my|the|a|an|up)\s+)+/i, '').trim();
// Is it asked for? The verb has to start what is being asked ("open ...", "can you ...", "..., then ...", "so ..."), so that telling about it
// ("my friend told me to open Discord") does nothing. "find" counts only with online or the web.
const asked = (verbs) => new RegExp('(?:^|[.!?,;]|\\b(?:and|then|so|also|after that)\\b)\\s*' + PLEASE + '(?:' + verbs + ')\\b', 'i');
const OPENS = asked('open|launch|start(?! with\\b)|pull up|bring up|fire up|load up|boot up'), SEARCHES = asked('search|google|look up|(?:run|do) an? (?:quick )?(?:web |online |google |internet )?search'), FINDS = asked('find|look');
function requested(text) { const t = String(text).trim(); return { open: OPENS.test(t), search: SEARCHES.test(t) || (FINDS.test(t) && /\b(online|on the web|on the internet|on google)\b/i.test(t)) }; }
function heard(text) {
  const t = String(text).trim().slice(0, 400);
  const starts = [0]; for (const m of t.matchAll(/[.!?,]\s*|\band\s+(?:then\s+)?/gi)) starts.push(m.index + m[0].length);
  for (const i of starts) { const m = LOOK.exec(t.slice(i)); if (m) { const what = (m[1] || m[2]).replace(/(?:[\s,]+(?:on the web|on the internet|online|on google|for me|please))+$/i, '').trim(); return what && what.length <= 200 ? { verb: 'search', what, lead: i === 0 } : null; } }
  const m = OPEN.exec(t); if (!m || NOT.test(t.slice(0, m.index)) || !requested(t).open) return null;
  const what = tidy(t.slice(m.index + m[0].length).replace(/[\s.!?]+$/, ''));
  // lead: the sentence is the request itself. Only then may a name be guessed from part of it
  return what ? { verb: m[1].toLowerCase(), what, lead: LEAD.test(t.slice(0, m.index)) } : null;
}
// what is left to answer once the opening and searching is taken out of the sentence: "open the calculator and then tell me a joke" → "tell me a joke"
function others(text, names) {
  const has = names.map((n) => String(n).toLowerCase()).filter(Boolean);
  return String(text).split(/\s*(?:[,.!?]+|\b(?:and then|after that|and also|then|and|also)\b)\s*/i).filter((c) => c && c.split(/\s+/).length > 1 && !has.some((n) => c.toLowerCase().includes(n)) && !/^(open|launch|start|search|google|look up|so|because)\b/i.test(c)).join(', ');
}
// Several things in one sentence, as an ordered list: "open Notepad, then search for haiku, then write me one" → open, search, ask. Only a sentence that
// itself starts with such a request is taken apart; everything else is left to heard(). A part without a verb of its own (kind '') belongs to the
// one before it, or is a name, or is left for the AI: that is settled in linked(), by what is on this PC.
const GO = 'go to|head to|switch to|visit|access|browse|run|enter|show me'; // these count only before the exact name of something here: "go to YouTube", not "go to bed"
const DO = '(?:open|launch|start|pull up|bring up|fire up|load up|boot up|' + GO + '|search|google|look up|look for)\\b';
const CUT = new RegExp('(?:[,;!?]+|\\.(?=\\s|$))\\s*(?:(?:and|but|or)\\s+)?(?:(then|after that|afterwards|next|finally)\\b[\\s,]*|also\\b[\\s,]*)?|\\s+(?:and\\s+)?(then|after that|afterwards)\\b[\\s,]*|\\s+and\\s+(?:also\\s+)?(?=(?:please\\s+)?' + DO + ')|\\s+but\\s+', 'gi');
const VERB = new RegExp('^' + PLEASE + '(open|launch|start(?! with\\b)|pull up|bring up|fire up|load up|boot up|' + GO + ')\\s+(?:up\\s+)?(.+)$', 'i'), REFUSES = new RegExp('^' + PLEASE + '(?:don\'?t|do not|never|not|without|no need)\\b', 'i');
const ASKS = new RegExp('^' + PLEASE + '(?:tell|write|give|show|make|explain|say|help|play|remind|list|translate|summari[sz]e|describe|calculate|compare|read|create|draft|find|look|check|set|turn|close|type|send|save|add|join|buy|order|book|watch|listen|download|install|update|change|plan|track|draft|post|debug|fix|edit|call|message|reply|research|what|how|why|who|whose|when|where|which|is|are|was|does|do|did|can|could|should|would|will)\\b', 'i'), REASON = /^(?!.*\b(?:want|need|like)\b.{0,12}\b(?:search|open|launch|look up|google|find)\b)(?:(?:so|because|since|for|to|we|i|i'm|that way|thanks|thank you)\b|please$)/i; // "I also want to search for x" and "please find x" are requests, not reasons
const HELLO = /^(?:(?:hey|hi|hello|ok|okay|yo|alright|please|then|next|after that)\b[\s,]*)*(?:torin(?:ai)?\b[\s,]*)?/i; // "hey Torin, ..." is not a part of its own
function chain(text) {
  const t = String(text).trim().replace(/[\s.!?]+$/, '').replace(HELLO, ''), list = []; if (t.length > 400) return null; let from = 0, strong = false, gap = '';
  const put = (end) => { const words = t.slice(from, end).trim(); if (!words) return; const look = LOOK.exec(words), open = look ? null : VERB.exec(words); list.push({ kind: REFUSES.test(words) ? 'not' : look ? 'search' : open ? 'open' : '', what: look ? (look[1] || look[2]).trim() : open ? open[2].trim() : words, verb: open ? open[1].toLowerCase() : '', words, strong, gap }); };
  for (const m of t.matchAll(CUT)) { if (!m[0]) continue; put(m.index); from = m.index + m[0].length; strong = !!(m[1] || m[2]); gap = m[0]; } put(t.length);
  return list.length > 1 && ['open', 'search'].includes(list[0].kind) ? list : null;
}
// the parts of "Notepad and Spotify, then Discord"
const parts = (what) => what.replace(/\s+/g, ' ').split(/\s*(?:,|\.\s|\band\b|\bthen\b|\balso\b|\bplus\b)\s*/i).map((p) => tidy(p.replace(/^(?:open|launch|start)\s+/i, ''))).filter(Boolean).slice(0, 6);
const key = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');
const words = (s) => String(s).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
// the closest name: the same, then one that starts so, then one that holds every word said; the shortest of those
function closest(list, said, loose = true) {
  const k = key(said), w = words(said); if (!k) return null;
  const best = (f) => list.filter(f).sort((a, b) => a.name.length - b.name.length)[0] || null;
  return best((x) => key(x.name) === k) || (loose && k.length >= 3 ? best((x) => key(x.name).startsWith(k)) || best((x) => w.every((y) => words(x.name).some((z) => z.startsWith(y)))) : null);
}

function createOpener({ run = spawn, roots = [process.env.USERPROFILE, process.env.OneDrive], shared = process.env.PUBLIC, now = Date.now, gap = 1500, windows = null, wait = 3000 } = {}) {
  let apps = null, at = 0, mine = null, seen = 0;
  function installed() {
    if (apps && now() - at < 5 * 60000) return apps;
    at = now();
    apps = new Promise((resolve) => {
      let out = '';
      try {
        const p = run(SHELL, ['-NoProfile', '-NonInteractive', '-Command', LIST], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
        const late = setTimeout(() => { try { p.kill(); } catch {} }, 20000);
        p.stdout.setEncoding('utf8'); p.stdout.on('data', (d) => { out += d; });
        p.on('error', () => { clearTimeout(late); resolve([]); });
        p.on('close', () => { clearTimeout(late); try { resolve([].concat(JSON.parse(out)).filter((a) => a && typeof a.Name === 'string' && typeof a.AppID === 'string' && !/^uninstall\b/i.test(a.Name) && !/["\r\n]/.test(a.AppID)).map((a) => ({ name: a.Name, id: a.AppID }))); } catch { resolve([]); } });
      } catch { resolve([]); }
    });
    return apps;
  }
  // the person's own folders and documents, a few levels deep
  function own() {
    if (mine && now() - seen < 60000) return mine;
    const folders = [], files = [], done = new Set(); let left = 30000;
    let level = roots.filter(Boolean).map((dir) => ({ dir }));
    for (let deep = 0; deep < 4 && level.length && left > 0; deep++) {
      const next = [];
      for (const { dir } of level) {
        let list = []; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch {}
        for (const e of list) {
          if (--left <= 0) break; if (/^[.$]|^(appdata|node_modules)$/i.test(e.name)) continue;
          const full = path.join(dir, e.name); if (done.has(full)) continue; done.add(full);
          if (e.isDirectory()) { folders.push({ name: e.name, path: full }); next.push({ dir: full }); } else if (e.isFile() && DOCS.test(e.name)) files.push({ name: e.name.replace(DOCS, ''), path: full });
        }
      }
      level = next;
    }
    // shortcuts on the desktop: games and programs that the Start menu does not list
    const links = [];
    for (const dir of [...roots, shared].filter(Boolean).map((r) => path.join(r, 'Desktop'))) { let list = []; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch {} for (const e of list) if (e.isFile() && /\.(lnk|url)$/i.test(e.name) && !/^uninstall\b/i.test(e.name)) links.push({ name: e.name.replace(/\.(lnk|url)$/i, ''), path: path.join(dir, e.name) }); }
    seen = now(); mine = { folders, files, links }; return mine;
  }
  // strict: only a name that is exactly right, for words picked out of a longer sentence
  async function find(said, strict = false) {
    let what = String(said || '').trim(), only = '';
    const kind = /\s+(folder|file|document|app|application|program|website|web site|site|page)$/i.exec(what); if (kind) { only = kind[1].toLowerCase(); what = what.slice(0, kind.index).trim(); }
    if (!key(what)) return null;
    const app = (x) => x && { kind: 'app', name: x.name, target: 'shell:AppsFolder\\' + x.id }, dir = (x) => x && { kind: 'folder', name: x.name, target: x.path }, doc = (x) => x && { kind: 'file', name: x.name, target: x.path };
    const web = (host, name = host) => ({ kind: 'website', name, target: 'https://' + host + '/' });
    const spoken = /^([a-z0-9-]+(?:\s*(?:\.|\bdot\b)\s*[a-z0-9-]+)*)\s*(?:\.|\bdot\b)\s*(com|org|net|edu|gov|io|tv)$/i.exec(what);
    if (spoken && only !== 'file' && only !== 'folder') return web(what.toLowerCase().replace(/\s*(?:\bdot\b|\.)\s*/g, '.').replace(/\s+/g, ''));
    const site = Object.prototype.hasOwnProperty.call(SITES, key(what)) ? web(SITES[key(what)], what) : null;
    if (only === 'website' || only === 'web site' || only === 'site' || only === 'page') return site || { kind: 'search', name: what, target: 'https://duckduckgo.com/?q=' + encodeURIComponent(what) };
    if (only === 'folder') return dir(closest(own().folders, what));
    if (only === 'file' || only === 'document') return doc(closest(own().files, what));
    const all = await installed(), link = (x) => x && { kind: 'app', name: x.name, target: x.path };
    if (only) return app(closest(all, what, !strict)) || link(closest(own().links, what, !strict));
    return app(closest(all, what, false)) || link(closest(own().links, what, false)) || site || dir(closest(own().folders, what, false)) || doc(strict ? closest(own().files, what, false) : null) || (strict ? null : app(closest(all, what)) || link(closest(own().links, what)) || dir(closest(own().folders, what)) || doc(closest(own().files, what))) || null;
  }
  // true once Windows took the request, false when it could not be started: only what really started may be called opened
  function go(item) {
    const web = /^https:\/\//.test(item.target); if (path.isAbsolute(item.target) && !fs.existsSync(item.target)) return Promise.resolve(false); // moved or deleted since the names were read
    const p = web ? run(path.join(ROOT, 'System32', 'rundll32.exe'), ['url.dll,FileProtocolHandler', item.target], { stdio: 'ignore', detached: true }) : run(path.join(ROOT, 'explorer.exe'), [item.target], { stdio: 'ignore', detached: true });
    if (p.unref) p.unref(); return new Promise((r) => { const t = setTimeout(() => r(true), 400), is = (v) => () => { clearTimeout(t); r(v); }; p.on('error', is(false)); p.on('spawn', is(true)); });
  }
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const shown = async () => { try { const r = await windows(); return r && r.windows ? new Set(r.windows.map((w) => String(w.h))) : null; } catch { return null; } };
  // after one opens, the next waits until a new window is there (or a few seconds, where it was open already), so they do not fight over the screen
  async function settle(before, signal) {
    if (!before) return pause(gap);
    const until = now() + wait;
    while (now() < until && !(signal && signal.aborted)) { await pause(300); const s = await shown(); if (!s) break; if ([...s].some((h) => !before.has(h))) break; }
    await pause(gap ? 500 : 0);
  }
  const named = (x) => x.name + (x.kind === 'folder' ? ' folder' : '');
  const said = (l) => { const t = []; for (const x of l) { const search = x.kind === 'search', last = t[t.length - 1]; if (last && !search && !last.search) last.names.push(named(x)); else t.push({ search, names: [named(x)] }); }
    const s = t.map((g) => (g.search ? 'searching the web for ' : 'opening ') + g.names.join(' and ')).join(', then ') + '.'; return s[0].toUpperCase() + s.slice(1); };
  const web = (query, text) => ({ kind: 'search', name: query, target: (/\bgoogle\b/i.test(text) ? 'https://www.google.com/search?q=' : 'https://duckduckgo.com/?q=') + encodeURIComponent(query) });
  // the steps the model listed, each turned into something that can be run
  async function listed(steps, text) {
    const jobs = [];
    for (const s of steps) {
      if (s.tool === 'search') jobs.push({ name: s.args.query, item: web(s.args.query, text) });
      else if (s.tool === 'open') { const n = s.args.name, kind = new RegExp('\\b' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s+(folder|file|document|website|app)\\b', 'i').exec(text); jobs.push({ name: n, find: () => find(kind ? n + ' ' + kind[1] : n) }); }
    }
    return jobs;
  }
  // the longest run of words at the start of a part that is the name of something here
  async function pick(part, first) {
    const w = part.split(/\s+/);
    if (w.length <= 6) { const x = await find(part, !first); if (x) return x; }
    for (let n = Math.min(w.length - 1, 6); n > 0; n--) { const x = await find(w.slice(0, n).join(' '), true); if (x && (n > 1 || x.kind === 'app' || x.kind === 'website')) return x; }
    return null;
  }
  async function all(h) {
    const list = []; let lost = '';
    let more = false;
    for (const [i, part] of parts(h.what).entries()) { const x = await pick(part, i === 0 && h.lead && h.verb !== 'start'); if (x && !list.some((y) => y.target === x.target)) list.push(x); else if (!x && i === 0) lost = part; else if (!x && part.split(/\s+/).length > 2 && !/^(so|because|for|to|we|i|that way)\b/i.test(part)) more = true; /* a reason given is not a second request */ }
    return { list, lost, more };
  }
  // the parts of a sentence with several requests, each settled by what is here: { jobs, left }, or null when it is not such a sentence
  async function linked(text) {
    const list = chain(text); if (!list) return null; const jobs = [], left = []; let mode = '';
    const add = (x) => { if (!jobs.some((j) => j.item && j.item.target === x.target)) jobs.push({ name: x.name, item: x }); };
    for (const c of list) {
      if (c.kind === 'not') { mode = 'not'; continue; }
      if (c.kind === 'search') { jobs.push({ name: c.what, item: web(c.what, c.words) }); mode = 'search'; continue; }
      if (c.kind === 'open') {
        mode = 'open'; const sure = new RegExp('^(start|' + GO + ')$').test(c.verb);
        if (c.verb === 'show me') { const hits = []; for (const part of parts(c.what)) hits.push(await find(part, true)); if (hits.length && hits.every(Boolean)) hits.forEach(add); else { mode = ''; left.push(c.words); } continue; } // "show me Word", not "show me word games"
        for (const part of parts(c.what)) { const x = await pick(part, !sure); if (x) add(x); else if (/^(open|launch|fire up|load up|boot up)$/.test(c.verb) && part.split(/\s+/).length <= 4) jobs.push({ name: part, item: null, find: () => find(part) }); else if (!REASON.test(part)) left.push(sure && c.verb !== 'start' ? c.verb + ' ' + part : part); }
        continue;
      }
      if (REASON.test(c.words) || mode === 'not') continue; if (ASKS.test(c.words)) { left.push(c.words); continue; }
      const names = parts(c.words), hits = []; for (const n of names) hits.push(await find(n, true)); // a name on its own has to be exactly right
      if (hits.every(Boolean) && (mode === 'open' || c.strong)) { hits.forEach(add); mode = 'open'; continue; }
      const last = jobs[jobs.length - 1]; if (mode === 'search' && !c.strong && last) { last.name += c.gap + c.words; last.item = web(last.name, last.name); continue; } // "search for cats, dogs and birds" is one search
      for (const [i, n] of names.entries()) if (hits[i]) add(hits[i]); else if (mode === 'open' && n.split(/\s+/).length <= 2) jobs.push({ name: n, item: null, find: () => find(n) }); else left.push(n);
    }
    return jobs.some((j) => j.item) && (jobs.length + left.length > 1 || list.some((c) => c.kind === 'not')) ? { jobs: jobs.slice(0, 8), left: left.join(', ') } : null;
  }
  // typed: a pasted letter or page must not open anything, so only a short line that is itself the request counts
  const fair = (text, typed) => !typed || (String(text).length <= 160 && !/[\r\n]/.test(String(text).trim())), meant = (h, text, typed) => !!h && (!typed || h.lead) && fair(text, typed);
  return {
    // is there anything here, or a known website, that these words name?
    async known(text, typed = false) { const h = heard(text), l = fair(text, typed) && (await linked(text)); if (l && l.jobs.some((j) => j.item && j.item.kind !== 'search')) return true; return meant(h, text, typed) && h.verb !== 'search' && (await all(h)).list.length > 0; },
    find, go, warm: () => { installed(); },
    // the person's own words: what to say back and whether there is more to answer, or nothing if there was nothing to open or search. plan lists the
    // steps (steps.js); without it, or if it fails, the words are read here. They run strictly in order; signal stops those not yet run
    async voice(text, { signal, step = () => {}, typed = false, plan = null } = {}) {
      const h = heard(text), l = fair(text, typed) ? await linked(text) : null; if (typed && !l && !meant(h, text, typed)) return null;
      const steps = plan && !l ? await plan(text, signal) : null;
      if (signal && signal.aborted) return null;
      let jobs = [], rest = false, unsaid = [];
      if (l) { jobs = l.jobs; rest = !!l.left; }
      else if (steps) { jobs = await listed(steps, text); rest = steps.some((x) => x.tool === 'reply'); unsaid = steps.filter((x) => x.tool === 'unsaid').map((x) => x.args.name || x.args.query); }
      else if (h && h.verb === 'search') jobs = [{ name: h.what, item: web(h.what, text) }];
      else if (h) {
        let { list, lost, more } = await all(h);
        if (lost && now() - at > 5000) { apps = null; mine = null; ({ list, lost, more } = await all(h)); }
        jobs = list.map((x) => ({ name: x.name, item: x })); rest = more;
        if (lost && h.lead && /^(open|launch|fire up|load up|boot up)$/.test(h.verb) && lost.split(/\s+/).length <= 4) jobs.push({ name: lost, item: null });
      }
      if (!jobs.length && !unsaid.length) return null;
      const done = [], lost = [], failed = []; let again = false;
      for (const [i, job] of jobs.entries()) {
        if (signal && signal.aborted) break;
        let x = job.item || (job.find ? await job.find() : null);
        // something just installed: read the list of apps again, once, before giving up
        if (!x && job.find && !again && now() - at > 5000) { again = true; apps = null; mine = null; x = await job.find(); }
        if (!x) { lost.push(job.name); continue; }
        const before = windows && i < jobs.length - 1 ? await shown() : null;
        if (signal && signal.aborted) break;
        step((x.kind === 'search' ? 'Searching for ' + x.name : 'Opening ' + named(x)) + (jobs.length > 1 ? ' (' + (i + 1) + ' of ' + jobs.length + ')' : '')); if (!(await go(x))) { failed.push(named(x)); continue; } done.push(x);
        if (i < jobs.length - 1) await settle(before, signal);
      }
      const say = [done.length ? said(done) : '', failed.length ? 'Windows did not open ' + failed.join(' or ') + '.' : '', lost.length ? 'I could not find ' + lost.join(' or ') + ' on this PC.' : '', unsaid.length ? 'I left out ' + unsaid.join(' and ') + ', which I did not hear you say.' : ''].filter(Boolean).join(' ');
      return say ? { say, rest, left: l ? l.left : rest ? others(text, jobs.map((j) => j.name)) : '', failed: failed.length, opened: done.map((x) => x.kind + ' ' + x.name).join(', ') } : null;
    },
  };
}
module.exports = { createOpener, heard, chain, requested, parts, closest, others };
