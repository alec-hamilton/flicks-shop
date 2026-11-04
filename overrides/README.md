# Overrides

Human review decisions that every `transform` run applies, so re-running the pipeline never
loses review work (ADR-0001). Each is a CSV file named below. Any other file here, apart from
this README, fails the run.

Override files are tracked, so they hold catalogue data only: Title numbers, names, lookup
codes and decisions about them. Decisions about Members are member override files, which live in
the untracked member-overrides folder instead (see [Member override files](#member-override-files)).

## From review list to override file

Each `transform` run writes its review lists into its run folder under `runs/`, in
`review-lists/developer/` for the developer and `review-lists/staff/` for Dave or staff. Each
row has the facts a reviewer needs, a Default and an empty Decision column.

To decide, fill in Decision on the rows you disagree with and save the list here under the
same file name, or a list about Members in the member-overrides folder. Rows left blank keep
their default. Only the key and Decision columns are read, so the facts can go stale
harmlessly. Every run's list comes with an empty Decision column, so
when a later run lists new rows, copy their decisions into the saved file rather than saving the
new list over it.

Every run checks the override files: their columns and values, rows that contradict each other,
and what they refer to. Any problem fails the run, and the report names the file and row. That
file or row decides nothing until it is fixed.

The "Uncertain TMDB matches" list, for Dave or staff, comes from `npm run seed-tmdb` instead, in
its own run folder, and its decisions are recorded in `tmdb-matches.csv` rather than saved here.
Each row numbers the TMDB films and TV series that could be the Title, with their TMDB pages. A
Decision is a candidate's number, or None. Record a filled-in list with
`npm run seed-tmdb -- <path to the list>`: each decision is recorded as confirmed, naming the
chosen candidate or, for None, no film or series, and later runs keep it. Blank rows stay
uncertain, which counts as no match, and come back on the next list. A list with any problem
records nothing, and the run names its file and row. A later list can change a decision.

## The files

- **`possible-duplicate-titles.csv`** (Title number, Decision). The review list of Titles in the
  catalogue with the same name, ignoring case and spacing, and the same year made, or both with
  none, for Dave or staff. Keep both, the default, or the Title number of the Title it
  duplicates: it is merged into that Title, the surviving Title, and dropped. The surviving Title
  gains its Releases, Copies, credits, Categories, Countries, Languages and Rentals. Where it
  already has a Release on the same Format, the merged Title's Copies move onto that Release and
  the merged Title's own is dropped. It keeps its own main Language and its own Categories first.
  Copy labels never change. The merge map (`public.title_merge`, not public) records each merged
  Title's number and its survivor's, so the website can redirect old links. Both Titles must be
  in the catalogue, and the surviving Title mustn't look like junk. A chain of merges ends at its
  last Title, which survives every Title in the chain; merges that go round in a circle are
  invalid. It holds whether or not they are still on the list.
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
- **`possible-duplicate-people.csv`** (Person ID, Decision). The review list of people in the
  catalogue with the same name, ignoring case and spacing, for Dave or staff. Keep both, the
  default, or the Person ID of the person they duplicate: their credits become that person's,
  and they are dropped. Both must be in the catalogue, the other mustn't duplicate someone in
  turn, and it holds whether or not they are still on the list.
- **`duplicate-credits.csv`** (Title number, Person ID, Role ID, Decision). The review list of
  a person's credits in the same Title and Role, for Dave or staff, of which only one is kept.
  The default is the best-billed, or the first by legacy ID if they tie. A Decision is the
  legacy ID of another of the group's credits to keep instead. Groups are formed once Title
  merges and person decisions have merged Titles and people, so a decision can choose among the
  credits a merge brings together.
- **`language-disagreements.csv`** (Title number, Decision). The review list of Titles whose
  Releases leave the main Language in doubt, for the developer: they mark more than one
  Language as main, or none while giving more than one. The default is the one most of its
  Releases mark as main. A Decision is the legacy code of the Language that is the Title's
  main Language (English is `GB`). It must be one of the Title's Languages, and it holds
  whether or not the Title is still on the list.
- **`title-countries.csv`** (Title number, ISO code). Countries decided by hand, with no review
  list: each row gives the Title with that Title number a Country it was made in, by the
  Country's ISO code (`US` for America, `GB-WLS` for Wales: see ADR-0008), beside any Countries
  legacy gives it. A Title made in several has a row for each. Every Title needs at least one
  Country, or the run fails naming it, so a Title legacy gives none needs a row here, or a merge
  into a Title that has one. The Title must be in the catalogue, not merged into another, and the
  ISO code must be a Country's.
- **`tmdb-matches.csv`** (Title number, Status, Media type, TMDB ID, Poster path, Original
  language, Candidates). Written by `npm run seed-tmdb`, a row per Title it has searched TMDB for.
  Status is confirmed (a reviewer's decision), automatic, uncertain (candidates, no decision
  yet) or none (TMDB found nothing for the Title's year made). The seeder searches by each name
  without a note in brackets at the end, such as "(ORIGINAL)", and with an article at the end,
  as in "DEAD LANDS, THE", put first. A match is automatic when one film or TV series TMDB found
  has the name searched for, ignoring case, accents, spacing, punctuation and a leading The, A or
  An, and a year within two of its year made: the only one, or one with at least 10 votes on
  TMDB and 10 times any other's. Failing that, a TV episode disc, such as "FRIENDS SERIES 6 EPS
  17-20" or "STAR TREK VOYAGER 4.4", is matched the same way to its series, the name before the
  series, season, disc, volume, part or episode number, among the series that started by a year
  after its year made. A Title with no year made is never automatic. An automatic row names the
  match by Media type (`movie` or `tv`, as TMDB has it) and TMDB ID, with its poster path and
  original language, and so does a confirmed row unless the reviewer said none of the candidates
  is the Title. Candidates holds, as JSON, what an uncertain Title could be. Name, Alternative
  title and Year made are what was searched with. The seeder never searches again for a Title
  with a row, so delete a row to have the next run search for it. Each row must name a Title
  legacy has; one the catalogue leaves out decides nothing. A confirmed row for a Title merged into
  another is invalid, so the reviewer's decision can move to the surviving Title; the seeder's
  rows for it decide nothing. `transform` gives each Title its TMDB film or series and poster
  from the first of: a confirmed row; a poster salvaged from the website; an automatic row. A
  confirmed row naming no film or series gives the Title none, website poster or not. An
  uncertain row gives none. A website poster names no film or series, so beside one the Title
  keeps its automatic match only when the match has the same poster. A Title the shop recorded
  no Language for then takes its match's original language as its main Language: the one
  Language with that ISO 639-1 code. Where no Language has it, or more than one does, the Title
  is left without one, and the report counts it by original language. `transform` never calls
  TMDB.
- **`placeholder-lookups.csv`** (Lookup, Code, Decision). The review list of lookup rows the
  pipeline recreated for codes legacy uses but has no row for, for the developer: the Role IDs
  credits use that legacy has no Role for. Each is flagged as a placeholder. Role 3 is
  Supporting, as the old system's `sp_load_roles` created it; that name is the default. A
  Decision is the name to give it instead. The Lookup must be Role and the Code must name a
  placeholder, by its ID. There are no placeholder Categories: a Title–Category link whose code
  no legacy Category has is a deleted Category's, and is dropped (ADR-0010).

The "Case and spacing collisions" list, for the developer, has no override file. It lists the
legacy lookup rows whose codes collide once trimmed and uppercased, which became one row with
the first row's values (the row whose code was already normalised, otherwise the first by code).
None occur in the October 2026 backup, so a way to choose another row waits until one does.

## Member override files

Decisions about named Members never go in git. They are member override files, in the untracked
`member-overrides/` folder at the repo root, or the folder `MEMBER_OVERRIDES_DIR` names, which must
not be inside this one. A member override file in this folder fails the run and decides nothing.
They are checked like the files above: their columns and values, the Members and Copies they name
and rows that contradict each other. Any other file in that folder, apart from a README, fails the
run. A missing folder decides nothing. The folder is destroyed along with the legacy backups within
six months of go-live.

- **`large-balances.csv`** (Member number, Decision). The review list of Members whose legacy
  Balance, rounded to pence, is over £100 either way, for Dave or staff, with their name and last
  Rental date: when their latest Rental from 2001 onwards went out. The legacy Balance is in
  pounds, negative when the Member owes, and so is an amount decided. As-is, the default, keeps
  it. Zero sets it to nothing, so the Member gets no opening Balance entry. An amount in pounds,
  such as `-599.04` or `-£1,000`, replaces it: the opening Balance entry carries it, and
  reconciliation accepts it in place of the legacy Balance. A decision other than As-is must be
  for a Member on the list. The list keeps showing the legacy Balance, and a decision replaces
  whatever legacy Balance a later backup has, so after restoring a fresh backup check the decided
  rows' legacy Balances against the new list.
- **`shelf-checks.csv`** (Copy label, Decision). The review list of open Rentals that went out two
  or more years before the legacy data's as-of time, never the time the transform runs, of Copies
  the old system says are in stock, for Dave or staff to check the shelf for each Copy before
  cutover. Each row has the Copy label, the Title number and name, the Member number and name of the
  Member who has it and the day it went out, and is keyed by its Copy label. Returned, the default,
  takes the Copy as returned at the as-of time. Out keeps the Rental Out, and Never returned ends it
  so. A Copy label is read trimmed and uppercased, and must name a Copy in the catalogue. A decision
  other than Returned must be for a Copy whose Rental is on the list. An open Rental of an in-stock
  Copy out for less than two years stays Out, and one of a Copy that isn't in stock, or is no longer
  in the catalogue, is Never returned; neither goes on the list.

## Order

Overrides apply in a fixed order: Title merges, junk and keep decisions, credit and person
decisions, Language decisions, Country decisions, TMDB decisions, website-edit decisions, then
member decisions. A later decision meets the catalogue the earlier ones made, and within their
slot person decisions apply before credit decisions. So a later decision naming a Title merged
into another is invalid, and the report names the surviving Title to decide about instead.
Placeholder decisions only name Roles, which no other decision depends on, so they have no
slot of their own.
