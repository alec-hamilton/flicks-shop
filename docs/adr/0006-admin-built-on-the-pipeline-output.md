# The admin is built on the pipeline's output, and cutover changes only the data

The admin (ADR-0005) is built before cutover, against the database the pipeline loads from a legacy backup. At cutover the pipeline runs once more, on a fresh backup, and loads into the London project. The admin's code and configuration don't change: only the data beneath them does. So the pipeline's output is the admin's only database, during development and after cutover.

## Considered Options

- **Build against the London project from the start.** Rejected: 83k Members' data would sit in the cloud months early, and the admin's development writes would land in the production database.
- **Pseudonymised Members in the development database.** Rejected: the admin is built and checked against the real data it will run on. The cost accepted: agents see Members' details while building it.
- **Staff in a schema `load` never touches, or added by a script after every load.** Rejected: the development and cutover databases would then depend on more than the pipeline's input files.
- **Rehearsing on a fresh backup before cutover.** Rejected as unnecessary. The cost accepted: problems a newer backup brings (failed hard checks, Titles TMDB hasn't been searched for, new review list rows) first show on cutover night.
- **Trading on paper while the cutover runs, keyed in afterwards.** Rejected for closing the shop.

## Consequences

- **The admin is built against the local dev target**, which `load` fills. It holds real Members, so nothing that names a Member goes into git, issues, PRs or published artifacts, screenshots and query output included.
- **The dev target is disposable.** Every `load` empties `public` and `shop`, so what the admin writes while it is built lasts until the next reload, and nobody edits the target by hand. Its contents come only from the backup and the override, member override and Staff files.
- **The pipeline follows the schema.** The admin's migrations go in `supabase/migrations/` beside the pipeline's. One that touches `public` or `shop` keeps `transform` passing in the same change: `transform` fills a column the legacy data can fill, a column it can't is nullable or has a default, and a new table may load empty.
- **Staff come from an untracked Staff file that `transform` reads**, since the legacy data has none: the old access level is never staged. Until cutover it lists only the developer. `transform` fails when it lists no Staff, so no load leaves a database nobody can sign in to.
- **The London project (ADR-0002) is created and loaded once the admin is first deployed, weeks before cutover.** `load` has only copied between containers on one machine, and it sends `shop.rental` as a single 350 MB value in one transaction. Until cutover its data is disposable. The Hyperdrive configs point at it from the start, so cutover changes no configuration either. It is on Supabase's free plan until cutover night and on Pro from then, for daily backups and no pausing, since London then holds the only copy of the shop's data.
- **The shop is closed for cutover.** The backup is taken at closing time, the pipeline runs overnight, and the shop opens on the admin. Nothing syncs back to the old system (ADR-0001), so the cutover can be abandoned at no cost until the first admin transaction. If the load hasn't finished with every check passing by a time fixed in advance, the shop opens on ColdFusion and cutover moves to another night.
