// Extends the statistics object (stats.js) with what it does not do itself:
// 1. an error log that says WHERE something went wrong (file and line, the address of a file that did not load, the address that was blocked) and WHAT (the message), grouped, newest first.
//    It comes back as errLog in GET /stats. Only counts are kept: per group the number of times, first and last time, and counts per platform, version, screen and last button.
//    No session code, no address, no text typed by a person: every field is checked against a fixed pattern.
// 2. emptying the list of recent connections (only reachable through index.js, for the owner).
import { Stats as Base } from './stats.js';

const KINDS = /^(js|promise|net|model|csp|res)$/;
const TEXT = /^[\p{L}\p{M}\p{N} .:_\-\/()|,']{1,80}$/u;
const MAX_GROUPS = 80;
const MAX_TALLY = 6;
const text = (v, max) => { const s = String(v == null ? '' : v).slice(0, max); return TEXT.test(s) ? s : ''; };
const tally = (o, key) => { if (key in o || Object.keys(o).length < MAX_TALLY) o[key] = (o[key] || 0) + 1; };

export class Stats extends Base {
  takeErrors(b, now) {
    if (!Array.isArray(b.er)) return;
    const platform = /^(web|ios|android|desktop)$/.test(String(b.platform)) ? b.platform : '?';
    const version = /^[0-9][0-9.]{0,9}$/.test(String(b.version)) ? b.version : '?';
    const log = this.t.errLog && typeof this.t.errLog === 'object' ? this.t.errLog : (this.t.errLog = {});
    for (const e of b.er.slice(0, 3)) {
      if (!e || typeof e !== 'object') continue;
      const kind = String(e.k || '');
      if (!KINDS.test(kind)) continue;
      const w = text(e.w, 60), m = text(e.m, 80), s = text(e.s, 28), a = text(e.a, 28);
      if (!w && !m) continue;
      const key = kind + '|' + w + '|' + m;
      let g = log[key];
      if (!g) {
        const keys = Object.keys(log);
        if (keys.length >= MAX_GROUPS) {
          let old = keys[0];
          for (const k2 of keys) if (log[k2].l < log[old].l) old = k2;
          delete log[old];
        }
        g = log[key] = { k: kind, w, m, n: 0, f: now, l: now, p: {}, v: {}, s: {}, a: {} };
      }
      g.n++;
      g.l = now;
      tally(g.p, platform);
      tally(g.v, version);
      if (s) tally(g.s, s);
      if (a) tally(g.a, a);
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/clear-recent') {
      await this.load();
      this.recent = [];
      this.recentDirty = false;
      await this.state.storage.put('recent', []);
      return Response.json({ ok: true });
    }
    if (url.pathname === '/ping' && request.method === 'POST') {
      const raw = await request.text();
      try {
        const b = JSON.parse(raw);
        if (b && Array.isArray(b.er)) { await this.load(); this.takeErrors(b, Date.now()); }
      } catch { /* not JSON: the base class answers */ }
      return super.fetch(new Request(request.url, { method: 'POST', headers: request.headers, body: raw }));
    }
    const res = await super.fetch(request);
    if (url.pathname === '/stats' && res.ok) {
      const j = await res.json();
      j.errLog = Object.values((this.t && this.t.errLog) || {}).sort((a, b) => b.l - a.l).slice(0, 60);
      return Response.json(j);
    }
    return res;
  }
}
