// The feedback box of the statistics service: complaints, problems, ideas and compliments that people type in the app on purpose (extras/feedback.tsx of Vesalio).
// What is kept per message: the kind, the text (at most 1500 characters), an optional contact that the person typed, optional technical details that the person saw before sending
// (at most 1200 characters), platform, version, language, country (from the network) and the time. No address and no device number. Messages are deleted after 180 days; at most 300 are kept.
// Protection against floods: at most 5 messages per hour per connection (only a short hash of the address is kept, in memory) and at most 150 per day in total. A hidden field catches simple bots.
// Only the owner can read or delete messages: it needs the secret FEEDBACK_TOKEN (see the README).
const KINDS = ['complaint', 'problem', 'idea', 'praise', 'other'];
const KEEP_MS = 180 * 86400000;
const MAX_KEEP = 300;
const PER_HOUR = 5;
const PER_DAY = 150;

const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);

export class Feedback {
  constructor(state) {
    this.state = state;
    this.hits = new Map();
    this.day = { d: '', n: 0 };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const now = Date.now();
    let list = (await this.state.storage.get('list')) || [];
    list = list.filter((x) => now - x.at < KEEP_MS);

    if (url.pathname === '/add' && request.method === 'POST') {
      const b = await request.json().catch(() => null);
      if (!b || typeof b !== 'object') return Response.json({ ok: false, error: 'bad' }, { status: 400 });
      if (clean(b.hp, 20)) return Response.json({ ok: true }); // a bot filled the hidden field: pretend it worked
      const kind = KINDS.includes(b.kind) ? b.kind : '';
      const msg = clean(b.msg, 1500);
      if (!kind || msg.length < 10) return Response.json({ ok: false, error: 'short' }, { status: 400 });
      const key = clean(request.headers.get('x-ipkey'), 32) || 'none';
      const recent = (this.hits.get(key) || []).filter((t) => now - t < 3600000);
      const today = new Date(now).toISOString().slice(0, 10);
      if (this.day.d !== today) this.day = { d: today, n: 0 };
      if (recent.length >= PER_HOUR || this.day.n >= PER_DAY) return Response.json({ ok: false, error: 'busy' }, { status: 429 });
      recent.push(now);
      this.hits.set(key, recent);
      if (this.hits.size > 500) for (const k of this.hits.keys()) { this.hits.delete(k); if (this.hits.size <= 250) break; }
      this.day.n++;
      list.push({
        id: crypto.randomUUID().slice(0, 8), at: now, kind, msg,
        contact: clean(b.contact, 80), tech: clean(b.tech, 1200),
        platform: /^(web|ios|android|desktop)$/.test(b.platform) ? b.platform : '', version: /^[0-9][0-9.]{0,9}$/.test(String(b.version)) ? String(b.version) : '',
        lang: /^[a-z]{2}$/.test(String(b.lang)) ? String(b.lang) : '', country: /^[A-Z]{2}$/.test(request.headers.get('x-country') || '') ? request.headers.get('x-country') : '',
      });
      while (list.length > MAX_KEEP) list.shift();
      await this.state.storage.put('list', list);
      return Response.json({ ok: true });
    }

    if (url.pathname === '/list' && request.method === 'GET') {
      await this.state.storage.put('list', list);
      return Response.json({ items: list.slice().reverse(), n: list.length });
    }

    if (url.pathname === '/delete' && request.method === 'POST') {
      const b = await request.json().catch(() => ({}));
      const id = clean(b.id, 16);
      const next = list.filter((x) => x.id !== id);
      await this.state.storage.put('list', next);
      return Response.json({ ok: true, n: next.length });
    }
    return new Response('Not found', { status: 404 });
  }
}
