// Your own background, still or moving, behind the full window and the floating bar. The file is copied into the
// app's own local storage on this PC and is never sent anywhere. Both windows read the same copy.
(() => {
  const MAX = 100 * 1024 * 1024;
  const OK = /^(image\/(png|jpeg|gif|webp|avif|apng)|video\/(mp4|webm))$/;
  const db = () => new Promise((res, rej) => { const q = indexedDB.open('torin', 1); q.onupgradeneeded = () => q.result.createObjectStore('bg'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  async function tx(mode, run) {
    const d = await db();
    try { return await new Promise((res, rej) => { const t = d.transaction('bg', mode), r = run(t.objectStore('bg')); t.oncomplete = () => res(r.result); t.onerror = t.onabort = () => rej(t.error); }); }
    finally { d.close(); }
  }
  const make = (blob) => {
    const video = blob.type.startsWith('video/'), e = document.createElement(video ? 'video' : 'img');
    if (video) { e.muted = true; e.loop = true; e.playsInline = true; } else e.alt = '';
    e.src = URL.createObjectURL(blob);
    return e;
  };
  // only accept a file this PC can actually show
  const shows = (blob) => new Promise((res) => {
    const e = make(blob), done = (v) => { URL.revokeObjectURL(e.src); res(v); };
    e.onerror = () => done(false); e[blob.type.startsWith('video/') ? 'onloadeddata' : 'onload'] = () => done(true);
    setTimeout(() => done(false), 15000);
  });

  let now = null;
  const play = () => { if (now && now.tagName === 'VIDEO') { if (document.hidden) now.pause(); else now.play().catch(() => {}); } };
  let turn = 0;
  async function paint() {
    const mine = ++turn;
    let blob = null; try { blob = await tx('readonly', (s) => s.get('file')); } catch {}
    if (mine !== turn) return;
    if (now) { URL.revokeObjectURL(now.src); now.remove(); now = null; }
    document.body.classList.toggle('custombg', !!blob);
    if (!blob) return;
    now = make(blob); now.id = 'bgmedia'; now.setAttribute('aria-hidden', 'true');
    $('card').prepend(now); play();
  }
  const changed = () => { try { localStorage.setItem('torin-bg-changed', String(Date.now())); } catch {} return paint(); };

  window.torinBg = {
    async save(file) {
      if (!file || !OK.test(file.type)) return 'Use a picture, a GIF, or an MP4 or WebM video.';
      if (file.size > MAX) return 'That file is over 100 MB. Try a smaller one.';
      if (!(await shows(file))) return 'That file could not be shown. Try another one.';
      try { await tx('readwrite', (s) => s.put(file.slice(0, file.size, file.type), 'file')); } catch { return 'It could not be saved. Try a smaller file.'; }
      localStorage.removeItem('torin-bg'); // the older still-picture setting
      await changed(); return '';
    },
    async clear() { try { await tx('readwrite', (s) => s.delete('file')); } catch {} localStorage.removeItem('torin-bg'); await changed(); },
  };
  window.addEventListener('storage', (e) => { if (e.key === 'torin-bg-changed') paint(); });
  document.addEventListener('visibilitychange', play);
  paint();
})();
