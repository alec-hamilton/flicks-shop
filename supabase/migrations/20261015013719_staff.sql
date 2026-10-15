-- Staff: who may use the admin (ADR-0005), whose middleware refuses anyone whose Cloudflare Access
-- email isn't an active Staff member's. The legacy data has none, since its access level is never
-- staged, so the transform writes them from the untracked Staff file on each run (ADR-0006).
-- Staff share one sign-in, so the file lists it rather than each member of Staff. Unexposed like
-- the rest of the member schema (ADR-0004).

create table shop.staff (
  id integer generated always as identity primary key,
  email text not null,
  name text,
  active boolean not null default true,
  constraint staff_email_is_unique unique (email),
  -- So the admin finds a sign-in by its email lowercased, whatever case Access gives it in.
  constraint staff_email_is_lowercase check (email = lower(email))
);

comment on table shop.staff is
  'Who may use the admin: a sign-in Staff share, or a person who works in the shop. Being Staff '
  'does not make someone a Member.';
comment on column shop.staff.id is 'The internal key. Not shown to Staff.';
comment on column shop.staff.email is
  'The email Cloudflare Access signs them in with, lowercased.';
comment on column shop.staff.name is 'What the admin calls them. Null for none.';
comment on column shop.staff.active is
  'Whether they may use the admin. The admin refuses Staff who aren''t active.';

-- Not served: no policy, no grant.
alter table shop.staff enable row level security;

-- Pipeline bookkeeping: every row the transform read from the Staff file, so reconciliation can
-- account for each one as written, dropped or rejected, as it does a staging table's. Only its
-- number: the rows dropped or rejected keep their fields, and shop.staff the rest.
create table pipeline.staff_file_row (
  -- As a spreadsheet numbers it: the header is row 1.
  row_in_file integer primary key
);

comment on table pipeline.staff_file_row is
  'The rows of the Staff file the transform read, for reconciliation to account for.';

-- The Staff file is checked as override files are, and its problems recorded with theirs.
comment on table pipeline.invalid_override is
  'Problems with the override files and the Staff file, which fail the run. An invalid row '
  'decides nothing.';
