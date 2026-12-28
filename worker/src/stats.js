// One small Durable Object that keeps the numbers. It stores no names, no addresses and no device numbers:
// a session gets a random code that lives only in the memory of that open page or app, and the server forgets it 90 seconds after the last sign of life (three beats of 30 seconds).
// Counted per new session (never stored per person): platform, language, version, country, province or region, city, continent, kind of screen, theme, browser, system, screen size class,
// pixel density, connection type, device power class, installed or in the browser, WebGL, quality setting, visit count class, age class, learning classes, name display, accent colour,
// orientation, touch, colour scheme, reduced motion, browser language, load speed class, where the visitor came from (class), time zone, protocol, plus hour and weekday (UTC).
// Counted from the events the apps send with their beats (names from a fixed pattern, only counts): which screens are opened, quiz and flashcard starts and finishes, which layers are switched on,
// which structures are looked at, search words that found nothing, errors (per platform and version), frame rate and layer loading speed classes, and the use of share, notes and pins.
// While a session is open (and for 90 seconds after) the service also knows, for the LIVE view only: country, region, city, an approximate position rounded to 0.1 degree (about 11 km),
// platform, version, kind of screen, language, whether the person is active or idle and how long the session has lasted. That live information is never added to the totals and is forgotten with the session.
// RECENT CONNECTIONS (new): when a session ends, one line is kept for 14 days (at most 200 lines) for the list "Recente verbindingen": start and end time, duration, share of the time that the person was active,
// country, region and city, platform, kind of screen, language, version, a few coarse classes (browser, system, installed or not, screen width, how they came, load speed, quality), and counts of what was done
// (events, structures looked at, errors, the names of the screens that were opened). There is no session code, no address, no device number and no position in that line, so it cannot be linked to a person or to another visit.
const LIVE_MS = 90000;
const KEEP_DAYS = 120;
const KEEP_EVENT_DAYS = 30;
const KEEP_RECENT_MS = 14 * 86400000;
const MAX_RECENT = 200;
const MAX_SCREENS = 8;
const BEAT_GUESS_MS = 15000; // a session is about half a beat longer than the time between its first and last sign
const MAX_SESSION_MS = 4 * 3600 * 1000;
const MAX_REGIONS = 400;
const MAX_CITIES = 500;
const MAX_EVENTS = 160;
const MAX_DAY_EVENTS = 80;
const MAX_STRUCTS = 500;
const MAX_EMPTY = 200;
const MAX_ERRS = 120;
const SERIES_EVERY_MS = 300000; // one point of the online-now line every 5 minutes
const SERIES_KEEP = 288; // 24 hours
const MAX_LIVE_ROWS = 60;
const MAX_POINTS = 300;
// session length classes (upper limit in seconds)
const DUR = [['b0', 30], ['b1', 60], ['b2', 300], ['b3', 900], ['b4', 3600], ['b5', Infinity]];
// the coarse classes that are kept with a finished session (they are counted in the totals anyway)
const SESSION_CLASSES = ['browser', 'os', 'mode', 'viewport', 'ref', 'load', 'quality', 'visits', 'conn'];

// What each extra field may contain. Anything else is counted as "other" or ignored.
const FIELDS = {
  browser: /^(chrome|safari|firefox|edge|samsung|opera|other)$/,
  os: /^(windows|macos|ios|android|linux|other)$/,
  viewport: /^(xs|sm|md|lg|xl)$/,
  dpr: /^(d1|d15|d2|d3)$/,
  conn: /^(c2g|c3g|c4g|unknown)$/,
  cores: /^(k2|k4|k8|k12)$/,
  mem: /^(m2|m4|m8|unknown)$/,
  mode: /^(browser|installed)$/,
  webgl: /^(yes|no)$/,
  quality: /^(eco|low|medium|high)$/,
  visits: /^(v1|v2_5|v6)$/,
  age: /^(a0|a7|a30|a31)$/,
  learned: /^(l0|l1_9|l10_49|l50_199|l200)$/,
  fav: /^(yes|no)$/,
  names: /^(latin|both|english|dutch)$/,
  accent: /^(teal|blue|violet|rose|amber|green)$/,
  preload: /^(yes|no)$/,
  orient: /^(portrait|landscape)$/,
  touch: /^(yes|no)$/,
  scheme: /^(dark|light)$/,
  motion: /^(yes|no)$/,
  blang: /^[a-z]{2}$/,
  load: /^(fast|ok|slow)$/,
  ref: /^(direct|github|google|bing|duckduckgo|social|other)$/,
  tz: /^z[mp][0-9]{1,2}h?$/,
  streak: /^s(0|1_2|3_6|7_29|30)$/,
  goal: /^g(1_4|5|6_19|20)$/,
};

const clean = (value, re, max) => {
  const s = String(value == null ? '' : value).slice(0, max);
  return re.test(s) ? s : '';
};
const bump = (obj, key) => { const k = key || 'other'; obj[k] = (obj[k] || 0) + 1; };
/** Adds n to obj[key]; a new key is only accepted while the map is smaller than cap. */
const add = (obj, key, n, cap) => { if (key in obj || Object.keys(obj).length < cap) obj[key] = (obj[key] || 0) + n; };
const fresh = () => ({
  total: 0, platform: {}, lang: {}, version: {}, country: {}, region: {}, regionName: {}, city: {}, continent: {}, device: {}, theme: {},
  extra: {}, geoMissing: 0, durDist: {}, series: [], beats: 0, activeBeats: 0,
  events: {}, structs: {}, emptySearch: {}, errs: {},
  hours: new Array(24).fill(0), weekdays: new Array(7).fill(0), dur: { sum: 0, n: 0 }, blocked: {}, lastPing: 0,
  days: {}, peak: { live: 0, at: 0 },
  hw: new Array(168).fill(0), durBy: {},
});
const rec = (v) => (typeof v === 'number' ? { f: v, l: v } : v);
const round1 = (s) => { const n = Number(s); return Number.isFinite(n) ? Math.round(n * 10) / 10 : null; };
const count = (v) => Math.min(50, Math.max(0, Math.floor(Number(v) || 0)));

/** One line of the list of recent connections, made from a session (open or finished). No session code, no position. */
const line = (s, ms, open) => ({
  t: s.f, e: s.l, d: Math.round(ms / 1000), a: s.tb ? Math.round((100 * (s.ab || 0)) / s.tb) : 0,
  c: s.c || '', r: s.r || '', n: s.n || '', p: s.p || '', dv: s.d || '', g: s.g || '', v: s.v || '',
  x: s.x || {}, ne: s.ne || 0, ns: s.ns || 0, nr: s.nr || 0, sc: s.sc || [], open: !!open,
});

/** What the network says about this connection. Everything is cleaned against a pattern. */
function geoFrom(h) {
  const country = clean(h.get('x-country'), /^[A-Z]{2}$/, 2);
  const name = clean(h.get('x-region-name'), /^[\p{L}\p{M} .'\-]{1,60}$/u, 60);
  let region = clean(h.get('x-region'), /^[A-Z0-9]{1,3}$/, 3);
  if (!region && name) region = name.toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 12);
  const city = clean(h.get('x-city'), /^[\p{L}\p{M} .'\-]{1,60}$/u, 60);
  const lat = round1(h.get('x-lat')), lon = round1(h.get('x-lon'));
  const proto = h.get('x-http') || '';
  const http = /3/.test(proto) ? 'h3' : /2/.test(proto) ? 'h2' : /1/.test(proto) ? 'h1' : '';
  const tlsRaw = h.get('x-tls') || '';
  const tls = /1\.3/.test(tlsRaw) ? 't13' : /1\.2/.test(tlsRaw) ? 't12' : tlsRaw ? 'other' : '';
  return {
    country, name, city,
    key: country && region ? country + '-' + region : '',
    lat: lat !== null && lat >= -90 && lat <= 90 ? lat : null,
    lon: lon !== null && lon >= -180 && lon <= 180 ? lon : null,
    continent: clean(h.get('x-continent'), /^[A-Z]{2}$/, 2), http, tls,
  };
}

export class Stats {
  constructor(state) {
    this.state = state;
    this.loaded = false;
    this.sessions = {};
    this.recent = [];
    this.recentDirty = false;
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
    if (!Array.isArray(this.t.hw) || this.t.hw.length !== 168) this.t.hw = new Array(168).fill(0);
    if (!Array.isArray(this.t.series)) this.t.series = [];
    for (const k of ['extra', 'city', 'continent', 'durDist', 'events', 'structs', 'emptySearch', 'errs', 'durBy']) if (!this.t[k] || typeof this.t[k] !== 'object') this.t[k] = {};
    const r = await this.state.storage.get('recent');
    this.recent = Array.isArray(r) ? r : [];
    this.loaded = true;
  }

  live(now) {
    let n = 0;
    for (const k in this.sessions) if (now - this.sessions[k].l <= LIVE_MS) n++;
    return n;
  }

  /** Forgets sessions that have gone quiet, adds their length to the average and to the length classes, and keeps one line of each in the list of recent connections. */
  sweep(now) {
    for (const k in this.sessions) {
      const s = this.sessions[k];
      if (now - s.l > LIVE_MS) {
        const ms = Math.min(MAX_SESSION_MS, Math.max(0, s.l - s.f) + BEAT_GUESS_MS);
        this.t.dur.sum += ms;
        this.t.dur.n++;
        const sec = ms / 1000;
        bump(this.t.durDist, (DUR.find((d) => sec < d[1]) || DUR[DUR.length - 1])[0]);
        const by = this.t.durBy[s.p || 'other'] || (this.t.durBy[s.p || 'other'] = { sum: 0, n: 0 });
        by.sum += ms; by.n++;
        this.recent.unshift(line(s, ms, false));
        this.recentDirty = true;
        delete this.sessions[k];
      }
    }
    if (this.recentDirty) this.recent = this.recent.filter((r) => now - r.e <= KEEP_RECENT_MS).slice(0, MAX_RECENT);
  }

  /** The live view: who is there now, from where, which version, active or idle. Built from the open sessions only. */
  liveDetail(now) {
    const out = { active: 0, idle: 0, country: {}, region: {}, city: {}, platform: {}, device: {}, lang: {}, version: {}, points: [], sessions: [] };
    const pts = {};
    const rows = [];
    for (const k in this.sessions) {
      const s = this.sessions[k];
      if (now - s.l > LIVE_MS) continue;
      if (s.a) out.active++; else out.idle++;
      if (s.c) bump(out.country, s.c);
      if (s.r) bump(out.region, s.r);
      if (s.n) bump(out.city, (s.c || '') + '|' + s.n);
      bump(out.platform, s.p);
      bump(out.device, s.d);
      if (s.g) bump(out.lang, s.g);
      if (s.v) bump(out.version, s.v);
      if (s.la != null && s.lo != null) {
        const key = s.la + ',' + s.lo;
        const p = pts[key] || (pts[key] = { la: s.la, lo: s.lo, n: 0, act: 0, p: {} });
        p.n++; if (s.a) p.act++; bump(p.p, s.p);
      }
      rows.push({ c: s.c || '', r: s.r || '', n: s.n || '', p: s.p || '', d: s.d || '', g: s.g || '', v: s.v || '', a: !!s.a, age: Math.round(Math.max(0, now - s.f) / 1000) });
    }
    out.points = Object.values(pts).slice(0, MAX_POINTS);
    rows.sort((a, b) => a.age - b.age);
    out.sessions = rows.slice(0, MAX_LIVE_ROWS);
    return out;
  }

  /** Events, structures and empty searches that came with a beat. Only names from a fixed pattern are kept, and only counts. The same counts are also kept on the open session (for its line in the list of recent connections). */
  takeUsage(b, day, platform, version, sess) {
    if (b.ev && typeof b.ev === 'object') {
      for (const k of Object.keys(b.ev).slice(0, 40)) {
        const name = clean(k, /^[a-z0-9_]{2,40}$/, 40);
        const n = count(b.ev[k]);
        if (!name || !n) continue;
        add(this.t.events, name, n, MAX_EVENTS);
        add(day.ev || (day.ev = {}), name, n, MAX_DAY_EVENTS);
        if (name.startsWith('err_')) add(this.t.errs, name + '|' + (platform || '?') + '|' + (version || '?'), n, MAX_ERRS);
        if (sess) {
          sess.ne = Math.min(100000, (sess.ne || 0) + n);
          if (name.startsWith('err_')) sess.nr = Math.min(1000, (sess.nr || 0) + n);
          if (name.startsWith('scr_')) {
            const scr = name.slice(4);
            sess.sc = sess.sc || [];
            if (scr && !sess.sc.includes(scr) && sess.sc.length < MAX_SCREENS) sess.sc.push(scr);
          }
        }
      }
    }
    if (b.st && typeof b.st === 'object') {
      for (const k of Object.keys(b.st).slice(0, 30)) {
        const name = clean(k, /^[\p{L}\p{M}0-9 .'(),\-]{2,60}$/u, 60);
        const n = count(b.st[k]);
        if (name && n) { add(this.t.structs, name, n, MAX_STRUCTS); if (sess) sess.ns = Math.min(100000, (sess.ns || 0) + n); }
      }
    }
    if (b.es && typeof b.es === 'object') {
      for (const k of Object.keys(b.es).slice(0, 20)) {
        const name = clean(k, /^[a-z ]{3,24}$/, 24);
        const n = count(b.es[k]);
        if (name && n) add(this.t.emptySearch, name, n, MAX_EMPTY);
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
      const geo = geoFrom(request.headers);
      const isNew = !(sid in this.sessions) && b.first === true;
      const old = this.sessions[sid];
      const act = b.act === true;
      const platform = clean(b.platform, /^(web|ios|android|desktop)$/, 8);
      const device = clean(b.device, /^(phone|tablet|desktop)$/, 8);
      const lang = clean(b.lang, /^[a-z]{2}$/, 2);
      const version = clean(b.version, /^[0-9][0-9.]{0,9}$/, 10);
      const sess = this.sessions[sid] = {
        f: old ? old.f : now, l: now,
        c: geo.country || (old && old.c) || '', r: geo.key || (old && old.r) || '', n: geo.city || (old && old.n) || '',
        la: geo.lat != null ? geo.lat : old ? old.la : null, lo: geo.lon != null ? geo.lon : old ? old.lo : null,
        p: platform || (old && old.p) || '', d: device || (old && old.d) || '', g: lang || (old && old.g) || '', v: version || (old && old.v) || '',
        a: act, ab: ((old && old.ab) || 0) + (act ? 1 : 0), tb: ((old && old.tb) || 0) + 1,
        x: (old && old.x) || {}, ne: (old && old.ne) || 0, ns: (old && old.ns) || 0, nr: (old && old.nr) || 0, sc: (old && old.sc) || [],
      };
      this.sweep(now);
      const live = this.live(now);
      const day = this.t.days[today] || (this.t.days[today] = { sessions: 0, peak: 0 });
      day.beats = (day.beats || 0) + 1;
      this.t.beats = (this.t.beats || 0) + 1;
      if (act) { day.act = (day.act || 0) + 1; this.t.activeBeats = (this.t.activeBeats || 0) + 1; }
      this.takeUsage(b, day, platform, version, sess);
      if (isNew) {
        this.t.total++;
        day.sessions++;
        bump(this.t.platform, platform);
        if (!day.pf) day.pf = {};
        bump(day.pf, platform);
        if (version) bump(day.ver || (day.ver = {}), version);
        bump(this.t.lang, lang);
        bump(this.t.version, version);
        bump(this.t.country, geo.country);
        if (geo.continent) bump(this.t.continent, geo.continent);
        if (geo.country && geo.key) {
          if (geo.key in this.t.region || Object.keys(this.t.region).length < MAX_REGIONS) {
            bump(this.t.region, geo.key);
            if (geo.name && !this.t.regionName[geo.key]) this.t.regionName[geo.key] = geo.name;
          }
        } else {
          this.t.geoMissing = (this.t.geoMissing || 0) + 1;
        }
        if (geo.country && geo.city) {
          const ck = geo.country + '|' + geo.city;
          if (ck in this.t.city || Object.keys(this.t.city).length < MAX_CITIES) bump(this.t.city, ck);
        }
        bump(this.t.device, device);
        bump(this.t.theme, clean(b.theme, /^(light|dark)$/, 5));
        for (const f in FIELDS) {
          const v = clean(b[f], FIELDS[f], 12);
          if (v) {
            bump(this.t.extra[f] || (this.t.extra[f] = {}), v);
            if (SESSION_CLASSES.includes(f)) sess.x[f] = v;
          }
        }
        if (geo.http) bump(this.t.extra.http || (this.t.extra.http = {}), geo.http);
        if (geo.tls) bump(this.t.extra.tls || (this.t.extra.tls = {}), geo.tls);
        this.t.hours[new Date(now).getUTCHours()]++;
        this.t.weekdays[new Date(now).getUTCDay()]++;
        this.t.hw[new Date(now).getUTCDay() * 24 + new Date(now).getUTCHours()]++;
        const keys = Object.keys(this.t.days).sort();
        while (keys.length > KEEP_DAYS) delete this.t.days[keys.shift()];
        // the per-day event lists are only kept for the last 30 days
        const old30 = Object.keys(this.t.days).sort().slice(0, -KEEP_EVENT_DAYS);
        for (const k of old30) delete this.t.days[k].ev;
      }
      if (live > day.peak) day.peak = live;
      if (live > this.t.peak.live) this.t.peak = { live, at: now };
      const last = this.t.series[this.t.series.length - 1];
      if (!last || now - last[0] >= SERIES_EVERY_MS) {
        this.t.series.push([now, live]);
        while (this.t.series.length > SERIES_KEEP) this.t.series.shift();
      } else if (live > last[1]) {
        last[1] = live; // the highest of that 5 minutes
      }
      this.t.lastPing = now;
      await this.state.storage.put('totals', this.t);
      await this.state.storage.put('sessions', this.sessions);
      if (this.recentDirty) { await this.state.storage.put('recent', this.recent); this.recentDirty = false; }
      return Response.json({ ok: true, live });
    }

    if (url.pathname === '/recent') {
      this.sweep(now);
      const open = [];
      for (const k in this.sessions) { const s = this.sessions[k]; if (now - s.l <= LIVE_MS) open.push(line(s, Math.min(MAX_SESSION_MS, Math.max(0, now - s.f)), true)); }
      const rows = open.concat(this.recent.filter((r) => now - r.e <= KEEP_RECENT_MS)).sort((a, b) => b.t - a.t).slice(0, MAX_RECENT);
      return Response.json({ now, keepDays: KEEP_RECENT_MS / 86400000, max: MAX_RECENT, rows, updated: now });
    }

    // Historical analysis uses existing anonymous aggregates only. Do not expose
    // individual sessions, search terms or the live map through this endpoint.
    if (url.pathname === '/analytics') {
      const oldest = new Date(now - (KEEP_DAYS - 1) * 86400000).toISOString().slice(0, 10);
      const eventOldest = new Date(now - (KEEP_EVENT_DAYS - 1) * 86400000).toISOString().slice(0, 10);
      const keys = Object.keys(this.t.days).filter((k) => k >= oldest && k <= today).sort();
      return Response.json({
        updated: now, today, keepDays: KEEP_DAYS, eventDays: KEEP_EVENT_DAYS,
        days: keys.map((k) => {
          const day = this.t.days[k];
          // An absent event map is unknown, not proof that no errors occurred.
          const ev = k >= eventOldest && day.ev && typeof day.ev === 'object' ? day.ev : null;
          return { day: k, sessions: day.sessions || 0, peak: day.peak || 0,
            beats: day.beats || 0, act: day.act || 0, pf: day.pf || {}, ver: day.ver || {}, ev };
        }),
      });
    }

    if (url.pathname === '/stats') {
      this.sweep(now);
      const keys = Object.keys(this.t.days).sort().slice(-30);
      const d = this.t.dur;
      const errSum = (ev) => { let n = 0; for (const k in ev || {}) if (k.startsWith('err_')) n += ev[k]; return n; };
      return Response.json({
        live: this.live(now),
        liveDetail: this.liveDetail(now),
        total: this.t.total,
        today: (this.t.days[today] || { sessions: 0 }).sessions,
        peak: this.t.peak,
        platform: this.t.platform,
        lang: this.t.lang,
        version: this.t.version,
        country: this.t.country,
        continent: this.t.continent,
        region: this.t.region,
        regionName: this.t.regionName,
        city: this.t.city,
        geoMissing: this.t.geoMissing || 0,
        device: this.t.device,
        theme: this.t.theme,
        extra: this.t.extra,
        hours: this.t.hours,
        weekdays: this.t.weekdays,
        hw: this.t.hw,
        durDist: this.t.durDist,
        durBy: this.t.durBy,
        series: this.t.series,
        beats: this.t.beats || 0,
        activeBeats: this.t.activeBeats || 0,
        events: this.t.events,
        eventsToday: (this.t.days[today] || {}).ev || {},
        errorsToday: errSum((this.t.days[today] || {}).ev),
        structs: this.t.structs,
        emptySearch: this.t.emptySearch,
        errs: this.t.errs,
        duration: { avgSec: d.n ? Math.round(d.sum / d.n / 1000) : 0, n: d.n },
        lastPing: this.t.lastPing,
        blocked: this.t.blocked,
        days: keys.map((k) => ({ day: k, sessions: this.t.days[k].sessions, peak: this.t.days[k].peak, beats: this.t.days[k].beats || 0, act: this.t.days[k].act || 0, pf: this.t.days[k].pf || {}, ver: this.t.days[k].ver || {}, err: errSum(this.t.days[k].ev) })),
        updated: now,
      });
    }
    return new Response('Not found', { status: 404 });
  }
}
