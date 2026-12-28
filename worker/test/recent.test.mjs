// Test of the recent connections part of the dashboard (docs/recent.js) in a very small fake page. Run with: node worker/test/recent.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

let passed = 0;
const test = async (name, fn) => { try { await fn(); passed++; console.log('ok   ' + name); } catch (e) { console.error('FAIL ' + name + '\n' + e.stack); process.exitCode = 1; } };

class El {
  constructor(tag) { this.tag = tag; this.children = []; this.style = {}; this.className = ''; this._text = ''; this.listeners = {}; this.value = ''; this.checked = false; }
  appendChild(c) { this.children.push(c); return c; }
  insertBefore(c, ref) { const i = this.children.indexOf(ref); if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); return c; }
  addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join(''); }
  querySelector(sel) { return sel === 'footer' ? this.children.find((c) => c.tag === 'footer') ?? null : null; }
  click() { (this.listeners.click || []).forEach((f) => f()); }
}
const textNode = (t) => { const e = new El('#text'); e._text = t; return e; };

const main = new El('main'); const footer = new El('footer'); main.appendChild(footer);
const doc = { querySelector: (s) => (s === 'main' ? main : null), createElement: (t) => new El(t), createTextNode: textNode, head: new El('head'), hidden: false };
const rows = [
  { t: 1000, e: 90000, d: 90, a: 60, c: 'NL', r: 'NL-UT', n: 'Utrecht', p: 'ios', dv: 'phone', g: 'nl', v: '1.8.3', x: { browser: 'safari', mode: 'installed' }, ne: 4, ns: 3, nr: 1, sc: ['quiz', 'atlas'], open: false },
  { t: 5000, e: 200000, d: 15, a: 10, c: 'DE', r: 'DE-BE', n: 'Berlin', p: 'web', dv: 'desktop', g: 'en', v: '1.8.2', x: {}, ne: 0, ns: 0, nr: 0, sc: [], open: false },
  { t: 9000, e: 300000, d: 400, a: 90, c: 'NL', r: 'NL-NH', n: 'Amsterdam', p: 'android', dv: 'phone', g: 'nl', v: '1.8.3', x: { ref: 'github' }, ne: 20, ns: 9, nr: 0, sc: ['course'], open: true },
];
const calls = [];
const ctx = {
  window: {}, document: doc, Intl, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, Blob: class { constructor(p) { this.p = p; } }, setInterval() {}, setTimeout() {}, Date,
  fetch: async (u) => { calls.push(u); return { ok: true, json: async () => (u.endsWith('/recent') ? { now: 310000, rows } : { hw: new Array(168).fill(0).map((_, i) => (i === 30 ? 5 : 0)), durBy: { ios: { sum: 90000, n: 1 }, web: { sum: 30000, n: 2 } } }) }; },
};
ctx.window.STATS_URL = 'https://w.example'; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL('../../docs/recent.js', import.meta.url), 'utf8'), ctx);
const flush = () => new Promise((r) => setTimeout(r, 20));
await flush();
const R = ctx.window.__recent;
const all = (e, f, out = []) => { if (f(e)) out.push(e); (e.children || []).forEach((c) => all(c, f, out)); return out; };

await test('the page asks for the recent connections and the totals, and builds its sections before the footer', () => {
  assert.deepEqual(calls.sort(), ['https://w.example/recent', 'https://w.example/stats']);
  assert.ok(main.children.indexOf(footer) === main.children.length - 1); assert.ok(main.children.length >= 5);
});
await test('the list shows one line per connection with place, platform, duration and status', () => {
  const lines = all(main, (e) => e.className.startsWith('rc-row'));
  assert.equal(lines.length, 1 + 3);
  const text = lines.slice(1).map((l) => l.textContent).join('\n');
  assert.match(text, /Utrecht/); assert.match(text, /Berlin/); assert.match(text, /Amsterdam/); assert.match(text, /iPhone-app/); assert.match(text, /1 m 30 s/); assert.match(text, /open/); assert.match(text, /afgesloten/); assert.match(text, /1 fout/); assert.match(text, /Quiz/);
});
await test('filters: platform, period, search and only-errors; sorting by duration', () => {
  const now = 310000;
  assert.equal(R.filterRows(rows, { platform: 'ios', period: 'd14' }, now).length, 1);
  assert.equal(R.filterRows(rows, { period: 'open' }, now).length, 1);
  assert.equal(R.filterRows(rows, { period: 'h1', q: 'berlin' }, now).length, 1);
  assert.equal(R.filterRows(rows, { period: 'h1', errors: true }, now)[0].n, 'Utrecht');
  assert.equal(R.filterRows(rows, { period: 'h1', sort: 'long' }, now)[0].n, 'Amsterdam');
  assert.equal(R.filterRows(rows, { period: 'h1', q: 'quiz' }, now).length, 1);
});
await test('the summary: counts, average, middle, longest, short visits, errors, places', () => {
  const s = R.summary(rows);
  assert.equal(s.n, 3); assert.equal(Math.round(s.avg), 168); assert.equal(s.med, 90); assert.equal(s.max, 400); assert.equal(s.short, 1); assert.equal(s.errs, 1); assert.equal(s.places, 3); assert.equal(Math.round(s.act), 53);
});
await test('the CSV has a header and one line per row, quotes are doubled and formulas are defused', () => {
  const evil = [{ ...rows[0], n: '=HYPERLINK("x")', sc: ['a b'] }];
  const csv = R.toCsv(evil).split('\n');
  assert.equal(csv.length, 2); assert.match(csv[0], /^start_utc,eind_utc,duur_s/); assert.ok(csv[1].includes('"\'=HYPERLINK(""x"")"')); assert.equal(R.toCsv(rows).split('\n').length, 4);
});
await test('clicking a line opens the details of that connection', () => {
  const utrecht = all(main, (e) => e.className === 'rc-row').find((l) => /Utrecht/.test(l.textContent));
  utrecht.click();
  assert.ok(all(main, (e) => e.className === 'rc-det').length === 1);
  assert.match(all(main, (e) => e.className === 'rc-det')[0].textContent, /Safari/);
});
console.log(passed + ' dashboard tests passed');
