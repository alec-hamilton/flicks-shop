# The public website runs on a Worker of its own, behind Workers Cache

The public website moves into the app (ADR-0005) as a second Worker, built from the same `app/` package and deployed by the same CI job. The admin's Worker keeps its hostname, Cloudflare Access, the `shop_staff` connection and no cache. The public Worker serves the main hostname with only the public routes and only the `catalogue_reader` connection, behind Workers Cache. Cloudflare keeps each page and public data response for 30 days and serves it without running the Worker, and any Staff change purges the whole cache. Bots make most of the website's traffic (the old site ran 250–500k Netlify functions a month), so a page should be built once and served from the cache until something changes. Workers Cache keys entries by path alone, ignoring the hostname, and serves a hit before any code runs. A Worker serving both sites would therefore put the public cache in front of the Staff functions, guarded only by the headers each response sets. Two Workers make the separation structural: the public Worker has no Staff function, admin page or Member data connection to leak.

## Considered Options

- **One Worker, with the admin at `/admin` on the main hostname.** The simplest option: one build, one deploy. Rejected: Workers Cache would sit in front of every Staff function, and it caches a response that sets no cache header for two hours. A hit skips `staffFn`, and Access on `/admin` doesn't cover the server functions' shared path. So one response missing its `no-store` would serve Member data to anyone.
- **One Worker with a gateway entrypoint** that passes public requests to a cached entrypoint and serves the admin itself. Rejected: every public request runs the gateway and is probably billed twice. Both database connections would also sit in one Worker, kept apart only by lint and tests.
- **Stock filled in by the browser,** as ADR-0005 first had it. Rejected: whether a Copy is Out is the same for every visitor, so it can be part of the shared page. Fetching it would cost an uncached request and a database query on every human view of a Title. Bots and visitors without JavaScript would never see it.
- **Purging only the pages a change affects,** by tags such as the Title number. Deferred, not rejected. It keeps more of the cache warm, but each Staff function then has to name what it changed. Revisit it if monitoring shows too many rebuilds or too much database load.
- **The Workers Cache API, or Cloudflare's CDN cache.** Rejected. The CDN cache sits behind a Worker, so it never sees the Worker's own pages. The Cache API keeps entries per data centre, and the Worker still runs on every request.

## Consequences

- **The admin asks the public Worker to purge,** through a service binding, because a Worker can only purge its own cache.
  - `staffFn` triggers the purge after any Staff function that changes data commits, so no Staff function can forget it.
  - Workers Cache allows 5 purges a minute on every plan. So purges are batched over a few seconds and repeated once about 30 seconds later, to catch a page rendered during the change. A refused purge is retried.
  - The 30-day lifetime is safe because any later purge also clears whatever a lost one left behind. Each deploy empties the cache too.
- **Title pages show stock as of the latest purge.** The public reaches Out-ness through one definer view. For each Release it exposes only how many Copies that aren't hidden are On the shelf, and the earliest due date among its Out Copies that aren't Overdue. It exposes no Rental, Member or Copy label.
- **Every visitor gets the same page.** The public Worker sets and reads no cookies, and nothing the server renders depends on who asks. Once Members can sign in, anything personal, such as "have I rented this?", is filled in by the browser.
- **Guards against leaks:**
  - Lint keeps the app's code in three zones: public, admin, and shared code that imports neither.
  - A test calls every public server function against a shop whose private data carries marker strings, and fails if any marker comes back. It is closed by default, so a new public function fails it until it has an entry.
- **Bots can't crawl browse combinations.** Browse keeps its state in the query string, so Back, reloading and shared links all work. But its filter, sort and page-size controls and its pagination are form controls, not links. The only crawlable browse links are the Category and Language links on Title pages. Non-canonical URLs get a cached 301. Without this, every combination of up to 5 Categories would be a page for crawlers to find, each one a cache miss.
- **The static pages are built in advance,** since their text changes only with a deploy.
- **Caching saves CPU and database load, not request fees.**
  - Every request that reaches a Worker is billed, hit or miss. With Workers Cache on, that includes the public site's JavaScript and CSS.
  - The $5 Workers plan includes 10 million requests a month, about twenty times the old site's function runs.
  - Cloudflare has no spending cap, so a daily scheduled check emails the shop when the month's requests pass 8 million, then every 10 million after that.
  - Block AI bots and `robots.txt` are on from the start. Bot Fight Mode and rate limiting are held in reserve for a flood.
- **Workers Cache doesn't run under `wrangler dev`.** The dev server and the tests never cache, and the app's tests check purges through a fake.
- See the local research note on Cloudflare edge caching for the sources.
