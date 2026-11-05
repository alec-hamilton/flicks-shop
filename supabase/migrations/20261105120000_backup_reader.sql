-- The nightly Backup's role (ADR-0013), a third role beside the app's two, which the app never
-- connects as (ADR-0005). It reads every table and sequence in the schemas a Backup holds: the
-- catalogue in public, member data in shop, and the migrations they're on in supabase_migrations.
-- It writes nothing, so its password, a GitHub secret, can't change the shop's data.
--
-- A login role created without a password, as the app's are: production's is set once by hand
-- and kept only in GitHub's secrets, and the dev target needs none.
--
-- It bypasses row level security rather than having policies of its own, so shop's tables keep
-- no policy but shop_staff's (ADR-0004). pg_dump turns row level security off, and fails on a
-- table whose rows it would filter. Only a role that bypasses row level security can create one
-- that does, as postgres does on Supabase's image and the hosted project.
create role backup_reader login bypassrls;

comment on role backup_reader is
  'The nightly Backup''s role. Reads every table and sequence in public, shop and '
  'supabase_migrations, past row level security, and writes nothing. The app never connects '
  'as it.';

-- Every table and sequence there now. A new table in public or shop gets a select grant for it, as
-- it gets shop_staff's grant and policy: the access test fails until it has one.
grant usage on schema public, shop, supabase_migrations to backup_reader;
grant select on all tables in schema public, shop, supabase_migrations to backup_reader;
grant select on all sequences in schema public, shop, supabase_migrations to backup_reader;
