# The public website runs on a Worker of its own, cached only by Hyperdrive to start

The public website moves into the app (ADR-0005) as a second Worker, built from the same `app/` package and deployed by the same CI job. The admin's Worker keeps its hostname, Cloudflare Access and the `shop_staff` connection. The public Worker serves the main hostname with only the public routes and only the `catalogue_reader` connection, so it has no Staff function, admin page or Member data connection to leak.

It renders every page on request. Hyperdrive caches the catalogue's read queries for up to a minute, so bots crawling the same pages are answered without reaching Postgres, which the shop counter shares. Nothing needs purging: a Staff change shows once the cached results expire.

## Considered Options

- **One Worker serving both sites, told apart by hostname,** as ADR-0005 first planned. Rejected: the public site would run beside the `shop_staff` connection and ship the admin's code, kept apart only by a hostname check, lint and tests. Two Workers make the separation structural.
- **Caching whole pages at the edge with Workers Cache, purged by every Staff change.** Deferred. It saves less than it seems:
  - **Requests are billed either way.** Every request that reaches a Worker is billed, cached or not, so the cache would save only CPU time. The $5 plan's allowance already covers that at the old site's traffic.
  - **It adds charges.** It would bill the site's JavaScript and CSS downloads, which are otherwise free.
  - **Purging is hard.** It needs a purge on every Staff change, across Workers, within Workers Cache's limit of 5 purges a minute.
  - **It's young.** Workers Cache launched in 2026 and has no TanStack Start support.

  It stays the upgrade if monitoring shows the database or CPU struggling. The public Worker being apart from the admin matters for that, because Workers Cache keys entries by path and ignores the hostname. The local research note on Cloudflare edge caching has the details.
- **No cache at all.** Rejected: every bot request would run its queries against the Postgres the counter uses.
- **Stock fetched by the browser,** as ADR-0005 first had it. Rejected: whether a Copy is Out is the same for every visitor, so it belongs in the page. Bots and visitors without JavaScript then see it too, at no extra request.

## Consequences

- **Hyperdrive caching is on for `catalogue_reader`'s config and stays off for `shop_staff`'s,** so Staff always see live Rentals. Cached results expire after Hyperdrive's default 60 seconds. Nothing purges them, since Hyperdrive offers no purge.
- **Public queries avoid functions whose result changes,** since Hyperdrive won't cache a query that calls `now()` or one like it. Anything that depends on the time is worked out in the app from the request's time.
- **Title pages show stock up to about a minute old.** The public reaches Out-ness through one definer view. For each Release it exposes how many of its Copies that aren't hidden are in stock, how many of those are On the shelf, and the Due dates of the Out ones. It exposes no Rental, Member or Copy label. The page shows the earliest Due date that hasn't passed.
- **Every visitor gets the same page.** The public Worker sets and reads no cookies, and nothing it renders depends on who asks. That keeps an edge cache a switch to turn on later, not a rewrite. Once Members can sign in, anything personal, such as "have I rented this?", is filled in by the browser.
- **Guards against leaks:**
  - Lint keeps the app's code in three zones: public, admin, and shared code that imports neither.
  - A test calls every public server function against a shop whose private data carries marker strings, and fails if any marker comes back. It is closed by default, so a new public function fails it until it has an entry.
- **Bots can't crawl browse combinations.** Browse keeps its state in the query string, so Back, reloading and shared links all work. But its filter, sort and page-size controls and its pagination are form controls, not links. The only crawlable browse links are the Category and Language links on Title pages. Non-canonical URLs get a 301. Without this, every combination of up to 5 Categories would be a page for crawlers to find, each one a page build with queries Hyperdrive hasn't seen.
- **The static pages are built in advance** and served as files, which cost nothing.
- **Every request that reaches the public Worker is billed and builds its page.**
  - The $5 Workers plan includes 10 million requests and 30 million CPU milliseconds a month, about twenty times the old site's function runs.
  - Cloudflare has no spending cap, so its budget alerts, set by hand in the dashboard, email the shop when the billing period's usage-based spend passes $1, then $5 and $20.
  - They come the day after, and only once the plan's allowance is used up. That is soon enough: 10 million more requests cost about $3.
  - Being Cloudflare's own, they need no code, API token or email setup, unlike the daily check of the month's requests first planned.
  - Block AI bots and `robots.txt` are on from the start. Bot Fight Mode and rate limiting are held in reserve for a flood.
