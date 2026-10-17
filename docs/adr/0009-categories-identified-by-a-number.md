# Categories are identified by a number, not a code

The old system keyed each Category by a code Staff made up when they added it (`DR` Drama, `112` Teen). Nobody used the codes: even the old Title form picked Categories by name, and the website has numbers of its own. Nothing outside the shop identifies a Category either, as TMDB does a Country (ADR-0008). So a Category is identified by a generated number nobody sees, and Staff only ever see and type its name. The old codes survive only in the pipeline, which translates the legacy Title–Category links with them.

## Considered Options

- **Keep the codes as the key, hidden from Staff, and generate one for each new Category.** Rejected: a key nobody reads.
- **A number as the key, with the old code kept beside it.** Rejected: Categories added in the admin would have none, and the column would be dead once cutover is over. Tracing the pipeline's output back to legacy is the pipeline's need, so the old code stays in its local bookkeeping.
- **The name as the key.** Rejected: renaming a Category would rewrite every Title's link to it, and break any website address built from it.

## Consequences

- **Every Category has a name**, since nothing else identifies it to Staff, and no two share one. The legacy Categories without one were all deleted ones, which the import drops (ADR-0010).
