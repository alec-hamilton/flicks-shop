# Deleted Member notes are gone

Staff can delete a Member's note in a visit, and once they confirm the visit it is gone: no bin, no hidden copy, no record of what it said. Editing one likewise replaces its text and keeps no earlier wording. Everything else the shop records stays on record (Members are never deleted, per ADR-0003; Copies are retired; News items are replaced by newer ones), but a note is free text about a person, which ADR-0003 calls the riskiest data the shop keeps indefinitely. Staff delete one because it has served its purpose ("can rent this free, delete when taken") or should never have been written, and the old system let them. Rental and Copy notes stay as written. Staff notes, which Staff leave each other on the counter and which can name Members just as freely, follow this too: a deleted one is gone, and an edited one keeps no earlier wording.

## Considered Options

- **Hide a deleted note but keep it.** Rejected: the shop would still hold what Staff meant to remove, and would have to disclose it in a subject access request.
- **Keep notes as written, as the admin first did.** Rejected: Staff asked to edit and delete them, as they could in the old system.

## Consequences

- **A deleted note lives on in backups until they expire:** 7 days in Supabase's own, 30 in the shop's Backups (ADR-0013). Nothing ever looks anything up in them. Restoring one brings back the notes deleted since it was taken, which are deleted again.
