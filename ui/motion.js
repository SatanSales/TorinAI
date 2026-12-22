// A soft light that follows the mouse along the edge of the card under it. One listener for all cards; it only sets two numbers that glass.css uses.
(() => {
  const CARDS = '.ucard, .gtile, .lay, #welcome button, #dock #row, details.grp, .sam-pill, .sam-tray'; let at = null, waiting = false;
  document.addEventListener('pointermove', (e) => {
    at = e; if (waiting) return; waiting = true;
    requestAnimationFrame(() => { waiting = false; const c = at.target.closest?.(CARDS); if (!c) return; const r = c.getBoundingClientRect(); c.style.setProperty('--mouse-x', Math.round(at.clientX - r.left) + 'px'); c.style.setProperty('--mouse-y', Math.round(at.clientY - r.top) + 'px'); });
  }, { passive: true });
})();
