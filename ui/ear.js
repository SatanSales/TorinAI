// Listens to the sound of this PC for the moving bars. It is measured in this window and thrown away; nothing is recorded or sent.
window.makeEar = ({ wanted, onChange = () => {}, onStart = () => {} }) => {
  let ear = null, asking = false, failed = 0;
  function deaf() { if (!ear) return; const e = ear; ear = null; e.st.getTracks().forEach((t) => t.stop()); e.ctx.close().catch(() => {}); onChange(false); }
  async function listen() {
    if (ear || asking || failed > 2) return; asking = true;
    try {
      const st = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      st.getVideoTracks().forEach((t) => t.stop());
      if (!st.getAudioTracks().length) throw new Error('no sound');
      const ctx = new AudioContext(), an = ctx.createAnalyser(); an.fftSize = 4096; an.smoothingTimeConstant = .72; an.minDecibels = -85; an.maxDecibels = -18; ctx.createMediaStreamSource(st).connect(an);
      ear = { st, ctx, an, data: new Uint8Array(an.frequencyBinCount) }; st.getAudioTracks()[0].onended = deaf; failed = 0; if (!wanted()) deaf(); else onStart();
    } catch { failed++; } finally { asking = false; onChange(!!ear); }
  }
  return {
    on: () => !!ear, deaf, sync() { if (wanted()) listen(); else deaf(); },
    // fills "level" (0 to 1 for each bar, low notes first); a bar falls slowly
    read(level) {
      if (!ear) { level.fill(0); return; } const { an, data, ctx } = ear, N = level.length, hz = ctx.sampleRate / an.fftSize; an.getByteFrequencyData(data);
      for (let i = 0; i < N; i++) { const a = 45 * Math.pow(300, i / N), b = 45 * Math.pow(300, (i + 1) / N); let top = 0; for (let k = Math.floor(a / hz); k <= Math.ceil(b / hz) && k < data.length; k++) top = Math.max(top, data[k]); level[i] = Math.max(top / 255, level[i] - .05); }
    },
  };
};
