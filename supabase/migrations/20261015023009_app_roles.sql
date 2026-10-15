-- The app's two database roles (ADR-0005), so it never connects as postgres or the service role.
-- Both are login roles, created without passwords, which stay out of git: `npm run target:start`
-- sets the dev target's from .env, and the London project's are set once by hand.
-- Without one, as on the local clean Postgres and the test database, a role can't sign in.
-- `load` only replaces rows, so the roles, their grants and their policies outlast every load.

-- Public pages: exactly what the Data API shows anonymous users, so nothing of shop.
create role catalogue_reader login;

comment on role catalogue_reader is
  'The app''s role for public pages. Granted anon, so it sees exactly what the Data API shows '
  'anonymous users.';

grant anon to catalogue_reader;

-- Staff server code: member data in shop, and the catalogue in public, to read and write. Only
-- `load` empties tables, so not truncate.
create role shop_staff login;

comment on role shop_staff is
  'The app''s role for Staff server code. Reads and writes member data in shop and the catalogue '
  'in public.';

grant usage on schema shop, public to shop_staff;

grant select, insert, update, delete
  on shop.member, shop.balance_entry, shop.rental, shop.note, shop.staff
  to shop_staff;
grant select on shop.balance to shop_staff;

grant select, insert, update, delete
  on public.certification, public.title, public.format, public.release, public.copy_state,
     public.copy, public.language, public.title_language, public.category,
     public.title_category, public.country, public.title_country, public.role, public.person,
     public.credit, public.title_merge, public.news_item, public.featured_item
  to shop_staff;
grant select on public.title_visibility to shop_staff;

-- Every table here has row level security on, so shop_staff sees no rows without a policy. A
-- policy rather than bypassrls, which the hosted project's postgres role may not be able to
-- grant. shop's tables have no other policy, so anon and authenticated still see nothing of it.
create policy "Staff read and write" on shop.member
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on shop.balance_entry
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on shop.rental
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on shop.note
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on shop.staff
  for all to shop_staff using (true) with check (true);

create policy "Staff read and write" on public.certification
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on public.title
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on public.format
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on public.release
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on public.copy_state
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on public.copy
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on public.language
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on public.title_language
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on public.category
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on public.title_category
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on public.country
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on public.title_country
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on public.role
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on public.person
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on public.credit
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on public.title_merge
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on public.news_item
  for all to shop_staff using (true) with check (true);
create policy "Staff read and write" on public.featured_item
  for all to shop_staff using (true) with check (true);
