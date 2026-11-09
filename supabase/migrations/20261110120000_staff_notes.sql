-- Staff notes: what Staff leave each other on the counter, about the shop rather than about one
-- Member, Rental or Copy, so apart from shop.note, whose notes each have exactly one of those. Each
-- is signed with initials in its text, as a sign-in doesn't say who wrote it (ADR-0005). Staff add,
-- edit and delete them from the counter, and a deleted one is gone, as a deleted Member note is
-- (ADR-0012). The old system's, which it kept as notes on its Member 0, aren't carried over, so the
-- transform loads it empty.
--
-- In shop, unexposed (ADR-0004), as a Staff note can name a Member: "ring the Member who wants it
-- next" names them.

create table shop.staff_note (
  id integer generated always as identity primary key,
  text text not null,
  created_at timestamptz not null,
  edited_at timestamptz
);

comment on table shop.staff_note is
  'A note Staff leave each other on the counter, signed with their initials, about the shop rather '
  'than about one Member, Rental or Copy.';
comment on column shop.staff_note.id is 'The internal key. Not shown to Staff.';
comment on column shop.staff_note.text is
  'As Staff wrote it, or last edited it, initials included. No earlier wording is kept.';
comment on column shop.staff_note.created_at is 'When Staff wrote it.';
comment on column shop.staff_note.edited_at is 'When Staff last edited it, if ever.';

-- Not served: no policy but shop_staff's, no grant to anon or authenticated.
alter table shop.staff_note enable row level security;

grant select, insert, update, delete on shop.staff_note to shop_staff;

create policy "Staff read and write" on shop.staff_note
  for all to shop_staff using (true) with check (true);

-- The nightly Backup reads it, past row level security (ADR-0013).
grant select on shop.staff_note to backup_reader;
grant select on sequence shop.staff_note_id_seq to backup_reader;
