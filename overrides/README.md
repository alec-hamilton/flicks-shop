# Overrides

Human review decisions that every `transform` run applies, so re-running the pipeline never
loses review work (ADR-0001). Each is a CSV file named below. Any other file here, apart from
this README, fails the run.

Override files are tracked, so they hold catalogue data only: Title numbers, names, lookup
codes and decisions about them. Anything about Members stays out of this folder.

## From review list to override file

Each `transform` run writes its review lists into its run folder under `runs/`, in
`review-lists/developer/` for the developer and `review-lists/staff/` for Dave or staff. Each
row has the facts a reviewer needs, a Default and an empty Decision column.

To decide, fill in Decision on the rows you disagree with and save the list here under the
same file name. Rows left blank keep their default. Only the key and Decision columns are read,
so the facts can go stale harmlessly. Every run's list comes with an empty Decision column, so
when a later run lists new rows, copy their decisions into the saved file rather than saving the
new list over it.

Every run checks the override files: their columns and values, rows that contradict each other,
and what they refer to. Any problem fails the run, and the report names the file and row. That
file or row decides nothing until it is fixed.

## The files

- **`junk-title-names.csv`** (Name). A Title with one of these names, ignoring case and spacing,
  looks like junk, as does Title number 0 or a blank name. A junk Title with no Copies is
  dropped. One with Copies goes on the junk-looking list instead.
- **`bug-title-numbers.csv`** (Title number). Title numbers, besides 0, that an old-system bug
  filed Releases and Copies under, though they were never Titles (#17). Those records aren't
  the shop's, so they are dropped whatever their Copy state. A number that is a real Title is
  invalid.
- **`junk-looking-titles-with-copies.csv`** (Title number, Decision). The review list of
  junk-looking Titles with Copies, for Dave or staff. Keep, the default, or Drop. Drop is valid
  only for a Title on the list whose Copies are all Retired.
- **`language-disagreements.csv`** (Title number, Decision). The review list of Titles whose
  Releases leave the main Language in doubt, for the developer: they mark more than one
  Language as main, or none while giving more than one. The default is the one most of its
  Releases mark as main. A Decision is the legacy code of the Language that is the Title's
  main Language (English is `GB`). It must be one of the Title's Languages, and it holds
  whether or not the Title is still on the list.

## Order

Overrides apply in a fixed order: Title merges, junk and keep decisions, credit and person
decisions, Language decisions, TMDB decisions, website-edit decisions. A later decision meets
the catalogue the earlier ones made.
