// Shows copied formatted text safely: the page code is read without running or loading anything, and only plain tags are rebuilt from text.
window.showRich = (into, html) => {
  const OK = new Set(['P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'PRE', 'CODE', 'BLOCKQUOTE', 'TABLE', 'TBODY', 'THEAD', 'TR', 'TD', 'TH', 'HR', 'DIV', 'SPAN', 'SUB', 'SUP']), SKIP = new Set(['SCRIPT', 'STYLE', 'HEAD', 'TITLE', 'TEMPLATE', 'NOSCRIPT', 'SVG', 'MATH', 'IFRAME', 'OBJECT']); let left = 5000;
  const walk = (from, to, deep) => { for (const n of from.childNodes) { if (--left < 0 || deep > 60) return; if (n.nodeType === 3) to.appendChild(document.createTextNode(n.data)); else if (n.nodeType === 1 && !SKIP.has(n.nodeName.toUpperCase())) { const e = document.createElement(OK.has(n.nodeName) ? n.nodeName : 'span'); to.appendChild(e); walk(n, e, deep + 1); } } };
  into.textContent = ''; walk(new DOMParser().parseFromString(String(html), 'text/html').body, into, 0);
};
