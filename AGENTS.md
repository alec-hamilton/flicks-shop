## Version control

`.gitignore` is an allowlist. Tracked:

- The agent-skills setup: `AGENTS.md`, `GLOSSARY.md`, `docs/agents/`, `docs/adr/`.
- The migration pipeline: `supabase/` (config and migrations), `pipeline/` (code and tests), `overrides/` (review decisions), and the root `package.json`, `package-lock.json`, `tsconfig.json` and `jest.config.ts`.

Untracked, always: the ColdFusion code (`20cfx/`), database backups (`*.bak`), `.env`, CSV exports, `runs/` (reconciliation reports and review-list outputs), `member-overrides/` (decisions about named Members), staging data (it lives only in the local Postgres), `docs/research/` and local tooling (`docker-compose.yml`, `restore.sh`). Never un-ignore, force-add or commit them. Override files hold catalogue data only; decisions about Members are member override files, in `member-overrides/`.

## Migration pipeline

The one-way pipeline of ADR-0001. Run order: `./restore.sh`, `npm run db:start` (the local clean Postgres), `npm run target:start` (the local dev target), `npm run extract`, `npm run extract website`, `npm run transform`, `npm run load`. `npm run run` chains the last four and stops at the first failure. `transform` and `load` each write a reconciliation report to `runs/` and exit non-zero when it fails: for `transform`, a staging row unaccounted for or a failed hard check; for `load`, a table whose row count in Supabase differs from local. `transform` applies the override files in `overrides/`, then the member override files in `member-overrides/` (`MEMBER_OVERRIDES_DIR`, refused inside `overrides/`; a missing folder decides nothing), and writes its review lists beside its report; `overrides/README.md` holds the review workflow for both.

`extract` also records the legacy data's as-of time in `legacy.as_of`: the backup's finish time from SQL Server's restore history, or failing that the latest Rental out-date. Every rule that depends on "now" uses it, through `pg_temp.as_of()` in `transform`, so rerunning the same backup gives the same result.

`extract website` copies what website salvage needs (ADR-0002) from the copy of the website database at `WEBSITE_DATABASE_URL` (in `.env`): during development the website's own local Supabase, on cutover day a fresh dump of the hosted project restored there. It only ever selects from it.

`npm run seed-tmdb` stands outside that order and `run`. It searches TMDB for the Titles in the local clean catalogue, so it follows a `transform`, and records what it finds in `overrides/tmdb-matches.csv` as it goes, so a stopped run carries on when rerun. It needs `TMDB_READ_ACCESS_TOKEN` in `.env`.

The clean schemas are `public`, the catalogue, and `shop`, member data: `load` copies every table in both to the Supabase at `SUPABASE_DATABASE_URL` (in `.env`), replacing them all in one transaction. Staging and bookkeeping stay local because they live in other schemas: `legacy` and `website`, defined in `pipeline/staging.ts` and never in a migration, and `pipeline`. `load` refuses a target on different migrations and the local clean Postgres itself. During development the target is the separate Supabase project in `supabase/target/`, whose migrations are a symlink to the real ones. It is also the database the admin is built against, and disposable: every `load` empties `public` and `shop` (ADR-0006). After adding a migration, rerun `npm run target:start` to apply it there, or `load` refuses. The pipeline follows the schema: a migration that touches `public` or `shop`, the admin's included, keeps `transform` passing in the same change. `transform` fills a column the legacy data can fill, a column it can't is nullable or has a default, and a new table may load empty.

Member data is personal data (ADR-0003, ADR-0004). It lives in `legacy.member`, staged from `CFusion.Member` without the plaintext password, the marketing flags or the access level, `legacy.member_rental`, staged from `CFusion.Rental` without the never-used reservation and note links, `legacy.note`, staged from `CFusion.Note` without the never-populated creator, and `legacy.member_rent`, staged from the 1997–2001 system's `dbo.Rent` reduced to who rented which Copy label of which Title number and when (`legacy.rental` and `legacy.rent`, the same Rentals as popularity counts them, stay without Member columns, and `legacy.movie`, that system's films reduced to Title number and name, only checks pre-2001 Rentals' Titles); in `shop`; in the member rows `pipeline` rejects or drops and its other bookkeeping, which stay local; and in `member-overrides/`, whose files name Members. Anything that names a Member stays out of git, issues, PRs and published artifacts, including screenshots of admin pages and query output from the dev target, and tests make up their Members. A member override file in `overrides/` fails the run. `member-overrides/` is destroyed along with the legacy backups within six months of go-live. The Data API never serves `shop`: it stays out of `[api] schemas` in both Supabase configs, `anon` and `authenticated` have no usage on it or privileges on its tables, and its tables have row level security on with no policies. `transform`'s hard checks fail the run when a legacy Member is missing or has a different Member number, when a Member's Balance (the sum of their Balance entries) differs from their legacy Balance rounded to pence, or from the amount a Large Balances decision set in its place, when a Rental has no Title or one other than its Copy's, when a Copy has two Rentals Out or a Rental is Out on a Copy that isn't in stock, when a legacy open Rental is neither Out, Never returned nor on the Shelf checks list, or is on it but didn't end as decided there, or when a column in `public` or `shop` has "password" in its name.

Tests (`npm test`, needs Docker) run against a throwaway Supabase Postgres built from the real migrations. Transform tests load synthetic legacy and website fixtures into staging, run `transform` and check only what comes out: clean tables, reject rows, review lists and the report. A test's `transform` sees only the override and member override files the test passes, never `overrides/` or `member-overrides/`. Seeder tests run `seed-tmdb` with a fake TMDB client answering with recorded results and a fake clock (`pipeline/testing/tmdb.ts`), so no test reaches TMDB. `load` is a straight copy, deliberately untested (spec #1): its post-load row counts check it on every real run. The access test holds every table's and view's public access decision, so each new one gets an entry there, and checks that `shop` stays unexposed. The constraint test tries the constraints that span rows directly against the schema, since no transform breaks them. Likewise, a hard check that no correct transform fails is tested by changing what `transform` wrote and running `reconcile` again, inside a rolled-back transaction where the schema itself forbids the change.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `alec-hamilton/flicks-shop` (private), driven with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
