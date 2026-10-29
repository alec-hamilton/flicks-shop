# One TanStack Start app on Cloudflare Workers, with Staff behind Cloudflare Access

After the migration, the shop needs an admin to replace the ColdFusion system: Staff mark Rentals out and returned, and add and edit Titles. The public website (`flicks-fe`, Next.js on Netlify) also moves into this repo. One TanStack Start app serves both. It runs on Cloudflare Workers and reaches the Supabase Postgres through Hyperdrive, querying it with Kysely. Staff sign in through Cloudflare Access, not Supabase Auth. Hosting costs the Workers paid plan ($5 a month), not Vercel. One CI job deploys both sites, as two Workers (ADR-0011). TanStack Start is plain React that renders on the server first, and it deploys to any host without an adapter.

## Considered Options

- **Next.js, the website's current framework.** Rejected. Its split between server and client components, and its caching, add complexity an admin doesn't need. Off Vercel, it runs through adapters that lag behind it.
- **Two apps, the public site and the admin.** This would keep the staff database password out of the public site's code. Rejected for the cost of two deploys and the code they would share. Database roles give the same protection inside one app (see Consequences). The trade-off accepted: a broken website build also stops the admin's deploy. ADR-0011 later deployed the one app as two Workers, so a traffic spike on the website no longer reaches the counter's Worker, though both still share the database.
- **An admin that runs entirely in the browser, talking to Supabase directly behind row level security.** Rejected. The TMDB token, and later email, need server code anyway. Row level security would then have to tell Staff from Members, which ADR-0004 rejected. The logic would be split across SQL, Edge Functions and React.
- **Netlify,** which has hosted the website reliably. Rejected for Cloudflare, which is cheaper and gives free staff sign-in through Access. Netlify runs server functions in US East by default.
- **Drizzle or Prisma instead of Kysely.** Rejected. Both want to own the schema, while `supabase/migrations/` is its only definition. Kysely just generates types from the migrated database.
- **supabase-js for public reads.** Rejected. It would mean two query styles. Ranked search would also need views or SQL functions.

## Consequences

- **Two database roles, and the app never connects as `postgres` or the service role.**
  - `catalogue_reader` is granted `anon`, so it sees exactly what the Data API shows anonymous users.
  - `shop_staff` can reach the Member schema and write to the catalogue.
  - A migration defines both roles and their passwords stay out of git. The access test covers both.
  - Each role has its own Hyperdrive config. Caching is off for `shop_staff`, so Staff never see stale Rental state. It is on for `catalogue_reader`, whose results last up to a minute (ADR-0011).
  - A third role, `backup_reader`, isn't the app's: the nightly Backup reads everything as it, and it writes nothing (ADR-0013).
- **Public pages are rendered on every request,** on a Worker of their own (ADR-0011).
  - Hyperdrive's query cache, on for `catalogue_reader` only, shields Postgres from repeated reads. A Staff change shows within a minute, with nothing to purge.
  - Every visitor gets the same page, so anything personal is filled in by the browser. Whether a Copy is Out is the same for everyone, so it is part of the page.
- **Every Staff server function is built from one `staffFn` factory.** Its middleware:
  - verifies the Cloudflare Access token's signature and audience
  - refuses the request unless the email belongs to an active Staff member.
- **Other guards around the Staff functions:**
  - Only the Staff server code may import the `shop_staff` connection, and a lint rule enforces this.
  - A test calls every Staff function without a valid token and expects a refusal.
  - The admin route's redirect to sign-in is a convenience, not security.
- **The admin has its own hostname,** and Access protects all of it. Server functions are called on a shared path outside `/admin`, so protecting only the path would leave them open. The `workers.dev` and preview addresses are turned off. The public website has a Worker of its own on the main hostname (ADR-0011).
- **Workflows are written in TypeScript as Kysely transactions:** renting, returning, Never returned, payments. SQL holds the rules that must always be true, as constraints and views, and Postgres functions are the exception. Tests run them with Vitest against the app's own throwaway Supabase Postgres, apart from the pipeline's tests (ADR-0007).
- **Supabase serves only as Postgres.** Its Auth and the Data API go unused, and sign-ups are switched off. Members' sign-in is decided when Members come to log in. Access doesn't fit Members: it is free only up to 50 users.
- **The public Title page has no Edit button for Staff.** The shop dropped it in October 2026: Staff edit in the admin, and public pages set and read no cookies.
- **Each member of Staff has a sign-in of their own, and nothing records which Staff member did what.** The shop chose this in October 2026. Staff first shared one sign-in, and each now has their own so that no one sign-in is a single point of failure. Staff may still share one, so a sign-in doesn't say who did something: Staff initial the notes they write, as they do in the ColdFusion system, which doesn't record it either. The Staff file (ADR-0006) lists each sign-in.
- **The website is rebuilt in this app and switched over by DNS** after the shop's cutover. Until then the live site keeps running (ADR-0002).
