# Anatavio statistics

Anonymous usage numbers for Anatavio, called Vesalio until version 1.9.0 (website, Windows app, iPhone app, Android app): a Cloudflare Worker that counts live users and totals (no personal data) and a dashboard on GitHub Pages (`docs/`).

The repository keeps its old name (`osteoatlas-stats`) and the Worker keeps its old address on purpose: renaming either one would change the address that every app and the website send their numbers to.

## The name Anatavio
The name shown on the dashboard is set in `docs/config.js` (`APP_NAME`). The Worker does not store the name of the app, so the numbers of Vesalio and Anatavio are counted together (same Worker, same site origin). The release downloads on the dashboard still come from `PwndAtomic/Vesalio` (`RELEASES_REPO` in `docs/config.js`) until `PwndAtomic/anatavio` has its first release; change that line then.

## The site
Anatavio lives in the public repository `PwndAtomic/anatavio`; its site is https://pwndatomic.github.io/anatavio/ (the address of the older Vesalio site is https://pwndatomic.github.io/Vesalio/). The Worker only looks at the ORIGIN of a request, which is `https://pwndatomic.github.io` for every page of that account, so both sites are allowed. The apps send the same numbers to the same Worker address. A site on its own domain must be added to `ALLOWED_ORIGINS` in `wrangler.toml`.

## What the dashboard shows
- **Live** (every 10 seconds): online now, active and idle, a world map, online in the last 24 hours, now per country, region, city, platform, device and language, and the list of open sessions.
- **Totals and charts**: sessions per day (stacked by platform), per hour, session length, busiest hour and weekday, and lists for place, language, time zone, device, browser, screen, protocol, settings and learning classes.
- **Recent connections** (`docs/recent.js`): a list of the latest sessions, open and finished, with start time, place (city, region, country), platform and kind of device, version, duration, share of the time the person was active, what was done (screens that were opened, number of errors) and a status. Click a line for the details. Filters for period, platform, only sessions with errors, a search box, sorting, times in your own time zone or UTC, a summary and a CSV download of the selection.
- **Busy times and session length** (`docs/recent.js`): a map of new sessions per weekday and hour (in your own time zone) and the average session length per platform.
- **Usage per part** (`docs/usage.js`): screens that are opened, tools and functions, the funnels of the quiz and the flashcards, which layers are switched on, the structures that are looked at most, search words that found nothing, errors per kind, platform and version, frame rate classes, loading speed per layer, sessions per version and the download counts of the releases (APK, EXE, IPA) from the GitHub API.
- **Historical analysis** ([separate aggregate-only dashboard](https://pwndatomic.github.io/osteoatlas-stats/analytics.html)): choose 7, 14, 30 or 60 calendar days, an end date, and a chart metric. Compare complete periods, inspect a day, see platform and version distribution, and export the selected daily aggregates as CSV.
- A button downloads all numbers as JSON.

The GET `/analytics` endpoint reads existing daily totals (up to 120 calendar days, event maps up to 30 days). It makes no new measurements and contains no individual sessions or search words.

## Alerts
`.github/workflows/alerts.yml` checks the Worker every 30 minutes and opens an issue (at most once per day per kind) when no message has come in for 12 hours, when 20 people are online at the same time, when 10 or more errors came in today, or when the Worker does not answer. The limits are the repository variables `ALERT_SILENCE_HOURS`, `ALERT_PEAK` and `ALERT_ERRORS`. When the secret `DISCORD_WEBHOOK_URL` exists the alert is also posted to Discord.

## What is stored and what is not
Only counters and coarse classes. A session gets a random code that exists only in memory and is forgotten 90 seconds after the last sign of life. Country, region and city come from the network (Cloudflare) and are counted in the totals. For the LIVE view only, the Worker also keeps, per open session, the place, an approximate position (see the Worker code for the current rounding), platform, version, kind of screen, language, active or idle and the start time; that is forgotten with the session and never added to the totals. No address, no device number, no names.

**Recent connections.** When a session ends, the Worker keeps ONE line of it for 14 days, at most 200 lines (older lines and lines beyond 200 are deleted): start and end time, duration, share of the time that the person was active, country, region and city, platform, kind of screen, language, version, a few coarse classes and counts of what was done. A line has NO session code, no address, no device number and no position, so it cannot be linked to a person or to another visit. If the privacy text of the app or of the site says that nothing about a finished session is kept, it should be brought in line with this. Switching the statistics off in Settings, Profile stops all of it.

Usage events (version 1.8.0 of the app and newer): the app sends event names from a fixed pattern with counts, the Latin names of structures that were looked at, and search words (letters only, at most 24) that found nothing. Notes and pins that people write stay on their own device and are never sent. Switching the statistics off in Settings, Profile stops all of this.

## Who may talk to the Worker
`https://pwndatomic.github.io` (the Anatavio and Vesalio sites and this dashboard), the phone apps (`capacitor://localhost`, `https://localhost`, `http://localhost`) and the Windows app (it presents itself with the site's address). More addresses go in `ALLOWED_ORIGINS` in `wrangler.toml`, then `npx wrangler deploy`. Refused addresses show up on the dashboard under "Geweigerde herkomst".

## Deploy
The Worker is deployed by `.github/workflows/deploy-worker.yml` after every change to `worker/` or `wrangler.toml`; the tests (`npm test`) run first. It needs two repository secrets: `CLOUDFLARE_API_TOKEN` (template "Edit Cloudflare Workers") and `CLOUDFLARE_ACCOUNT_ID`. By hand: `npm install`, then `npx wrangler deploy`. The dashboard (`docs/`) is served by GitHub Pages (Settings > Pages > branch main, folder `/docs`). Changes to `docs/` only (such as the name) need no Worker deploy.

New fields only fill up after the Worker is deployed AND the site or app that sends them is updated: old versions of the app keep sending the old, smaller message. The list of recent connections starts empty after the deployment and fills with sessions that END after it.

## Check that everything works
- Open the dashboard: the top line says "Bijgewerkt om ..." and the title says Anatavio. A red message names the problem (403 = address not allowed, time-out = the Worker does not answer).
- Open https://pwndatomic.github.io/anatavio/ with the statistics switched on: "Nu online" goes up within a minute and your place gets a dot on the map. After you close it and 90 seconds have passed, a line appears under "Recente verbindingen".
- Actions > Statistics alerts > Run workflow shows in its log whether the check works ("all quiet" or the alerts it raised).
