# Vesalio statistics

Anonymous usage numbers for Vesalio (website, Windows app, iPhone app, Android app): a Cloudflare Worker that counts live users and totals (no personal data) and a dashboard on GitHub Pages (`docs/`).

The repository keeps its old name (`osteoatlas-stats`) and the Worker keeps its old address on purpose: renaming either one would change the address that every app and the website send their numbers to.

## What is sent
Only counters and coarse classes (platform, kind of screen, theme, language, version, browser, system, screen width class, connection type, device power class, installed or in the browser, WebGL, quality, visit count class, learning progress class). A session gets a random code that exists only in memory and is forgotten 90 seconds after the last sign of life. Country and province come from the network and are only counted.

## Who may talk to the Worker
`https://pwndatomic.github.io` (website and this dashboard), the phone apps (`capacitor://localhost`, `https://localhost`, `http://localhost`) and the Windows app (it presents itself with the website's address). More addresses go in `ALLOWED_ORIGINS` in `wrangler.toml`, then `npx wrangler deploy`. Refused addresses show up on the dashboard under "Geweigerde herkomst".

## Deploy
1. `npm install`, then `npx wrangler deploy` (the Worker and its Durable Object `Stats`).
2. Put the Worker address in `docs/config.js` (`STATS_URL`).
3. GitHub Pages: Settings > Pages > deploy from the branch, folder `/docs`.

## Check that everything works
- Open the dashboard: the top line says "Bijgewerkt om ...". A red message names the problem (403 = address not allowed, time-out = the Worker does not answer).
- Open the website or an app with the statistics switched on (Settings, Profile has a test button): "Nu online" goes up within a minute and "Laatste bericht ontvangen" shows seconds.
- The dashboard keeps showing the last numbers (marked as old) when the connection drops.
