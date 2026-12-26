// The front door of the statistics service. Only the listed sites and apps may talk to it, and only numbers go in and out.
// The sites and apps that are always allowed are listed here; ALLOWED_ORIGINS in wrangler.toml can add more.
export { Stats } from './stats.js';

const BUILT_IN = ['https://pwndatomic.github.io', 'capacitor://localhost', 'ionic://localhost', 'https://localhost', 'http://localhost'];

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const extra = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    const ok = BUILT_IN.includes(origin) || extra.includes(origin);
    const stub = env.STATS.get(env.STATS.idFromName('global'));
    if (!ok) {
      // note which address was refused (only the address of the site, at most ten different ones), so a wrong setting shows up on the dashboard
      if (origin && origin.length <= 80 && /^[a-z][a-z0-9+.-]*:\/\/[A-Za-z0-9.:\-\[\]]+$/.test(origin)) {
        ctx.waitUntil(stub.fetch(new Request('https://stats.internal/blocked', { method: 'POST', body: origin })).catch(() => {}));
      }
      return new Response('Not allowed', { status: 403 });
    }
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const path = new URL(request.url).pathname;
    const post = request.method === 'POST' && path === '/ping';
    const get = request.method === 'GET' && path === '/stats';
    if (!post && !get) return new Response('Not found', { status: 404, headers: cors });

    let body;
    if (post) {
      body = await request.text();
      if (body.length > 2000) return new Response('Too large', { status: 413, headers: cors });
    }
    const cf = request.cf || {};
    // what the network knows about the connection: country, region, city, an approximate position (rounded again in the service), continent and protocol. Nothing about the person.
    const res = await stub.fetch(new Request('https://stats.internal' + path, {
      method: request.method,
      headers: {
        'content-type': 'application/json',
        'x-country': cf.country || '',
        'x-region': cf.regionCode || '',
        'x-region-name': String(cf.region || '').slice(0, 60),
        'x-city': String(cf.city || '').slice(0, 60),
        'x-lat': String(cf.latitude || ''),
        'x-lon': String(cf.longitude || ''),
        'x-continent': cf.continent || '',
        'x-http': String(cf.httpProtocol || '').slice(0, 12),
        'x-tls': String(cf.tlsVersion || '').slice(0, 12),
      },
      body,
    }));
    return new Response(res.body, { status: res.status, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' } });
  },
};
