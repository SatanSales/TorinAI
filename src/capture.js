// The only file that can give out a picture or a sound of this PC, and only to TorinAI's own screens:
// - the sound that is playing, to draw the moving bars of the Audio panel. The window offers its own picture with it (which it throws away at
//   once) because Windows only gives the sound together with a picture. Never stored or sent.
// - the ONE window the person picked for a Live guide call, once per call. shared() hands it over a single time and then forgets it.
const { desktopCapturer } = require('electron');
function allowSound(session, isOurs, shared = () => null) {
  session.setDisplayMediaRequestHandler((req, cb) => { const w = shared(req.frame); if (w) cb({ video: w }); else if (isOurs(req.frame)) cb({ video: req.frame, audio: 'loopback' }); else cb({}); });
}
// names and small pictures of the open windows, for choosing one; whole screens are never offered
async function openWindows(own) {
  const all = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 320, height: 200 } });
  return all.filter((s) => s.name && !own.includes(s.id)).slice(0, 40).map((s) => ({ id: s.id, name: s.name.slice(0, 160), picture: s.thumbnail && !s.thumbnail.isEmpty() ? s.thumbnail.toDataURL() : '' }));
}
module.exports = { allowSound, openWindows };
