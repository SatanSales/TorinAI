// When something is due: once, every day, on weekdays, or once a week, in the time of this PC. Also understands "tomorrow at 9" in a sentence that
// starts with "remind me". Nothing here saves or starts anything; the person always sees the exact time first.
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'], MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const KINDS = ['once', 'daily', 'weekdays', 'weekly'], clock = /^([01]\d|2[0-3]):([0-5]\d)$/;
// a rule is a kind with a clock time (and a weekday, 0 to 6, when it is weekly), or "once" with one moment
function valid(r) { return !!r && typeof r === 'object' && KINDS.includes(r.kind) && (r.kind === 'once' ? Number.isFinite(r.time) && r.time > 0 && r.time < 4e12 : clock.test(r.at) && (r.kind !== 'weekly' || (Number.isInteger(r.day) && r.day >= 0 && r.day < 7))); }
const clean = (r) => (r.kind === 'once' ? { kind: 'once', time: r.time } : { kind: r.kind, at: r.at, ...(r.kind === 'weekly' ? { day: r.day } : {}) });
// the first time after "after"; 0 when there is none. Built day by day from the calendar, so summer time and long months come out right
function next(r, after) {
  if (r.kind === 'once') return r.time > after ? r.time : 0; const [h, m] = r.at.split(':').map(Number), d = new Date(after);
  for (let i = 0; i < 9; i++) { const t = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i, h, m), w = t.getDay(); if (t.getTime() > after && (r.kind === 'daily' || (r.kind === 'weekdays' && w > 0 && w < 6) || (r.kind === 'weekly' && w === r.day))) return t.getTime(); } return 0;
}
const hm = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
const repeat = (time, kind) => { const d = new Date(time); return kind === 'once' ? { kind, time } : { kind, at: hm(d), ...(kind === 'weekly' ? { day: d.getDay() } : {}) }; };
const say = (t) => new Date(t).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', ...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }), hour: 'numeric', minute: '2-digit' });
const words = (r) => (r.kind === 'once' ? say(r.time) : (r.kind === 'daily' ? 'Every day' : r.kind === 'weekdays' ? 'Monday to Friday' : 'Every ' + DAYS[r.day][0].toUpperCase() + DAYS[r.day].slice(1)) + ' at ' + new Date(2020, 0, 1, ...r.at.split(':').map(Number)).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }));

const WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], TENS = { fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, fifty: 50, sixty: 60, ninety: 90 }, NUM = [...Object.keys(TENS).reverse(), ...WORDS].join('|');
const amount = (w) => { w = w.toLowerCase(); return { 'half an': .5, 'a couple of': 2, a: 1, an: 1 }[w] || TENS[w] || WORDS.indexOf(w) + 1 || +w.replace(',', '.') || 0; };
// takes the words about time out of a sentence -> { text, time (0 when not clear), kind, guessed }
function read(sentence, now = Date.now()) {
  let s = ' ' + String(sentence).replace(/\s+/g, ' ').trim() + ' ', kind = 'once', day = null, dated = false, part = '', h = -1, mi = 0, half = '', plus = 0, unclear = false, found = false, night = false; const n = new Date(now), at0 = (d) => new Date(n.getFullYear(), n.getMonth(), n.getDate() + d);
  const take = (re, fn) => { const m = re.exec(s); if (!m) return false; if (fn(m) === false) return false; s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length); found = true; return true; }, dn = DAYS.join('|'), mn = MONTHS.map((x) => x.slice(0, 3) + '(?:' + x.slice(3) + ')?').join('|'), mon = (x) => MONTHS.findIndex((y) => y.startsWith(x.slice(0, 3).toLowerCase()));
  take(new RegExp(' in (half an|a couple of|an?|' + NUM + '|\\d{1,4}(?:[.,]\\d{1,2})?) (second|sec|minute|min|hour|hr|day|week|month)s?\\b( and a half\\b)?(?:,? (?:and )?(' + NUM + '|\\d{1,2}) (?:minute|min)s?\\b)?', 'i'), (m) => { // also "an hour and a half" and "1 hour and 30 minutes"
    const u = m[2].toLowerCase(), k = amount(m[1]) + (m[3] ? .5 : 0); if (u === 'month') { day = new Date(n.getFullYear(), n.getMonth() + Math.round(k), n.getDate()); if (day.getDate() !== n.getDate()) day.setDate(0); dated = true; } else if ((u === 'day' || u === 'week') && Number.isInteger(k)) { day = at0(k * (u === 'week' ? 7 : 1)); dated = true; }
    else plus = Math.round((k * { s: 1, m: 60, h: 3600, d: 86400, w: 604800 }[u[0]] + (m[4] ? amount(m[4]) * 60 : 0)) * 1000); });
  take(new RegExp(' (?:every|each) (day|morning|afternoon|evening|night|weekday|workday|' + dn + ')\\b| (daily|on weekdays)\\b', 'i'), (m) => { const w = (m[1] || m[2]).toLowerCase(); if (DAYS.includes(w)) { kind = 'weekly'; day = at0((DAYS.indexOf(w) - n.getDay() + 7) % 7); } else kind = /week|work/.test(w) ? 'weekdays' : 'daily'; if (/morning|afternoon|evening|night/.test(w)) part = w; });
  take(/ (?:the )?day after tomorrow\b/i, () => { day = at0(2); dated = true; }); take(/ (today|tomorrow|tonight)\b/i, (m) => { const w = m[1].toLowerCase(); day = at0(w === 'tomorrow' ? 1 : 0); dated = true; if (w === 'tonight') { part = 'evening'; night = true; } });
  take(/ (?:this|in the|tomorrow) (morning|afternoon|evening)\b| (morning|afternoon|evening)\b(?= (?:at|to|that|about)\b| $)/i, (m) => { part = (m[1] || m[2]).toLowerCase(); });
  take(/ (?:on )?(\d{4})-(\d\d)-(\d\d)\b/, (m) => { day = new Date(+m[1], m[2] - 1, +m[3]); dated = true; if (day.getDate() !== +m[3]) unclear = true; });
  const date = (d, m, y) => { const yy = y ? +y : n.getFullYear(); day = new Date(yy, m, d); if (day.getDate() !== d) unclear = true; else if (!y && day < at0(0)) day = new Date(yy + 1, m, d); dated = true; };
  if (!dated) take(new RegExp(' (?:on )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?\\.? (?:of )?(' + mn + ')\\b(?:,? (20\\d\\d))?', 'i'), (m) => date(+m[1], mon(m[2]), m[3])) || take(new RegExp(' (?:on )?(' + mn + ') (\\d{1,2})(?:st|nd|rd|th)?\\b(?:,? (20\\d\\d))?', 'i'), (m) => date(+m[2], mon(m[1]), m[3]));
  if (!dated && kind === 'once') take(/ on the (\d{1,2})(?:st|nd|rd|th)\b(?= (?:at|to|that|about|by)\b| ?[,.]| $)/i, (m) => { day = new Date(n.getFullYear(), n.getMonth() + (+m[1] < n.getDate() ? 1 : 0), +m[1]); if (day.getDate() !== +m[1]) unclear = true; dated = true; });
  if (!dated && kind === 'once') take(new RegExp(' (?:(on|this|next) )?(' + dn + ')\\b', 'i'), (m) => { let k = (DAYS.indexOf(m[2].toLowerCase()) - n.getDay() + 7) % 7 || 7; if (/next/i.test(m[1] || '') && k + ((n.getDay() + 6) % 7) < 7) k += 7; day = at0(k); dated = true; });
  take(/ (?:at |by |around )?(half past|(?:a )?quarter past|(?:a )?quarter to) (\d{1,2})\b(?: ?(am|pm|a\.m\.|p\.m\.))?/i, (m) => { h = +m[2]; if (h < 1 || h > 12) return false; const w = m[1].toLowerCase(); mi = /half/.test(w) ? 30 : /past/.test(w) ? 15 : 45; if (/to$/.test(w)) h = h === 1 ? 12 : h - 1; half = (m[3] || '').toLowerCase(); });
  let extra = ''; take(/ (?:on )?(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/, (m) => { unclear = true; extra = ' (' + m[1] + ')'; }); // 3/4 is March in one country and April in another
  if (h < 0) take(/ (?:at |by |around )?(noon|midday|midnight)\b/i, (m) => { h = /night/i.test(m[1]) ? 24 : 12; half = 'x'; }) || take(/ (?:at |by |around )?(\d{1,2})(?::|\.)(\d\d) ?(am|pm|a\.m\.|p\.m\.)?(?![\d:])/i, (m) => { h = +m[1]; mi = +m[2]; half = (m[3] || '').toLowerCase(); }) || take(/ (?:at |by |around )?(\d{1,2}) ?(am|pm|a\.m\.|p\.m\.|o'?clock)(?![\w])/i, (m) => { h = +m[1]; half = /^[ap]/i.test(m[2]) ? m[2].toLowerCase() : ''; }) || take(/ at (\d{1,2})\b(?! ?(?:%|percent|euro|dollar|people|the|street|st\b))/i, (m) => { h = +m[1]; });
  if (h > 24 || mi > 59 || (h === 24 && half !== 'x') || (/^[ap]/.test(half) && (h < 1 || h > 12))) unclear = true; const text = s.replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').replace(/^[\s,]+|[\s,]+$/g, '') + extra, out = (time, guessed) => ({ text, time: unclear ? 0 : time, kind, guessed: !!guessed, found });
  if (plus) return out(now + plus); let guessed = false;
  if (night && h > 0 && h <= 12 && !half.startsWith('p') && half !== 'x' && (h === 12 || h < 5) && n.getHours() > 4) { h = (h % 12) + 24; half = 'x'; } // "tonight at 12" is midnight, not noon
  if (h < 0) { if (part) h = { morning: 9, afternoon: 15, evening: 19, night: 21 }[part]; else if (dated || kind !== 'once') { h = 9; guessed = true; } else return out(0); if (part) guessed = true; }
  else if (half.startsWith('p')) h = (h % 12) + 12; else if (half.startsWith('a')) h %= 12;
  else if (!half && h <= 12 && h > 0) { if (/evening|night|afternoon/.test(part)) h = (h % 12) + 12; else if (part !== 'morning' && !dated && kind === 'once') { const a = at0(0).setHours(h, mi), b = at0(0).setHours((h % 12) + 12, mi); return out(a > now ? a : b > now ? b : at0(1).setHours(h, mi)); } else if (part !== 'morning' && h < 7) h += 12; }
  const base = day || at0(0), mk = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, mi).getTime(); let t = mk(base);
  if (kind !== 'once') t = next(repeat(kind === 'weekly' ? t : new Date(2024, 0, 1, h % 24, mi).getTime(), kind), now); else if (t <= now) { if (dated) unclear = true; else t = mk(at0(1)); } return out(t, guessed);
}
// "remind me to call Anna tomorrow at 9" in a chat message -> what to ask the person, or null
function heard(message, now = Date.now()) {
  const m = /^\s*(?:(?:hey|hi|ok|okay|please|torin(?:ai)?|can you|could you|will you|would you|i want you to|i need you to)[,!]?\s+)*remind me\b[,:]?\s+([^\n]{2,300})\s*$/i.exec(String(message).replace(/\u2019/g, "'")); if (!m) return null;
  const r = read(m[1].replace(/[.!?]+\s*$/, ''), now), to = /^(to|that|about|of)\s+/i.exec(r.text); if (!r.found && !(to && /^to$/i.test(to[1]))) return null; // "remind me about the French Revolution" is a question for the AI
  if (/^(how|what|why|who|when|where)\b/i.test(r.text)) return null; const text = r.text.replace(/^(to|that|about|of)\s+/i, '').replace(/\s+(please|thanks|thank you)$/i, '').trim(); if (!text) return null;
  return { text: text[0].toUpperCase() + text.slice(1), time: r.time, kind: r.kind, guessed: r.guessed };
}
module.exports = { valid, clean, next, repeat, words, say, read, heard, KINDS };
