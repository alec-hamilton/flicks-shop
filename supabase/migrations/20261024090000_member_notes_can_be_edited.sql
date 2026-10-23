-- Staff can change or delete a Member's notes in a visit, and a deleted note is gone (ADR-0012).
-- An edited note keeps when it was written and records when it was last edited, but no earlier
-- wording. Only adds a nullable column, which the transform leaves empty, as legacy records no
-- edits. shop_staff already updates and deletes notes, under its "Staff read and write" policy.

alter table shop.note add column edited_at timestamptz;

comment on column shop.note.text is
  'As Staff wrote it, or last edited it. An imported note''s is exactly as legacy stored it until '
  'Staff edit it.';
comment on column shop.note.edited_at is
  'When Staff last edited it, if ever. No earlier wording is kept.';
