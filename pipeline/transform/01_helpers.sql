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

-- An amount of money in pounds, as a legacy float, in whole pence. Going through numeric
-- first rounds what the float was meant to be: 1.99000001 is 199 and 1.005 is 101.
create or replace function pg_temp.pence(pounds double precision) returns integer
language sql immutable as $$
  select round(pounds::numeric * 100)::integer
$$;

-- A number where the legacy 0/-1 placeholders mean "none".
create or replace function pg_temp.clean_number(value integer) returns integer
language sql immutable as $$
  select case when value in (0, -1) then null else value end
$$;

-- The same, for legacy floats such as prices.
create or replace function pg_temp.clean_number(value double precision) returns double precision
language sql immutable as $$
  select case when value in (0, -1) then null else value end
$$;

-- The same, for legacy decimals such as screen ratios.
create or replace function pg_temp.clean_number(value numeric) returns numeric
language sql immutable as $$
  select case when value in (0, -1) then null else value end
$$;
