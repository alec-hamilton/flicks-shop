# The app is its own package, apart from the pipeline it outlives

The migration pipeline's work ends at cutover, and the app (ADR-0005) runs the shop from then on. So the app lives in `app/` as its own npm package, with its own `package.json`, lockfile, TypeScript config and tests, and installs nothing the pipeline installs. They share only the schema in `supabase/migrations/`, which the app owns after cutover. Retiring the pipeline is then deleting `pipeline/`, `overrides/` and the root package files, after moving across the few things the app still needs.

## Considered Options

- **npm workspaces over `pipeline/` and `app/`.** Rejected: one lockfile and one install, so the app would install `mssql` and the pipeline's tooling, and retiring the pipeline would mean editing a lockfile both share.
- **The app at the repo root, with the pipeline moved into a package of its own.** The cleanest end state. Rejected: it changes every command and doc of a working pipeline months before cutover.
- **One test run for both,** the admin's tests on the pipeline's throwaway Postgres in the root `npm test`, as the admin spec (#29) first planned. Rejected: the pipeline's tests take about 12 minutes, nearly all of it running `transform`, which admin work rarely changes.
- **Admin tests without a real Postgres,** mocking Kysely or using PGlite. Rejected: the admin's rules rely on the schema's constraints, the `shop_staff` role and row level security, and PGlite has none of Supabase's roles. A throwaway Supabase Postgres built from the migrations costs about 5 seconds a run.

## Consequences

- **The app's tests run from its own `npm test`,** with Vitest rather than Jest, since TanStack Start is a Vite app. They use their own throwaway Supabase Postgres, built from the real migrations with the app's own copy of the Supabase CLI, pinned to the pipeline's version.
- **The root `npm test` stays the pipeline's, and admin work runs it only for a change to `supabase/migrations/` or `pipeline/`.** A migration still keeps `transform` and the pipeline's tests passing in the same change (ADR-0006).
- **The pipeline's tests stay as they are until cutover, and aren't made faster.** They check the rules behind the review decisions, which the hard checks can't, and cutover isn't rehearsed (ADR-0006). They are deleted with the pipeline.
- **The schema's access and constraint tests stay with the pipeline's until it retires,** so a new table's access entry goes in `pipeline/schema-access.test.ts`. Admin work runs them anyway, since a new table comes with a migration.
- **When the pipeline retires, the app takes over** the access and constraint tests and the dev target's scripts (`target:start`, `target:stop` and setting the role passwords). Where the dev target's data comes from after that is decided then.
