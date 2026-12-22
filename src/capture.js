// The sound this PC is playing, only for TorinAI's own screens and only to draw the moving bars of the Audio panel. It is never stored or sent.
// the window offers its own picture (which it throws away at once) because Windows only gives the sound together with a picture
function allowSound(session, isOurs) {
  session.setDisplayMediaRequestHandler((req, cb) => { if (isOurs(req.frame)) cb({ video: req.frame, audio: 'loopback' }); else cb({}); });
}
module.exports = { allowSound };
