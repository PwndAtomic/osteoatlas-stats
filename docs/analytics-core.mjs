// Pure analytics over the existing UTC daily aggregate counters.
const DAY = 86400000;
export const number = (v) => Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : 0;
export const dateKey = (ms) => new Date(ms).toISOString().slice(0, 10);
export const shiftDay = (day, offset) => dateKey(Date.parse(day + 'T00:00:00Z') + offset * DAY);
export const ratio = (a, b) => b > 0 ? a / b : null;
export const change = (a, b) => b > 0 ? (a - b) / b : null;
export function period(data, end, size) {
  const by = new Map((data.days || []).map((d) => [d.day, d]));
  const first = [...by.keys()].sort()[0];
  return Array.from({ length: size }, (_, i) => {
    const day = shiftDay(end, i - size + 1);
    const raw = by.get(day);
    return { day, known: !!first && day >= first && day <= data.today, recorded: !!raw,
      sessions: number(raw?.sessions), peak: number(raw?.peak), beats: number(raw?.beats),
      act: number(raw?.act), pf: raw?.pf || {}, ver: raw?.ver || {}, ev: raw?.ev ?? null };
  });
}
export function eventCount(ev, prefix) {
  return Object.entries(ev || {}).reduce((sum, [k, v]) => sum + (k.startsWith(prefix) ? number(v) : 0), 0);
}
export function summarize(rows) {
  const out = { sessions: 0, peak: 0, beats: 0, act: 0, pf: Object.create(null),
    ver: Object.create(null), ev: Object.create(null), reportedDays: 0, knownDays: 0,
    eventDays: 0, eventBeats: 0, errors: 0 };
  for (const r of rows) {
    if (!r.known) continue;
    out.knownDays++;
    if (r.recorded) out.reportedDays++;
    out.sessions += r.sessions; out.beats += r.beats; out.act += r.act;
    out.peak = Math.max(out.peak, r.peak);
    for (const type of ['pf', 'ver', 'ev']) for (const [k,v] of Object.entries(r[type] || {})) {
      out[type][k] = (out[type][k] || 0) + number(v);
    }
    if (r.ev !== null) { out.eventDays++; out.eventBeats += r.beats; out.errors += eventCount(r.ev, 'err_'); }
  }
  out.active = ratio(out.act, out.beats);
  out.average = ratio(out.sessions, out.knownDays);
  out.errorRate = out.eventDays ? ratio(out.errors * 1000, out.eventBeats) : null;
  return out;
}
export function metric(row, field) {
  if (!row.known) return null;
  if (field === 'active') return ratio(row.act * 100, row.beats);
  if (field === 'errors') return row.ev === null ? null : eventCount(row.ev, 'err_');
  return number(row[field]);
}
export function ranks(obj) {
  return Object.entries(obj || {}).filter(([,v]) => number(v) > 0).sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
export function csv(rows) {
  const pfs = ['web', 'ios', 'android', 'desktop', 'other'];
  return ['datum_utc,binnen_historie,registratie,sessies,piek,heartbeats,actieve_heartbeats,fouten,' + pfs.join(','),
    ...rows.map(r => [r.day, +r.known, +r.recorded, r.known ? r.sessions : '', r.known ? r.peak : '',
      r.known ? r.beats : '', r.known ? r.act : '', r.ev === null ? '' : eventCount(r.ev, 'err_'),
      ...pfs.map(p => r.known ? number(r.pf[p]) : '')].join(','))].join('\r\n');
}
