-- Limits on the public website's role, so that its requests, however many or however costly, can't
-- take the database from the counter, which shares it.
--
-- Each statement is cut off at 3 seconds, as Supabase cuts off anon's: catalogue_reader is granted
-- anon, but a role's settings apply only to the role that signs in. And it holds at most 20 of the
-- database's connections. The public website's Hyperdrive config keeps fewer open than that, so a
-- request waits for one rather than being refused (app/wrangler.public.jsonc).
alter role catalogue_reader set statement_timeout = '3s';
alter role catalogue_reader connection limit 20;
