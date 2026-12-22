// Compares two texts. Returns [[-1 | 0 | 1, words], ...]: only in the first, in both, only in the second.
(() => {
  function myers(a, b, max) {
    const N = a.length, M = b.length, V = new Map([[1, 0]]), trace = [];
    for (let d = 0; d <= Math.min(N + M, max); d++) {
      trace.push(new Map(V));
      for (let k = -d; k <= d; k += 2) { let x = k === -d || (k !== d && (V.get(k - 1) ?? -1) < (V.get(k + 1) ?? -1)) ? V.get(k + 1) : V.get(k - 1) + 1, y = x - k; while (x < N && y < M && a[x] === b[y]) { x++; y++; } V.set(k, x); if (x >= N && y >= M) { const out = []; let cx = N, cy = M; for (let e = d; e >= 0; e--) { const T = trace[e], q = cx - cy, pk = q === -e || (q !== e && (T.get(q - 1) ?? -1) < (T.get(q + 1) ?? -1)) ? q + 1 : q - 1, px = e ? T.get(pk) : 0, py = e ? px - pk : 0; while (cx > px && cy > py) out.push([0, a[--cx]]), cy--; if (e) { if (cx === px) out.push([1, b[--cy]]); else out.push([-1, a[--cx]]); } } return out.reverse(); } }
    }
    return null;
  }
  const join = (l) => { const out = []; for (const [k, t] of l) { const e = out[out.length - 1]; if (e && e[0] === k) e[1] += t; else out.push([k, t]); } return out; };
  function part(a, b, max) { let s = 0, e = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++; while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++; const x = a.slice(s, a.length - e), y = b.slice(s, b.length - e); return [...a.slice(0, s).map((t) => [0, t]), ...(myers(x, y, max) || [...x.map((t) => [-1, t]), ...y.map((t) => [1, t])]), ...a.slice(a.length - e).map((t) => [0, t])]; }
  const lines = (t) => t.match(/[^\n]*\n|[^\n]+$/g) || [], bits = (t) => t.match(/\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu) || [];
  window.diffText = (one, two) => {
    const l = part(lines(one.replace(/\r\n?/g, '\n')), lines(two.replace(/\r\n?/g, '\n')), 1500), out = []; let del = '', ins = ''; // first by line, then by word inside the lines that changed
    const flush = () => { if (del && ins) out.push(...part(bits(del), bits(ins), 1200)); else if (del) out.push([-1, del]); else if (ins) out.push([1, ins]); del = ins = ''; }; for (const [k, t] of l) { if (k < 0) del += t; else if (k > 0) ins += t; else { flush(); out.push([0, t]); } } flush(); return join(out);
  };
  window.showDiff = (into, one, two) => {
    const d = window.diffText(one, two), box = document.createElement('div'), sum = document.createElement('p'); box.className = 'diff'; let gone = 0, more = 0; const count = (t) => (t.match(/[\p{L}\p{N}_]+/gu) || []).length;
    d.forEach(([k, t], i) => { if (k < 0) gone += count(t); if (k > 0) more += count(t); if (!k && t.length > 700) t = (i ? t.slice(0, 250) : '') + '\n…\n' + (i < d.length - 1 ? t.slice(-250) : ''); const s = document.createElement(k < 0 ? 'del' : k > 0 ? 'ins' : 'span'); s.textContent = t; box.appendChild(s); });
    const same = !d.some((x) => x[0]); sum.className = 'ulead'; sum.textContent = same ? 'No differences.' : `${gone} word${gone === 1 ? '' : 's'} only in the first (red), ${more} only in the second (green).`; into.textContent = ''; into.appendChild(sum); if (!same) into.appendChild(box);
  };
})();
