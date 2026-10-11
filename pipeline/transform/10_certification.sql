-- Certification: legacy.certification -> public.certification

-- Codes are trimmed and uppercased. Legacy codes that only differed by case or trailing spaces
-- (one row in SQL Server's eyes) collapse into one Certification. The row whose code was
-- already normalised is kept; otherwise the first by raw code.
create temp table certification_candidate on commit drop as
select
  s.certificationid as source_key,
  pg_temp.clean_code(s.certificationid) as code,
  pg_temp.clean_text(s.description) as description,
  row_number() over (
    partition by pg_temp.clean_code(s.certificationid)
    order by s.certificationid = pg_temp.clean_code(s.certificationid) desc,
             s.certificationid collate "C",
             s.description collate "C"
  ) as rank,
  to_jsonb(s) as source_row
from legacy.certification s;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.certification', source_key, 'Certification code is blank or a placeholder',
       source_row
  from certification_candidate
 where code is null
 order by source_key collate "C", rank;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.certification', source_key,
       'Duplicate Certification code once trimmed and uppercased', source_row
  from certification_candidate
 where code is not null and rank > 1
 order by code, rank;

insert into public.certification (code, description)
select code, description
  from certification_candidate
 where code is not null and rank = 1;

select pg_temp.list_case_and_spacing_collisions(
  'Certification', 'certification_candidate', 'public.certification');
