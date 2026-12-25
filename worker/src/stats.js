// One small Durable Object that keeps the numbers. It stores no names, no addresses and no device numbers:
// a session gets a random code that lives only in the memory of that open page or app, and the server forgets it 2.5 minutes after the last sign of life.
const LIVE_MS = 150000;
const KEEP_DAYS = 120;

const clean = (value, re, max) => {
  const s = String(value == null ? '' : value).slice(0, max);
  return re.test(s) ? s : '';
};
const bump = (obj, key) => { const k = key || 'other'; obj[k] = (obj[k] || 0) + 1; };

export class Stats {
  constructor(state) {
    this.state = state;
    this.loaded = false;
    this.sessions = {};
    this.t = null;
  }

  async load() {
    if (this.loaded) return;
    this.sessions = (await this.state.storage.get('sessions')) || {};
    this.t = (await this.state.storage.get('totals')) || { total: 0, platform: {}, lang: {}, version: {}, country: {}, days: {}, peak: { live: 0, at: 0 } };
    this.loaded = true;
  }

  live(now) {
    let n = 0;
    for (const k in this.sessions) if (now - this.sessions[k] <= LIVE_MS) n++;
    return n;
  }

  async fetch(request) {
    await this.load();
    const url = new URL(request.url);
    const now = Date.now();
    const today = new Date(now).toISOString().slice(0, 10);

    if (url.pathname === '/ping') {
      const b = await request.json().catch(() => ({}));
      const sid = clean(b.sid, /^[A-Za-z0-9]{8,40}$/, 40);
      if (!sid) return Response.json({ ok: false }, { status: 400 });
      const isNew = !(sid in this.sessions) && b.first === true;
      this.sessions[sid] = now;
      for (const k in this.sessions) if (now - this.sessions[k] > LIVE_MS) delete this.sessions[k];
      const live = this.live(now);
      const day = this.t.days[today] || (this.t.days[today] = { sessions: 0, peak: 0 });
      let changed = false;
      if (isNew) {
        this.t.total++;
        day.sessions++;
        bump(this.t.platform, clean(b.platform, /^(web|ios|android|desktop)$/, 8));
        bump(this.t.lang, clean(b.lang, /^[a-z]{2}$/, 2));
        bump(this.t.version, clean(b.version, /^[0-9][0-9.]{0,9}$/, 10));
        bump(this.t.country, clean(request.headers.get('x-country'), /^[A-Z]{2}$/, 2));
        const keys = Object.keys(this.t.days).sort();
        while (keys.length > KEEP_DAYS) delete this.t.days[keys.shift()];
        changed = true;
      }
      if (live > day.peak) { day.peak = live; changed = true; }
      if (live > this.t.peak.live) { this.t.peak = { live, at: now }; changed = true; }
      if (changed) await this.state.storage.put('totals', this.t);
      await this.state.storage.put('sessions', this.sessions);
      return Response.json({ ok: true, live });
    }

    if (url.pathname === '/stats') {
      const keys = Object.keys(this.t.days).sort().slice(-30);
      return Response.json({
        live: this.live(now),
        total: this.t.total,
        today: (this.t.days[today] || { sessions: 0 }).sessions,
        peak: this.t.peak,
        platform: this.t.platform,
        lang: this.t.lang,
        version: this.t.version,
        country: this.t.country,
        days: keys.map((k) => ({ day: k, sessions: this.t.days[k].sessions, peak: this.t.days[k].peak })),
        updated: now,
      });
    }
    return new Response('Not found', { status: 404 });
  }
}
