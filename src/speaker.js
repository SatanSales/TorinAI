// The process of the loaded voice (loaded.js starts it, in the folder of the voice). It gets sounds and gives back samples, 24 000 a second. It opens nothing but
// the voice files and the free engine, and has no connection to anything else.
const { VOICE } = require('./catalog'); let voice = null;
process.parentPort.on('message', async ({ data: m }) => {
  const answer = (a) => process.parentPort.postMessage(a);
  try {
    // only short names: the engine cannot read a path with letters like é
    if (m.open) { const { OfflineTts } = require('sherpa-onnx-node'); voice = await OfflineTts.createAsync(VOICE.open()); return answer({ ready: true }); }
    const { samples } = await voice.generateAsync({ text: '', enableExternalBuffer: false, generationConfig: { sid: m.sid, speed: 1, phonemeCodepoints: m.parts.map((s) => [...s].map((c) => c.codePointAt(0))) } });
    const out = Buffer.alloc(samples.length * 2); for (let i = 0; i < samples.length; i++) out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), i * 2); answer({ id: m.id, data: out });
  } catch (e) { answer({ id: m.open ? 'open' : m.id, error: String((e && e.message) || e).slice(0, 200) }); }
});
