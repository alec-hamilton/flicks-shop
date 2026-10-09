# One-way, re-runnable migration from the legacy backup

The shop keeps trading on the ColdFusion system until cutover, so its data keeps changing while the new system is built. We therefore never clean or constrain the legacy SQL Server database. We treat a `.bak` restore as a read-only source and rebuild the new Postgres schema from it with a script that can be re-run against any fresh backup. The final run happens on cutover day, and nothing ever syncs back to the old system.

## Considered Options

- **Clean the legacy database in place and add foreign keys there.** Rejected. The live app hard-deletes releases, copies and members while keeping their history rows. It also rewrites copy labels when merging releases. Constraints would either break the app or need cascades it was never written for. Any mistake would mean restoring the backup, and the cleanup would have to be redone on every fresh backup anyway.
- **Copy the whole legacy database into Postgres as-is, then tidy it.** This was the approach of the abandoned `flicks-shop-v2`. Rejected: it moves 60 unconstrained tables, including junk, scratch copies and twenty years of personal data, into the new home before anything is decided.

## Consequences

The pipeline runs in three stages:

1. It copies only the tables it needs into a `legacy` schema in a local Postgres.
2. It transforms them with SQL into the newly designed schema, which has its keys and constraints from the start. Rows that break a constraint go to reject tables; they are never silently dropped.
3. It loads only the clean result into Supabase.

Personal data that isn't being kept never leaves the local machine.

Human review decisions (duplicates, TMDB matches and so on) are stored as override files that every run applies, so re-running never loses review work. Every run ends with a reconciliation report: counts in, out and rejected, plus hard checks such as every active member, open rental and in-stock copy being present. The run fails if any check fails.
