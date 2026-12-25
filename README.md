# OsteoAtlas statistics

Anonymous numbers about the use of OsteoAtlas (site and apps): how many people are online now, how many sessions today and in total, and a few general splits (platform, language, country, version). **No names, no addresses, no device numbers.** The name a user types in the app stays on the device.

## How it works

- `worker/`: a Cloudflare Worker with one Durable Object (free plan). It accepts `POST /ping` and answers `GET /stats`.
- `docs/`: the dashboard (GitHub Pages). It only reads `GET /stats`.
- A session code is a random string kept in the memory of the open page or app only; the server forgets it 2.5 minutes after the last ping.
- The country comes from the network (Cloudflare) per request and is only counted, never stored with anything else.

## Set up

1. Install Node.js 22 and clone this repository.
2. `npm install`
3. `npx wrangler login`
4. `npx wrangler deploy` (note the address it prints, like `https://osteoatlas-stats.<your-name>.workers.dev`).
5. Check `ALLOWED_ORIGINS` in `wrangler.toml`: the address of the site, `capacitor://localhost` (iPhone) and `https://localhost` (Android). Deploy again after a change.
6. Put the Worker address in `docs/config.js` (`STATS_URL`) and push.
7. In GitHub: Settings, Pages, Source: Deploy from a branch, Branch: `main`, folder `/docs`.

## Limits (free Cloudflare plan)

A ping is sent about every 90 seconds per open page. The free plan has 100,000 Durable Object requests per day, which is enough for roughly 70 people online all day long; the dashboard adds a request every 20 seconds while it is open.
