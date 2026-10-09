## Version control

`.gitignore` is an allowlist. Tracked:

- The agent-skills setup: `AGENTS.md`, `GLOSSARY.md`, `docs/agents/`, `docs/adr/`.
- The catalogue pipeline: `supabase/` (config and migrations), `pipeline/` (code and tests), `overrides/` (review decisions), and the root `package.json`, `package-lock.json`, `tsconfig.json` and `jest.config.ts`.

Untracked, always: the ColdFusion code (`20cfx/`), database backups (`*.bak`), `.env`, CSV exports, `runs/` (reconciliation reports and review-list outputs), staging data (it lives only in the local Postgres), `docs/research/` and local tooling (`docker-compose.yml`, `restore.sh`). Never un-ignore, force-add or commit them. Override files hold catalogue data only; anything about Members stays out of git.

## Catalogue pipeline

The one-way pipeline of ADR-0001. Run order: `./restore.sh`, `npm run db:start` (the local clean Postgres), `npm run extract`, `npm run transform`. Every `transform` writes a reconciliation report to `runs/` and exits non-zero if any staging row is unaccounted for or a hard check fails.

The `legacy` staging schema is defined in `pipeline/staging.ts`, never in a migration, so it can't reach Supabase. Tests (`npm test`, needs Docker) run against a throwaway Supabase Postgres built from the real migrations. Transform tests load a synthetic fixture into staging, run `transform` and check only what comes out: clean tables, reject rows and the report. The access test holds every table's public access decision, so each new table gets an entry there.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `alec-hamilton/flicks-shop` (private), driven with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
