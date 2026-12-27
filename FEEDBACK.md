# Feedback box

People can send a complaint, a problem, an idea or a compliment from Vesalio (website and apps: Extra menu, Help, "Send feedback or a complaint"). It goes to this Worker, route `POST /feedback`.

## What is stored
Per message: the kind, the text (at most 1500 characters), an optional contact that the person typed on purpose, optional technical details that the person saw in the form before sending (version, kind of device, screen size, language, theme and the last error messages, links cut out), platform, version, language, country (from the network) and the time. No address, no device number, no name unless the person types one.

Messages are deleted after 180 days; at most 300 are kept. A message is only sent when the person presses Send, also when the anonymous statistics are switched off. Messages are not part of the usage numbers.

## Protection
- Only the listed sites and apps may talk to the Worker (same list as for the statistics).
- At most 5 messages per hour per connection (a short hash of the address is kept in memory only) and 150 per day in total; a hidden form field catches simple bots.
- Reading and deleting is only possible with the secret `FEEDBACK_TOKEN`. Without it nobody can read the messages.

## Set it up
1. Choose a long password (at least 16 characters).
2. Repository Settings > Secrets and variables > Actions > New repository secret: name `FEEDBACK_TOKEN`, value the password.
3. Run Actions > "Deploy the statistics Worker". It puts the password on the Worker (`wrangler secret put FEEDBACK_TOKEN`). By hand: `npx wrangler secret put FEEDBACK_TOKEN`.
4. Open `docs/feedback.html` on the dashboard site (https://pwndatomic.github.io/osteoatlas-stats/feedback.html), type the password and press Load. You can filter by kind and delete messages.

The Worker needs the `v2` migration (class `Feedback`) from `wrangler.toml`; the deploy workflow does that.
