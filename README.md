# Vesalio statistics

Anonymous usage numbers for Vesalio (website, Windows app, iPhone app, Android app): a Cloudflare Worker that counts live users and totals (no personal data) and a dashboard on GitHub Pages (`docs/`).

The repository keeps its old name (`osteoatlas-stats`) and the Worker keeps its old address on purpose: renaming either one would change the address that every app and the website send their numbers to.

## The new site
Vesalio lives in the public repository `PwndAtomic/Vesalio`; the site is https://pwndatomic.github.io/Vesalio/. The Worker only looks at the ORIGIN of a request, which is `https://pwndatomic.github.io` for every page of that account. The apps send the same numbers to the same Worker address.

## What the dashboard shows
- **Live** (refreshes every 10 seconds): online now, ACTIVE now (clicked, tapped, scrolled or typed in the last minute) and idle, countries and cities now, a world map with a dot per place (pulsing = active, platform colour), online in the last 24 hours (a point every 5 minutes), now per country, region, city, platform, device and language, and a list of the open sessions (place, platform, device, language, active or idle, how long).
- **Totals**: sessions today, yesterday, last 7 days (with the change against the week before), per day average, total, highest at the same time, average session length, share of the time that people were active, short visits (under 30 s), countries and cities ever, busiest hour and weekday.
- **Charts**: 30 days stacked by platform, new sessions per hour (your time zone), how long sessions last.
- **Where**: regions, cities, countries, continents, time zones, app language and browser language.
- **When and how**: weekday, new or returning, age of the first visit, where visitors came from (direct, GitHub, Google ...), load speed.
- **With what**: platform, device, system, browser, screen width, sharpness, orientation, touch, connection, protocol (HTTP/2, HTTP/3), TLS, cores, memory, installed or in the browser, WebGL, system colour scheme, reduced motion, version.
- **Use**: theme, quality, names shown (Latin only ...), accent colour, preload everything, learned, days in a row, daily goal, favourites.
- A button downloads all numbers as JSON.

## What is stored and what is not
Only counters and coarse classes. A session gets a random code that exists only in memory and is forgotten 90 seconds after the last sign of life. Country, region and city come from the network (Cloudflare) and are counted in the totals. For the LIVE view only, the Worker also keeps, per open session, the place, an approximate position rounded to 0.1 degree (about 11 km), platform, kind of screen, language, active or idle and the start time; that is forgotten with the session and never added to the totals. No address, no device number, no names. The in-app notice and `src/renderer/profile.ts` of the app say the same.

## Who may talk to the Worker
`https://pwndatomic.github.io` (the Vesalio site and this dashboard), the phone apps (`capacitor://localhost`, `https://localhost`, `http://localhost`) and the Windows app (it presents itself with the site's address). More addresses go in `ALLOWED_ORIGINS` in `wrangler.toml`, then `npx wrangler deploy`. Refused addresses show up on the dashboard under "Geweigerde herkomst".

## Deploy
The Worker is deployed by `.github/workflows/deploy-worker.yml` after every change to `worker/` or `wrangler.toml`. It needs two repository secrets: `CLOUDFLARE_API_TOKEN` (template "Edit Cloudflare Workers") and `CLOUDFLARE_ACCOUNT_ID`. By hand: `npm install`, then `npx wrangler deploy`. The dashboard (`docs/`) is served by GitHub Pages (Settings > Pages > branch main, folder `/docs`).

New fields only fill up after the Worker is deployed AND the site or app that sends them is updated: old versions of the app keep sending the old, smaller message (they show up in the totals, but not as active or idle and without the new classes).

## Check that everything works
- Open the dashboard: the top line says "Bijgewerkt om ...". A red message names the problem (403 = address not allowed, time-out = the Worker does not answer).
- Open https://pwndatomic.github.io/Vesalio/ with the statistics switched on (Settings, Profile has a test button): "Nu online" goes up within a minute, your place gets a dot on the map and "Laatste bericht ontvangen" shows seconds.
- The dashboard keeps showing the last numbers (marked as old) when the connection drops.
