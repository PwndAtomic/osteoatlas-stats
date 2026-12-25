// One small Durable Object that keeps the numbers. It stores no names, no addresses and no device numbers:
// a session gets a random code that lives only in the memory of that open page or app, and the server forgets it 90 seconds after the last sign of life (three beats of 30 seconds).
// Counted per new session: platform, language, version, country and province or region of any country (worked out by the network, never stored per person), kind of screen, theme, hour and weekday (UTC).
const LIVE_MS = 90000;
const KEEP_DAYS = 120;
const BEAT_GUESS_MS = 15000; // a session is about half a beat longer than the time between its first and last sign
const MAX_SESSION_MS = 4 * 3600 * 1000;
const MAX_REGIONS = 400;

const clean = (value, re, max) => {
  const s = String(value == null ? '' : value).slice(0, max);
  return re.test(s) ? s : '';
};
const bump = (obj, key) => { const k = key || 'other'; obj[k] = (obj[k] || 0) + 1; };
const fresh = () => ({
  total: 0, platform: {}, lang: {}, version: {}, country: {}, region: {}, regionName: {}, device: {}, theme: {},
  hours: new Array(24).fill(0), weekdays: new Array(7).fill(0), dur: { sum: 0, n: 0 }, blocked: {}, lastPing: 0,
  days: {}, peak: { live: 0, at: 0 },
});
const rec = (v) => (typeof v === 'number' ? { f: v, l: v } : v);

export class Stats {
  constructor(state) {
    this.state = state;
    this.loaded = false;
    this.sessions = {};
    this.t = null;
  }

  async load() {
    if (this.loaded) return;
    const raw = (await this.state.storage.get('sessions')) || {};
    this.sessions = {};
    for (const k in raw) this.sessions[k] = rec(raw[k]);
    this.t = Object.assign(fresh(), (await this.state.storage.get('totals')) || {});
    if (!Array.isArray(this.t.hours) || this.t.hours.length !== 24) this.t.hours = new Array(24).fill(0);
    if (!Array.isArray(this.t.weekdays) || this.t.weekdays.length !== 7) this.t.weekdays = new Array(7).fill(0);
    this.loaded = true;
  }

  live(now) {
    let n = 0;
    for (const k in this.sessions) if (now - this.sessions[k].l <= LIVE_MS) n++;
    return n;
  }

  /** Forgets sessions that have gone quiet and adds their length to the average. */
  sweep(now) {
    for (const k in this.sessions) {
      const s = this.sessions[k];
      if (now - s.l > LIVE_MS) {
        this.t.dur.sum += Math.min(MAX_SESSION_MS, Math.max(0, s.l - s.f) + BEAT_GUESS_MS);
        this.t.dur.n++;
        delete this.sessions[k];
      }
    }
  }

  async fetch(request) {
    await this.load();
    const url = new URL(request.url);
    const now = Date.now();
    const today = new Date(now).toISOString().slice(0, 10);

    if (url.pathname === '/blocked') {
      const o = clean(await request.text(), /^[a-z][a-z0-9+.\-]*:\/\/[A-Za-z0-9.:\-\[\]]+$/, 80);
      if (o && (o in this.t.blocked || Object.keys(this.t.blocked).length < 10)) {
        this.t.blocked[o] = (this.t.blocked[o] || 0) + 1;
        await this.state.storage.put('totals', this.t);
      }
      return Response.json({ ok: true });
    }

    if (url.pathname === '/ping') {
      const b = await request.json().catch(() => ({}));
      const sid = clean(b.sid, /^[A-Za-z0-9]{8,40}$/, 40);
      if (!sid) return Response.json({ ok: false }, { status: 400 });
      const isNew = !(sid in this.sessions) && b.first === true;
      const old = this.sessions[sid];
      this.sessions[sid] = { f: old ? old.f : now, l: now };
      this.sweep(now);
      const live = this.live(now);
      const day = this.t.days[today] || (this.t.days[today] = { sessions: 0, peak: 0 });
      if (isNew) {
        this.t.total++;
        day.sessions++;
        bump(this.t.platform, clean(b.platform, /^(web|ios|android|desktop)$/, 8));
        bump(this.t.lang, clean(b.lang, /^[a-z]{2}$/, 2));
        bump(this.t.version, clean(b.version, /^[0-9][0-9.]{0,9}$/, 10));
        const country = clean(request.headers.get('x-country'), /^[A-Z]{2}$/, 2);
        const region = clean(request.headers.get('x-region'), /^[A-Z0-9]{1,3}$/, 3);
        bump(this.t.country, country);
        if (country && region) {
          const key = country + '-' + region;
          if (key in this.t.region || Object.keys(this.t.region).length < MAX_REGIONS) {
            bump(this.t.region, key);
            const name = clean(request.headers.get('x-region-name'), /^[\p{L}\p{M} .'\-]{1,60}$/u, 60);
            if (name && !this.t.regionName[key]) this.t.regionName[key] = name;
          }
        }
        bump(this.t.device, clean(b.device, /^(phone|tablet|desktop)$/, 8));
        bump(this.t.theme, clean(b.theme, /^(light|dark)$/, 5));
        this.t.hours[new Date(now).getUTCHours()]++;
        this.t.weekdays[new Date(now).getUTCDay()]++;
        const keys = Object.keys(this.t.days).sort();
        while (keys.length > KEEP_DAYS) delete this.t.days[keys.shift()];
      }
      if (live > day.peak) day.peak = live;
      if (live > this.t.peak.live) this.t.peak = { live, at: now };
      this.t.lastPing = now;
      await this.state.storage.put('totals', this.t);
      await this.state.storage.put('sessions', this.sessions);
      return Response.json({ ok: true, live });
    }

    if (url.pathname === '/stats') {
      this.sweep(now);
      const keys = Object.keys(this.t.days).sort().slice(-30);
      const d = this.t.dur;
      return Response.json({
        live: this.live(now),
        total: this.t.total,
        today: (this.t.days[today] || { sessions: 0 }).sessions,
        peak: this.t.peak,
        platform: this.t.platform,
        lang: this.t.lang,
        version: this.t.version,
        country: this.t.country,
        region: this.t.region,
        regionName: this.t.regionName,
        device: this.t.device,
        theme: this.t.theme,
        hours: this.t.hours,
        weekdays: this.t.weekdays,
        duration: { avgSec: d.n ? Math.round(d.sum / d.n / 1000) : 0, n: d.n },
        lastPing: this.t.lastPing,
        blocked: this.t.blocked,
        days: keys.map((k) => ({ day: k, sessions: this.t.days[k].sessions, peak: this.t.days[k].peak })),
        updated: now,
      });
    }
    return new Response('Not found', { status: 404 });
  }
}
