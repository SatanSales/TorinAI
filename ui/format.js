// Shows an answer neatly: headings, lists, tables, quotes and code boxes. The answer is untrusted text, so every piece is put on the
// screen as text inside elements made here; nothing in an answer can become a working tag, picture, link or script.
// the numbered marks that report.js puts in place of quotes: each becomes what "make" gives for its number
window.marksInto = (into, make) => {
  const w = document.createTreeWalker(into, NodeFilter.SHOW_TEXT), all = []; while (w.nextNode()) if (/\u27e6\d+\u27e7/.test(w.currentNode.data)) all.push(w.currentNode);
  for (const n of all) { const f = document.createDocumentFragment(); n.data.split(/\s*\u27e6(\d+)\u27e7/).forEach((x, i) => { if (i % 2) f.appendChild(make(Number(x))); else if (x) f.appendChild(document.createTextNode(x)); }); n.replaceWith(f); }
};
window.formatInto = (() => {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const MARK = /(`+)([\s\S]+?)\1(?!`)|\*\*(?=\S)([\s\S]+?)\*\*|__(?=\S)([\s\S]+?)__|~~(?=\S)([\s\S]+?)~~|\*(?=[^\s*])([^*\n]+?)\*(?![\w*])|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/;
  function inline(into, text, depth = 0) {
    while (text) {
      const m = depth < 5 && MARK.exec(text);
      if (!m) { into.appendChild(document.createTextNode(text)); return; }
      if (m.index) into.appendChild(document.createTextNode(text.slice(0, m.index)));
      if (m[1]) into.appendChild(el('code', '', m[2]));
      else if (m[7]) into.appendChild(document.createTextNode(m[7] === m[8] ? m[8] : m[7] + ' (' + m[8] + ')')); // links are shown, never followed
      else { const e = el(m[5] ? 's' : m[6] ? 'em' : 'strong'); inline(e, m[3] || m[4] || m[5] || m[6], depth + 1); into.appendChild(e); }
      text = text.slice(m.index + m[0].length);
    }
  }
  const ITEM = /^(\s*)([-*+•]|\d{1,4}[.)])\s+(.*)$/, FENCE = /^\s*(```+|~~~+)\s*([\w+#.-]*)/, HEAD = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*$/, RULE = /^\s*([-*_])(\s*\1){2,}\s*$/, SPLIT = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
  function code(lang, text) {
    const box = el('div', 'code'), top = el('div', 'ctop'), b = el('button', '', 'Copy'); b.type = 'button'; b.title = 'Copy this code';
    b.onclick = () => window.copyPlain(text, b); top.append(el('span', '', lang || 'code'), b); box.append(top, el('pre', '', text)); return box;
  }
  return (into, raw) => {
    into.textContent = ''; const lines = String(raw).replace(/\r/g, '').split('\n'); let i = 0;
    while (i < lines.length) {
      const l = lines[i]; let m;
      if (!l.trim()) { i++; continue; }
      if ((m = FENCE.exec(l))) { const end = m[1], body = []; i++; while (i < lines.length && !lines[i].trim().startsWith(end)) body.push(lines[i++]); i++; into.appendChild(code(m[2], body.join('\n'))); continue; }
      if ((m = HEAD.exec(l))) { const h = el('h' + Math.min(6, m[1].length + 2)); inline(h, m[2]); into.appendChild(h); i++; continue; }
      if (RULE.test(l)) { into.appendChild(el('hr')); i++; continue; }
      if (/^\s*>/.test(l)) { const q = el('blockquote'), t = []; while (i < lines.length && /^\s*>/.test(lines[i])) t.push(lines[i++].replace(/^\s*>\s?/, '')); inline(q, t.join('\n')); into.appendChild(q); continue; }
      if (l.includes('|') && i + 1 < lines.length && lines[i + 1].includes('|') && SPLIT.test(lines[i + 1])) {
        const t = el('table'), row = (tag, line) => { const r = el('tr'); for (const c of cells(line)) { const d = el(tag); inline(d, c); r.appendChild(d); } t.appendChild(r); };
        row('th', l); i += 2; while (i < lines.length && lines[i].includes('|') && lines[i].trim()) row('td', lines[i++]);
        const w = el('div', 'twrap'); w.appendChild(t); into.appendChild(w); continue;
      }
      if (ITEM.test(l)) {
        const stack = []; // one open list per level of indenting
        while (i < lines.length) {
          m = ITEM.exec(lines[i]);
          if (!m) {
            if (!lines[i].trim()) { if (i + 1 < lines.length && (ITEM.test(lines[i + 1]) || /^\s{2,}\S/.test(lines[i + 1])) ) { i++; continue; } break; }
            if (/^\s{2,}\S/.test(lines[i]) && !FENCE.test(lines[i])) { const li = stack[stack.length - 1].list.lastChild; li.appendChild(document.createTextNode('\n')); inline(li, lines[i].trim()); i++; continue; }
            break;
          }
          const deep = m[1].replace(/\t/g, '    ').length, num = /\d/.test(m[2]);
          while (stack.length > 1 && deep < stack[stack.length - 1].deep) stack.pop();
          let top = stack[stack.length - 1];
          if (!top || deep > top.deep + 1) { const list = el(num ? 'ol' : 'ul'); if (num) list.start = parseInt(m[2], 10); (top ? top.list.lastChild : into).appendChild(list); top = { list, deep }; stack.push(top); }
          else if ((top.list.tagName === 'OL') !== num) { const list = el(num ? 'ol' : 'ul'); if (num) list.start = parseInt(m[2], 10); top.list.parentNode.appendChild(list); top.list = list; }
          const li = el('li'); inline(li, m[3]); top.list.appendChild(li); i++;
        }
        continue;
      }
      if (/^ {4}\S/.test(l)) { const body = []; while (i < lines.length && (/^ {4}/.test(lines[i]) || !lines[i].trim())) body.push(lines[i++].slice(4)); into.appendChild(code('', body.join('\n').trimEnd())); continue; }
      const p = []; do p.push(lines[i++]); while (i < lines.length && lines[i].trim() && !ITEM.test(lines[i]) && !FENCE.test(lines[i]) && !HEAD.test(lines[i]) && !/^\s*>/.test(lines[i]) && !(lines[i].includes('|') && SPLIT.test(lines[i + 1] || '')));
      const e = el('p'); inline(e, p.join('\n')); into.appendChild(e);
    }
  };
})();
