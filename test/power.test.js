// The shutdown timer, always with a stand-in for the Windows program.
const test = require('node:test'); const assert = require('node:assert'); const { createPower, minutes } = require('../src/power');
function rig({ codes = [], saved = null, up = 1e6, t = 1e12 } = {}) { const s = { ran: [], saved, warned: [], t, up }; s.p = createPower({ run: async (a) => { s.ran.push(a.join(' ')); return codes.length ? codes.shift() : 0; }, load: () => s.saved, save: (d) => { s.saved = d; }, warn: (a) => s.warned.push(a), now: () => s.t, up: () => s.up }); return s; }
test('a time is handed to Windows in seconds, changed by calling off the old one first, and cancelled', async () => {
  const s = rig(); assert.deepStrictEqual(await s.p.run('plan', { minutes: 15 }), { at: 1e12 + 15 * 60000 }); await s.p.run('plan', { minutes: 90 }); assert.deepStrictEqual(s.ran, ['/s /t 900', '/a', '/s /t 5400']);
  assert.deepStrictEqual(await s.p.run('cancel'), { at: 0, none: false }); assert.strictEqual(s.saved, null); assert.strictEqual((await s.p.run('get')).at, 0); s.p.stop();
});
test('only whole minutes from 1 to 1440 are taken; nothing else reaches Windows', async () => {
  const s = rig(); for (const m of [0, -5, 1.5, 1441, NaN, '15', '15 /r', null, undefined, {}]) { assert.strictEqual(minutes(m), 0); assert.ok((await s.p.run('plan', { minutes: m })).error); } assert.ok((await s.p.run('plan')).error && (await s.p.run('format')).error); assert.deepStrictEqual(s.ran, []);
});
test('what Windows refuses is said, and nothing is shown as planned', async () => {
  for (const [code, re] of [[1190, /something else/], [5, /this account/], [-1, /nothing is planned/]]) { const s = rig({ codes: [code] }), r = await s.p.run('plan', { minutes: 30 }); assert.match(r.error, re); assert.strictEqual((await s.p.run('get')).at, 0); }
  const n = rig({ codes: [1116] }); assert.deepStrictEqual(await n.p.run('cancel'), { at: 0, none: true });
  const f = rig({ codes: [0, 87] }); await f.p.run('plan', { minutes: 30 }); const r = await f.p.run('cancel'); assert.ok(r.error && r.at > 0, 'a cancel that failed never says it is off'); f.p.stop();
});
test('closing TorinAI keeps it, a restart of the PC forgets it, and taking the permission back calls it off', async () => {
  const a = rig(); await a.p.run('plan', { minutes: 60 }); a.p.stop(); const b = rig({ saved: a.saved, t: 1e12 + 60000, up: 1e6 + 60000 }); assert.strictEqual((await b.p.run('get')).at, a.saved.at); await b.p.drop(); assert.deepStrictEqual(b.ran, ['/a']);
  const c = rig({ saved: a.saved, t: 1e12 + 600000, up: 30000 }); assert.strictEqual((await c.p.run('get')).at, 0); await c.p.drop(); assert.deepStrictEqual(c.ran, []); b.p.stop();
});
test('a warning comes five minutes before, and not after a cancel', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const s = rig(); await s.p.run('plan', { minutes: 15 }); t.mock.timers.tick(9 * 60000); assert.strictEqual(s.warned.length, 0); t.mock.timers.tick(61000); assert.strictEqual(s.warned.length, 1);
  await s.p.run('plan', { minutes: 30 }); await s.p.run('cancel'); t.mock.timers.tick(30 * 60000); assert.strictEqual(s.warned.length, 1);
});
