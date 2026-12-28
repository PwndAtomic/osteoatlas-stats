// Test of the statistics Durable Object (worker/src/stats.js), with a fake storage and a fake clock. Run with: node worker/test/stats.test.mjs
import assert from 'node:assert/strict';
import { Stats } from '../src/stats.js';

let passed = 0;
const test = async (name, fn) => { try { await fn(); passed++; console.log('ok   ' + name); } catch (e) { console.error('FAIL ' + name + '\n' + e.stack); process.exitCode = 1; } };
const realNow = Date.now; let clock = Date.UTC(2026, 11, 28, 8, 0, 0);
Date.now = () => clock;

const storage = () => { const m = new Map(); return { async get(k) { return m.get(k); }, async put(k, v) { m.set(k, structuredClone(v)); }, m }; };
const make = (st = storage()) => ({ obj: new Stats({ storage: st }), st });
const ping = (obj, body, geo = {}) => obj.fetch(new Request('https://stats.internal/ping', { method: 'POST', headers: { 'content-type': 'application/json', 'x-country': geo.country ?? 'NL', 'x-region': geo.region ?? 'UT', 'x-region-name': 'Utrecht', 'x-city': geo.city ?? 'Utrecht', 'x-lat': '52.09', 'x-lon': '5.12' }, body: JSON.stringify(body) }));
const get = async (obj, path) => (await obj.fetch(new Request('https://stats.internal' + path))).json();

await test('a finished session becomes one line with place, time, duration, activity and what was done', async () => {
  const { obj } = make();
  await ping(obj, { sid: 'AAAAAAAA1', first: true, act: true, platform: 'ios', device: 'phone', lang: 'nl', version: '1.8.3', browser: 'safari', os: 'ios', mode: 'installed', viewport: 'xs', ref: 'direct', ev: { scr_quiz: 2, qz_start: 1 }, st: { Humerus: 3 } });
  clock += 30000; await ping(obj, { sid: 'AAAAAAAA1', act: false, ev: { scr_atlas: 1, err_js: 1 } });
  clock += 30000; await ping(obj, { sid: 'AAAAAAAA1', act: true });
  clock += 200000; await ping(obj, { sid: 'BBBBBBBB2', first: true, act: true, platform: 'web', device: 'desktop', lang: 'en', version: '1.8.3' }, { country: 'DE', region: 'BE', city: 'Berlin' });
  const r = await get(obj, '/recent');
  const done = r.rows.find((x) => !x.open), open = r.rows.find((x) => x.open);
  assert.equal(r.rows.length, 2);
  assert.equal(done.c, 'NL'); assert.equal(done.n, 'Utrecht'); assert.equal(done.p, 'ios'); assert.equal(done.dv, 'phone'); assert.equal(done.v, '1.8.3');
  assert.equal(done.d, 75); assert.equal(done.a, 67); assert.equal(done.ne, 5); assert.equal(done.ns, 3); assert.equal(done.nr, 1);
  assert.deepEqual(done.sc.sort(), ['atlas', 'quiz']); assert.equal(done.x.browser, 'safari'); assert.equal(done.x.mode, 'installed'); assert.equal(done.x.ref, 'direct');
  assert.equal(open.n, 'Berlin'); assert.equal(open.open, true);
});
await test('a line holds no session code, no address and no position', async () => {
  const { obj } = make();
  await ping(obj, { sid: 'CCCCCCCC3', first: true, act: true, platform: 'web' });
  clock += 300000; await ping(obj, { sid: 'DDDDDDDD4', first: true, platform: 'web' });
  const text = JSON.stringify(await get(obj, '/recent'));
  for (const bad of ['CCCCCCCC3', 'DDDDDDDD4', '52.09', '5.12', '"la"', '"lo"', 'sid']) assert.ok(!text.includes(bad), bad);
});
await test('lines older than 14 days are dropped and the list never holds more than 200', async () => {
  const { obj } = make();
  for (let i = 0; i < 230; i++) { clock += 100000; await ping(obj, { sid: 'S' + String(i).padStart(8, '0'), first: true, platform: 'web' }); }
  const r = await get(obj, '/recent');
  assert.ok(r.rows.length <= 200 && r.rows.length >= 199);
  clock += 15 * 86400000; await ping(obj, { sid: 'ZZZZZZZZ9', first: true, platform: 'web' });
  const r2 = await get(obj, '/recent');
  assert.equal(r2.rows.length, 1); assert.equal(r2.rows[0].open, true);
});
await test('the lines survive a restart of the object (they are in storage)', async () => {
  const st = storage(); const a = make(st).obj;
  await ping(a, { sid: 'EEEEEEEE5', first: true, act: true, platform: 'desktop', device: 'desktop' });
  clock += 300000; await ping(a, { sid: 'FFFFFFFF6', first: true, platform: 'web' });
  const b = make(st).obj;
  const r = await get(b, '/recent');
  assert.ok(r.rows.some((x) => !x.open && x.p === 'desktop'));
});
await test('the totals get the weekday-hour counts and the average length per platform', async () => {
  const { obj } = make();
  await ping(obj, { sid: 'GGGGGGGG7', first: true, platform: 'ios' });
  clock += 300000; await ping(obj, { sid: 'HHHHHHHH8', first: true, platform: 'web' });
  const s = await get(obj, '/stats');
  assert.equal(s.hw.length, 168); assert.equal(s.hw.reduce((a, b) => a + b, 0), s.total);
  assert.ok(s.durBy.ios && s.durBy.ios.n === 1 && s.durBy.ios.sum > 0);
  assert.ok('live' in s && 'days' in s && 'liveDetail' in s);
});
Date.now = realNow;
console.log(passed + ' statistics tests passed');
