// Turns what the hardware script found into three suggestions: the fastest useful model, the best balance, and the most capable one this PC can carry.
// Nothing is run or sent anywhere. Every memory figure and speed here is an estimate, and the screen says so.
const { CHECKED, CONTEXT, RUNTIME, FORMAT, MODELS, pageOf, getOf, pullOf, cardOf } = require('./catalog');
const GIB = 2 ** 30;
const num = (v) => (Number.isFinite(+v) && +v > 0 ? +v : 0);
const text = (v) => String(v == null ? '' : v).replace(/[^\x20-\x7e]/g, '').trim().slice(0, 80);
const one = (n) => Math.round(n * 10) / 10;

// the script's answer, checked and made plain; bytes become GiB
function readHardware(j) {
  j = j || {};
  const ram = num(j.ramTotal) / GIB, free = num(j.ramFree) / GIB;
  if (!ram) return null;
  const gpus = (Array.isArray(j.gpus) ? j.gpus : []).slice(0, 8).map((g) => {
    const card = cardOf(g && g.name), vram = num(g && g.vram) / GIB;
    return { name: text(g && g.name), vram: one(vram), free: num(g && g.free) ? one(num(g.free) / GIB) : null, driver: text(g && g.driver), ...card, own: card.own && vram >= 3 };
  }).filter((g) => g.name);
  return { cpu: text(j.cpu), cores: num(j.cores), threads: num(j.threads), arch: text(j.arch), os: text(j.os), ram: one(ram), ramFree: one(free),
    ramSpeed: Math.min(num(j.ramSpeed), 12000), sticks: num(j.sticks), disk: one(num(j.diskFree) / GIB), drive: text(j.drive), gpus, many: gpus.filter((g) => g.own).length > 1 };
}

// what a model may really use: not what is advertised, but what is free, less a reserve for Windows and other programs
function budget(h) {
  const gpu = h.gpus.filter((g) => g.own && g.api).sort((a, b) => b.vram - a.vram)[0] || null;
  const vram = gpu ? Math.max(0, Math.min(gpu.free === null ? gpu.vram - 1.2 : gpu.free, gpu.vram - 0.8) - 0.3) : 0;
  const ram = Math.max(0, Math.min(h.ramFree - 1, h.ram - 3.5));
  const ramBw = h.ramSpeed ? (h.ramSpeed * 8 * Math.min(2, h.sticks || 1)) / 1000 : 40;
  const gpuBw = gpu ? gpu.speed || (gpu.vram >= 16 ? 500 : gpu.vram >= 10 ? 350 : 200) : 0;
  return { gpu, vram: one(vram), ram: one(ram), ramBw, gpuBw };
}

// where a model would run, what it would take, and how fast it would write
function fit(m, b, disk) {
  const file = m.bytes / GIB, need = file + m.kv + 0.6, active = file * (m.active || 1);
  let where, vram = 0, ram = 0;
  if (b.gpu && need <= b.vram) { where = 'gpu'; vram = need; ram = 1; }
  else if (b.gpu && b.vram >= 2 && need - b.vram <= b.ram * 0.9) { where = 'split'; vram = b.vram; ram = need - b.vram + 1; }
  else if (need <= b.ram * 0.9) { where = 'cpu'; ram = need; }
  else return null;
  if (disk && disk < file + 5) return null;
  const share = where === 'gpu' ? 1 : where === 'cpu' ? 0 : vram / need;
  const seconds = (share ? (active * share) / b.gpuBw : 0) + (share < 1 ? (active * (1 - share)) / b.ramBw : 0);
  const best = Math.min(250, 1 / seconds);
  return { where, vram: one(vram), ram: one(ram), raw: 1 / seconds, lo: Math.max(1, Math.round(best * 0.45)), hi: Math.max(2, Math.round(best * 0.75)) };
}

// the names follow from the figures: the quickest of the chosen is the fastest, and one that is both slower and less capable than it is left out
function name(chosen) {
  const fast = [...chosen].sort((a, b) => b.f.raw - a.f.raw || b.m.q - a.m.q)[0];
  const rest = chosen.filter((x) => x !== fast && x.m.q >= fast.m.q).sort((a, b) => a.m.q - b.m.q || b.f.raw - a.f.raw);
  const names = rest.length === 2 ? ['Best balance', 'Most capable'] : rest.length ? [rest[0].m.q > fast.m.q ? 'Most capable' : 'Best balance'] : [];
  return [['Fastest', fast], ...rest.map((x, i) => [names[i], x])];
}

function pick(list) {
  const fastest = (l) => [...l].sort((a, b) => b.f.raw - a.f.raw)[0];
  const ablest = (l) => [...l].sort((a, b) => b.m.q - a.m.q || b.f.lo - a.f.lo)[0];
  if (!list.length) return [];
  const strong = ablest(list.filter((x) => x.f.lo >= 5)) || fastest(list);
  const rest = list.filter((x) => x !== strong);
  const onCard = rest.filter((x) => x.f.where === 'gpu'), pool = onCard.length ? onCard : rest;
  const useful = pool.filter((x) => x.m.q >= 4 && x.m.q < strong.m.q);
  const fast = fastest(useful.length ? useful : pool.filter((x) => x.m.q >= 2).length ? pool.filter((x) => x.m.q >= 2) : pool);
  const others = rest.filter((x) => x !== fast);
  const usable = others.filter((x) => x.f.raw >= strong.f.raw), between = usable.filter((x) => fast && x.m.q >= fast.m.q && x.m.q <= strong.m.q && x.f.lo >= 8);
  const onGpu = between.filter((x) => x.f.where === 'gpu');
  const even = ablest(onGpu.length ? onGpu : between.length ? between : usable);
  return name([fast, even, strong].filter(Boolean));
}

const RUNS = { gpu: 'On the graphics card', split: 'Shared: graphics card and processor (slower)', cpu: 'On the processor only (slowest)' };
function card(m, f, rank) {
  return { rank, id: m.id, name: m.name, by: m.by, params: m.params, quant: m.quant, format: FORMAT, download: one(m.bytes / 1e9), ram: f.ram, vram: f.vram,
    speed: `${f.lo} to ${f.hi} tokens a second`, runs: RUNS[f.where], strengths: m.strengths, good: m.good, weak: m.weak, pictures: m.pictures, page: pageOf(m), get: getOf(m), pull: pullOf(m) };
}
const WHY = {
  Fastest: 'The quickest useful model for this PC. Answers start soonest; it knows and reasons less than the others.',
  'Best balance': 'For daily use: more capable than the fastest one while still comfortable on this PC.',
  'Most capable': 'The most this PC can carry reliably. Expect slower answers.',
};
function recommend(hardware) {
  const b = budget(hardware);
  const list = MODELS.map((m) => ({ m, f: fit(m, b, hardware.disk) })).filter((x) => x.f);
  const models = pick(list).map(([rank, x]) => ({ ...card(x.m, x.f, rank), why: WHY[rank] }));
  return { hardware, usable: { vram: b.vram, ram: b.ram }, models, checked: CHECKED, context: CONTEXT, runtime: { name: RUNTIME.name, page: RUNTIME.page } };
}
module.exports = { readHardware, budget, fit, recommend };
