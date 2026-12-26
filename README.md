# Vesalio statistics

Anonymous usage numbers for Vesalio (website, Windows app, iPhone app, Android app): a Cloudflare Worker that counts live users and totals (no personal data) and a dashboard on GitHub Pages (`docs/`).

The repository keeps its old name (`osteoatlas-stats`) and the Worker keeps its old address on purpose: renaming either one would change the address that every app and the website send their numbers to.

## The site
Vesalio lives in the public repository `PwndAtomic/Vesalio`; the site is https://pwndatomic.github.io/Vesalio/. The Worker only looks at the ORIGIN of a request, which is `https://pwndatomic.github.io` for every page of that account. The apps send the same numbers to the same Worker address.

## What the dashboard shows
- **Live** (every 10 seconds): online now, active and idle, a world map, online in the last 24 hours, now per country, region, city, platform, device and language, and the list of open sessions.
- **Totals and charts**: sessions per day (stacked by platform), per hour, session length, busiest hour and weekday, and lists for place, language, time zone, device, browser, screen, protocol, settings and learning classes.
- **Usage per part** (`docs/usage.js`): screens that are opened (all time and today), tools and functions (share a view, notes, pins, what's new, keyboard overview), the funnels of the quiz and the flashcards (started, finished, stopped early), which layers are switched on, the structures that are looked at most, search words that found nothing, errors per kind, platform and version, frame rate classes, loading speed per layer, live and all-time sessions per version (and the share on the newest one), and the download counts of the releases (APK, EXE, IPA) from the GitHub API.
- A button downloads all numbers as JSON.

## Alerts
`.github/workflows/alerts.yml` checks the Worker every 30 minutes and opens an issue (at most once per day per kind) when no message has come in for 12 hours, when 20 people are online at the same time, when 10 or more errors came in today, or when the Worker does not answer. The limits are the repository variables `ALERT_SILENCE_HOURS`, `ALERT_PEAK` and `ALERT_ERRORS`. When the secret `DISCORD_WEBHOOK_URL` exists the alert is also posted to Discord. E-mail: GitHub e-mails you about new issues in a repository you watch.

## What is stored and what is not
Only counters and coarse classes. A session gets a random code that exists only in memory and is forgotten 90 seconds after the last sign of life. Country, region and city come from the network (Cloudflare) and are counted in the totals. For the LIVE view only, the Worker also keeps, per open session, the place, an approximate position rounded to 0.1 degree (about 11 km), platform, version, kind of screen, language, active or idle and the start time; that is forgotten with the session and never added to the totals. No address, no device number, no names.

Usage events (version 1.8.0 of the app): the app sends event names from a fixed pattern with counts (a screen was opened, a quiz started or finished, a layer was switched on, an error happened, a frame rate or loading speed class), the Latin names of structures that were looked at, and search words (letters only, at most 24) that found nothing. Notes and pins that people write stay on their own device and are never sent. Switching the statistics off in Settings, Profile stops all of this.

## Who may talk to the Worker
`https://pwndatomic.github.io` (the Vesalio site and this dashboard), the phone apps (`capacitor://localhost`, `https://localhost`, `http://localhost`) and the Windows app (it presents itself with the site's address). More addresses go in `ALLOWED_ORIGINS` in `wrangler.toml`, then `npx wrangler deploy`. Refused addresses show up on the dashboard under "Geweigerde herkomst".

## Deploy
The Worker is deployed by `.github/workflows/deploy-worker.yml` after every change to `worker/` or `wrangler.toml`. It needs two repository secrets: `CLOUDFLARE_API_TOKEN` (template "Edit Cloudflare Workers") and `CLOUDFLARE_ACCOUNT_ID`. By hand: `npm install`, then `npx wrangler deploy`. The dashboard (`docs/`) is served by GitHub Pages (Settings > Pages > branch main, folder `/docs`).

New fields only fill up after the Worker is deployed AND the site or app that sends them is updated: old versions of the app keep sending the old, smaller message.

## Check that everything works
- Open the dashboard: the top line says "Bijgewerkt om ...". A red message names the problem (403 = address not allowed, time-out = the Worker does not answer).
- Open https://pwndatomic.github.io/Vesalio/ with the statistics switched on: "Nu online" goes up within a minute and your place gets a dot on the map.
- Actions > Statistics alerts > Run workflow shows in its log whether the check works ("all quiet" or the alerts it raised).
