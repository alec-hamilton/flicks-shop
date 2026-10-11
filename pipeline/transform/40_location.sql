-- Location: legacy.location -> public.location. Only the places a Copy can live become
-- Locations: the main store, storage and partner venues. Temporary drawers and problem codes
-- are left out by rule.
--
-- Provisional: whether Location is worth tracking is still to be confirmed. If it isn't, this
-- step goes along with the table, and the Copy step only loses its location_code.

-- Codes are trimmed and uppercased. Legacy codes that only differed by case or trailing spaces
-- (one row in SQL Server's eyes) collapse into one Location. The row whose code was already
-- normalised is kept; otherwise the first by raw code.
create temp table location_candidate on commit drop as
select
  s.locationid as source_key,
  pg_temp.clean_code(s.locationid) as code,
  pg_temp.clean_text(s.description) as description,
  row_number() over (
    partition by pg_temp.clean_code(s.locationid)
    order by s.locationid = pg_temp.clean_code(s.locationid) desc,
             s.locationid collate "C",
             s.description collate "C"
  ) as rank,
  to_jsonb(s) as source_row
from legacy.location s;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.location', source_key, 'Location code is blank or a placeholder', source_row
  from location_candidate
 where code is null
 order by source_key collate "C", rank;

create temp table location_outcome on commit drop as
select
  l.*,
  case
    when l.code not in ('MA', 'IL', 'DT', 'CA', 'TO', 'BS') then 'Location code is not a place'
    when l.rank > 1 then 'Duplicate Location code once trimmed and uppercased'
  end as drop_rule
from location_candidate l
where l.code is not null;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.location', source_key, drop_rule, source_row
  from location_outcome
 where drop_rule is not null
 order by code, rank;

insert into public.location (code, description)
select code, description
  from location_outcome
 where drop_rule is null;

select pg_temp.list_case_and_spacing_collisions(
  'Location', 'location_candidate', 'public.location');
