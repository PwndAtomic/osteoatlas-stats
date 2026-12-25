// The front door of the statistics service. Only the listed sites and apps may talk to it, and only numbers go in and out.
export { Stats } from './stats.js';

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    const ok = allowed.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    if (!ok) return new Response('Not allowed', { status: 403 });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const path = new URL(request.url).pathname;
    const post = request.method === 'POST' && path === '/ping';
    const get = request.method === 'GET' && path === '/stats';
    if (!post && !get) return new Response('Not found', { status: 404, headers: cors });

    let body;
    if (post) {
      body = await request.text();
      if (body.length > 1000) return new Response('Too large', { status: 413, headers: cors });
    }
    const stub = env.STATS.get(env.STATS.idFromName('global'));
    const res = await stub.fetch(new Request('https://stats.internal' + path, {
      method: request.method,
      headers: { 'content-type': 'application/json', 'x-country': (request.cf && request.cf.country) || '' },
      body,
    }));
    return new Response(res.body, { status: res.status, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' } });
  },
};
