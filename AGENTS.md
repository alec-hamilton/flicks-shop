## Version control

Only the agent-skills setup is tracked in git; `.gitignore` is an allowlist. The ColdFusion code (`20cfx/`), the database backup, `.env`, CSV exports and local tooling are deliberately untracked. Never un-ignore, force-add or commit them.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `alec-hamilton/flicks-shop` (private), driven with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
