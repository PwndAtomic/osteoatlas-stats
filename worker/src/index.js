// The front door of the statistics service. Only the listed sites and apps may talk to it, and only numbers go in and out.
// The sites and apps that are always allowed are listed here; ALLOWED_ORIGINS in wrangler.toml can add more.
// Routes: POST /ping, GET /stats and GET /recent (the numbers and the list of recent connections), POST /feedback (a message typed on purpose by a person, see feedback.js),
// and GET /feedback and DELETE /feedback?id=... for the owner only (header "Authorization: Bearer <FEEDBACK_TOKEN>"). DELETE /recent (same header) empties the list of recent connections.
// Lumora (https://uselumora.pages.dev) is counted SEPARATELY from Anatavio/Vesalio: its pings go to their own Durable Object ('lumora'), and the dashboard reads that one with GET /stats?app=lumora (also /recent and /analytics).
// OWNER_IPS (optional secret, comma separated): pings from these addresses are thrown away, so the owner's own computer never shows up. The address is only compared, never stored.
export { Stats } from './stats2.js';
export { Feedback } from './feedback.js';

const LUMORA = 'https://uselumora.pages.dev';
const BUILT_IN = ['https://pwndatomic.github.io', 'https://vesalio.pages.dev', LUMORA, 'capacitor://localhost', 'ionic://localhost', 'https://localhost', 'http://localhost'];

/** Compares two strings in constant time. */
function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** A position rounded to a whole degree (about 111 km), so the live view never shows more than the general area. Empty when unknown. */
function coarse(v) {
  if (v === undefined || v === null || v === '') return '';
  const n = Number(v);
  return Number.isFinite(n) ? String(Math.round(n)) : '';
}

/** Is this the owner (header "Authorization: Bearer <FEEDBACK_TOKEN>")? */
function isOwner(request, env) {
  const token = String(env.FEEDBACK_TOKEN || '');
  const given = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  return token.length >= 16 && same(token, given);
}

/** A short hash of the connection, only used to limit how many messages one connection can send. The address itself is never stored. */
async function connectionKey(request) {
  const ip = request.headers.get('cf-connecting-ip') || '';
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('fb|' + ip));
  return Array.from(new Uint8Array(buf).slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function feedback(request, env, cors) {
  const stub = env.FEEDBACK.get(env.FEEDBACK.idFromName('global'));
  const json = (res) => new Response(res.body, { status: res.status, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' } });
  if (request.method === 'POST') {
    const body = await request.text();
    if (body.length > 4000) return new Response('Too large', { status: 413, headers: cors });
    const cf = request.cf || {};
    return json(await stub.fetch(new Request('https://feedback.internal/add', { method: 'POST', headers: { 'content-type': 'application/json', 'x-ipkey': await connectionKey(request), 'x-country': cf.country || '' }, body })));
  }
  // reading and deleting: the owner only
  const token = String(env.FEEDBACK_TOKEN || '');
  if (token.length < 16) return new Response('The feedback password is not set', { status: 403, headers: cors });
  if (!isOwner(request, env)) return new Response('Not allowed', { status: 403, headers: cors });
  if (request.method === 'GET') return json(await stub.fetch(new Request('https://feedback.internal/list')));
  if (request.method === 'DELETE') {
    const id = new URL(request.url).searchParams.get('id') || '';
    return json(await stub.fetch(new Request('https://feedback.internal/delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) })));
  }
  return new Response('Not found', { status: 404, headers: cors });
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const extra = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    const ok = BUILT_IN.includes(origin) || extra.includes(origin);
    // Lumora has its own counters: its own site sends to them, and the dashboard reads them with ?app=lumora
    const lumora = origin === LUMORA || (request.method === 'GET' && new URL(request.url).searchParams.get('app') === 'lumora');
    const stub = env.STATS.get(env.STATS.idFromName(lumora ? 'lumora' : 'global'));
    if (!ok) {
      // note which address was refused (only the address of the site, at most ten different ones), so a wrong setting shows up on the dashboard
      if (origin && origin.length <= 80 && /^[a-z][a-z0-9+.-]*:\/\/[A-Za-z0-9.:\-\[\]]+$/.test(origin)) {
        ctx.waitUntil(stub.fetch(new Request('https://stats.internal/blocked', { method: 'POST', body: origin })).catch(() => {}));
      }
      return new Response('Not allowed', { status: 403 });
    }
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const path = new URL(request.url).pathname;
    if (path === '/feedback' && env.FEEDBACK) return feedback(request, env, cors);

    // owner only: empty the list of recent connections
    if (request.method === 'DELETE' && path === '/recent') {
      if (!isOwner(request, env)) return new Response('Not allowed', { status: 403, headers: cors });
      const res = await stub.fetch(new Request('https://stats.internal/clear-recent', { method: 'POST' }));
      return new Response(res.body, { status: res.status, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' } });
    }

    const post = request.method === 'POST' && path === '/ping';
    const get = request.method === 'GET' && (path === '/stats' || path === '/recent' || path === '/analytics');
    if (!post && !get) return new Response('Not found', { status: 404, headers: cors });

    let body;
    if (post) {
      // the owner's own addresses are not counted
      const owners = String(env.OWNER_IPS || '').split(',').map((s) => s.trim()).filter(Boolean);
      if (owners.length && owners.includes(request.headers.get('cf-connecting-ip') || '')) {
        return new Response(JSON.stringify({ ok: true, ignored: true }), { status: 200, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' } });
      }
      body = await request.text();
      if (body.length > 4000) return new Response('Too large', { status: 413, headers: cors });
    }
    const cf = request.cf || {};
    // what the network knows about the connection: country, region, city, an approximate position (rounded to a whole degree, about 111 km, before it goes any further), continent and protocol. Nothing about the person.
    const res = await stub.fetch(new Request('https://stats.internal' + path, {
      method: request.method,
      headers: {
        'content-type': 'application/json',
        'x-country': cf.country || '',
        'x-region': cf.regionCode || '',
        'x-region-name': String(cf.region || '').slice(0, 60),
        'x-city': String(cf.city || '').slice(0, 60),
        'x-lat': coarse(cf.latitude),
        'x-lon': coarse(cf.longitude),
        'x-continent': cf.continent || '',
        'x-http': String(cf.httpProtocol || '').slice(0, 12),
        'x-tls': String(cf.tlsVersion || '').slice(0, 12),
      },
      body,
    }));
    return new Response(res.body, { status: res.status, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' } });
  },
};
