# Overrides

Human review decisions that every `transform` run applies, so re-running the pipeline never
loses review work (ADR-0001). A filled-in review list from a run's folder under `runs/` is
saved here as an override file.

Override files are tracked, so they hold catalogue data only: Title numbers, names, lookup
codes and decisions about them. Anything about Members stays out of this folder.
