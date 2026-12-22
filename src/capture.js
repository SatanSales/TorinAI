// The two things TorinAI can take from this PC, and only for its own screens:
// 1. one picture of the screen, each time the person presses the screenshot button (it appears as a preview first; nothing is sent until Send);
// 2. the sound that is playing, only to draw the moving bars of the Audio panel. It is never stored or sent.
const { desktopCapturer, screen } = require('electron');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function screenshot(windows, hide = true) {
  const seen = windows.filter((w) => !w.isDestroyed() && w.isVisible());
  const d = seen[0] ? screen.getDisplayMatching(seen[0].getBounds()) : screen.getPrimaryDisplay();
  const k = Math.min(1, 2560 / Math.max(d.size.width * d.scaleFactor, d.size.height * d.scaleFactor)) * d.scaleFactor;
  try {
    if (hide) for (const w of seen) w.setOpacity(0); // TorinAI steps out of the picture for a moment
    await pause(220);
    const all = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(d.size.width * k), height: Math.round(d.size.height * k) } });
    const hit = all.find((s) => s.display_id === String(d.id)) || (all.length === 1 ? all[0] : null);
    if (!hit || hit.thumbnail.isEmpty()) return null;
    return hit.thumbnail.toJPEG(88).toString('base64');
  } finally { for (const w of seen) if (!w.isDestroyed()) w.setOpacity(1); }
}
// the window offers its own picture (which it throws away at once) because Windows only gives the sound together with a picture
function allowSound(session, isOurs) {
  session.setDisplayMediaRequestHandler((req, cb) => { if (isOurs(req.frame)) cb({ video: req.frame, audio: 'loopback' }); else cb({}); });
}
module.exports = { screenshot, allowSound };
