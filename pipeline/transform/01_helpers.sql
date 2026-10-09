-- Helpers for the steps that follow. pg_temp keeps them out of the migrated schema.

-- Free text: surrounding whitespace removed, blank becomes null.
create or replace function pg_temp.clean_text(value text) returns text
language sql immutable as $$
  select nullif(btrim(value, E' \t\r\n'), '')
$$;

-- A lookup code: trimmed and uppercased, so codes that only matched because SQL Server
-- ignores case and trailing spaces still match. Blank and the 0/-1 placeholders become null.
create or replace function pg_temp.clean_code(value text) returns text
language sql immutable as $$
  select case when upper(btrim(value)) in ('', '0', '-1') then null else upper(btrim(value)) end
$$;

-- A number where the legacy 0/-1 placeholders mean "none".
create or replace function pg_temp.clean_number(value integer) returns integer
language sql immutable as $$
  select case when value in (0, -1) then null else value end
$$;
