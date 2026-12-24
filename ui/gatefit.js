// The gate of the start screen and the card inside it. The gate is as big as the window allows; the card is made for its opening, with air on every side.
// space/scene.js draws the gate from the same numbers, so the two always belong together. When the opening is too small for words, the older way
// stays: the card takes the size it needs and the gate stands around it.
(() => {
  // the gate in its own units (the pictures in space/gates.js are 1240 x 860 of them): middle of a post, inner side of a post, where the rope under the lower beam ends, waterline
  const POST = 325, INNER = 274, UNDER = 335, WATER = 803, TOP = 48, BIG = 1.2, LEAST = .66;
  window.gateRoom = (v, box) => {
    if (!v || !box || !v.width) return null; const mid = (box.left + box.right) / 2, side = Math.min(mid - v.left, v.right - mid), whole = (box.top - v.top - 8) / (WATER - TOP);
    const k = Math.min(BIG, side / (POST + 34), Math.max(whole, LEAST)), up = Math.max(box.top - WATER * k, v.top + 44 - 150 * k), top = up + UNDER * k, w = INNER * 2 * k, h = box.top - top;
    return w >= 330 && h >= 240 ? { k, mid, up, top, w, h, half: POST * k } : null;
  };
  if (!work) return; const card = $('welcome'), rect = (e) => e.getBoundingClientRect(); let title = 0;
  // the title in the biggest pixel letters that keep it on one line
  const letters = () => { const h = card.querySelector('h2'), w = h && h.clientWidth; if (!w || w === title) return; title = w; window.welcomeTitle?.(w); };
  function place() {
    if (card.hidden) return; const on = body.classList.contains('desk') && body.dataset.view === 'chat', v = rect($('view')), g = on ? gateRoom(v, rect($('row'))) : null, put = (n, x) => card.style.setProperty(n, x);
    let fits = !!g; body.classList.toggle('ingate', fits); card.classList.remove('brief');
    if (g) {
      const gap = Math.max(16, 30 * g.k), wide = Math.min(560, g.w - gap * 2); card.classList.toggle('slim', wide < 470); put('--w', Math.round(wide) + 'px'); put('--x', Math.round(g.mid - v.left - wide / 2) + 'px'); letters();
      if (card.offsetHeight > g.h - 28) card.classList.add('brief'); const high = card.offsetHeight; fits = high <= g.h - 16; body.classList.toggle('ingate', fits);
      put('--y', Math.round(g.top - v.top + (g.h - high) * .45) + 'px'); // a little above the middle looks like the middle
    }
    letters();
  }
  let due = 0; const soon = () => { if (!due) due = requestAnimationFrame(() => { due = 0; place(); }); }, watch = new ResizeObserver(soon); for (const e of [$('view'), $('row'), card]) watch.observe(e);
  window.fitWelcome = (fresh) => { if (fresh) title = 0; place(); }; window.addEventListener('looked', () => { title = 0; soon(); }); place();
})();
