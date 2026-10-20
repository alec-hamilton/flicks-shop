-- The Title numbers the old system used that no Title or merged Title has now: an old Title's,
-- including one the transform dropped, the 1997–2001 system's, one on a Copy label, including a
-- hard-deleted Copy's, one with Rentals, and one with a page on the old website. A Title number is
-- never given to a second Title, so the admin gives a Title none of them. The transform rebuilds
-- the list on every run, from staging tables that carry nothing about Members.

create table public.used_title_number (
  title_number integer primary key,
  constraint used_title_number_is_positive check (title_number > 0)
);

comment on table public.used_title_number is
  'Each Title number the old system used that no Title or merged Title has now, so no Title can be '
  'given it. Only the number: not why it was used.';

-- Not public: no policy or grant for anon or authenticated. Staff read and write it, as every
-- table in public.
alter table public.used_title_number enable row level security;

grant select, insert, update, delete on public.used_title_number to shop_staff;

create policy "Staff read and write" on public.used_title_number
  for all to shop_staff using (true) with check (true);
