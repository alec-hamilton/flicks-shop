-- Title: legacy.title -> public.title. Every Title keeps its Title number.

create temp table title_candidate on commit drop as
with cleaned as (
  select
    s.titleid as title_number,
    pg_temp.clean_text(s.title1) as name,
    pg_temp.clean_text(s.title2) as second_title,
    pg_temp.clean_text(s.titlealpha) as sort_title,
    pg_temp.clean_text(s.description) as description,
    pg_temp.clean_text(s.keywords) as keywords,
    pg_temp.clean_code(s.certificationid) as certification_code,
    -- Legacy 1900 is a placeholder for "unknown".
    nullif(extract(year from s.yearmade)::integer, 1900) as year_made,
    -- Legacy 0 means unrated.
    pg_temp.clean_number(s.rating) as rating,
    s.lastontv as last_shown_on_tv,
    to_jsonb(s) as source_row
  from legacy.title s
)
select
  c.*,
  -- The first constraint of public.title the row breaks, if any.
  case
    when c.title_number <= 0 then 'Title number is not positive'
    when c.name is null then 'Title has no name'
    when c.certification_code is not null
         and not exists (select 1 from public.certification x where x.code = c.certification_code)
      then 'Certification code is not a Certification'
    when c.year_made not between 1880 and 2100 then 'Year made is out of range'
    when c.rating not between 1 and 5 then 'Rating is outside 1 to 5'
  end as reject_reason
from cleaned c;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.title', title_number::text, reject_reason, source_row
  from title_candidate
 where reject_reason is not null
 order by title_number;

-- The legacy primary key rules out a repeated Title number, so there is no rule for one. If
-- it ever happens, the extra row is left out here and fails reconciliation as unaccounted for.
insert into public.title (
  title_number, name, second_title, sort_title, description, keywords,
  certification_code, year_made, rating, last_shown_on_tv
)
select
  title_number, name, second_title, sort_title, description, keywords,
  certification_code, year_made, rating, last_shown_on_tv
from title_candidate
where reject_reason is null
order by title_number
on conflict (title_number) do nothing;
