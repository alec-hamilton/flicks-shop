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

-- The Title number text is, written as the shop writes Title numbers: digits with no leading
-- zero. Null if it isn't one, or is too big for a Title number.
create or replace function pg_temp.written_title_number(value text) returns integer
language sql immutable as $$
  select case
    when value ~ '^[1-9][0-9]{0,9}$' then
      case when value::bigint <= 2147483647 then value::integer end
  end
$$;

-- The Title number a Copy label carries: the one it starts with, before the hyphen, written as the
-- shop writes Title numbers. Null for a label that doesn't start like that.
create or replace function pg_temp.label_title_number(label text) returns integer
language sql immutable as $$
  select pg_temp.written_title_number(substring(label from '^([0-9]+)-'))
$$;

-- A Title name as website salvage compares it with the website's: lowercased, with only its
-- letters and digits, so "KON-TIKI" is "Kon Tiki" and "DON'T" is "DONT".
create or replace function pg_temp.website_comparable_name(value text) returns text
language sql immutable as $$
  select lower(regexp_replace(value, '[^[:alnum:]]', '', 'g'))
$$;

-- A Title name as the pre-2001 name check compares it with the 1997–2001 system's film name: as
-- website salvage compares names, and without a leading "The", "A" or "An", so "The Third Man"
-- and "THIRD-MAN" are both "thirdman". Null if nothing is left.
create or replace function pg_temp.pre_2001_comparable_name(value text) returns text
language sql immutable as $$
  select nullif(
    pg_temp.website_comparable_name(regexp_replace(value, '^\s*(the|a|an)\s+', '', 'i')),
    '')
$$;

-- An amount of money in pounds, as a legacy float, in whole pence. Going through numeric
-- first rounds what the float was meant to be: 1.99000001 is 199 and 1.005 is 101.
create or replace function pg_temp.pence(pounds double precision) returns integer
language sql immutable as $$
  select round(pounds::numeric * 100)::integer
$$;

-- The legacy data's as-of time, which extract recorded, in the shop's local time like every
-- legacy time. Every rule that depends on "now" uses it, never the time the transform runs.
create or replace function pg_temp.as_of() returns timestamp
language sql stable as $$
  select as_of from legacy.as_of
$$;

-- A legacy time, which is the shop's local time in Bristol, as a moment.
create or replace function pg_temp.moment(local_time timestamp) returns timestamptz
language sql immutable as $$
  select local_time at time zone 'Europe/London'
$$;

-- Whether a Rental or note legacy recorded on `day`, in the shop's local time, is an earlier
-- disc's: the old system reused the labels of Copies it deleted, so one from more than a week
-- before the bought date of the Copy now labelled so wasn't of that Copy. A week allows for a
-- bought date typed in late. Never when either day is unknown. pipeline/reconciliation.ts states
-- this again for the report, so a change here goes there too.
create or replace function pg_temp.of_an_earlier_disc(day date, bought_date date) returns boolean
language sql immutable as $$
  select coalesce(day < bought_date - 7, false)
$$;

-- A day as the 1997–2001 system recorded it, a count of days from 31 December 1967, as a date.
create or replace function pg_temp.old_system_day(days integer) returns date
language sql immutable as $$
  select date '1967-12-31' + days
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

-- Puts a lookup's legacy rows whose codes collide once trimmed and uppercased on the "Case and
-- spacing collisions" review list, for the developer, where they became one row of the clean
-- lookup table `clean_table`. `candidates` names the step's temp table of the lookup's legacy
-- rows, with each row's legacy code as source_key, its normalised code, its rank among the rows
-- with that code (1 for the one whose values were kept) and the legacy row itself as source_row.
create or replace function pg_temp.list_case_and_spacing_collisions(
  lookup text, candidates text, clean_table text
) returns void
language plpgsql as $$
begin
  execute format(
    $sql$
      insert into pipeline.review_list_row (list, facts, default_decision)
      select
        'case-and-spacing-collisions',
        jsonb_build_object(
          'Lookup', %L,
          'Code', c.code,
          'Legacy rows', string_agg(c.source_row::text, E'\n' order by c.rank)
        ),
        to_json(min(c.source_key) filter (where c.rank = 1))::text
      from %I c
      where c.code in (select code from %s)
      group by c.code
      having count(*) > 1
      order by c.code collate "C"
    $sql$,
    lookup, candidates, clean_table
  );
end
$$;

-- The Copy state a legacy Copy's location, home and status codes call for, each already a
-- clean code. The first matching rule wins. pipeline/reconciliation.ts states the same mapping
-- again for the hard checks, so a change here goes there too.
create or replace function pg_temp.copy_state_code(location text, home text, status text)
returns text
language sql immutable as $$
  select case
    when 'DE' in (location, home) then 'retired'
    when location = 'MI' then 'missing'
    when location = 'ST' then 'stolen'
    when status in ('DA', 'RE', 'RO') or location in ('DA', 'TB', 'AR') then 'damaged'
    else 'in_stock'
  end
$$;
