-- Country: the Country list -> public.country, then the Countries of each Title, translated from
-- the old system's codes (ADR-0008).

-- Every Country is the Country list's (pipeline/countries.ts).
insert into public.country (code, description)
select code, name
  from country_list
 order by code;

-- Each legacy Country is the listed Country whose old code is its code, trimmed and uppercased,
-- so legacy codes that only differ by case or spacing (legacy has no key on Country to stop them)
-- are the same Country. Its description isn't kept: the list names it. One the list doesn't know
-- fails the run (pipeline/reconciliation.ts), rather than silently costing Titles their Countries.
insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.country', s.countryid,
       case
         when pg_temp.clean_code(s.countryid) is null then 'Country code is blank or a placeholder'
         else 'Country code is not in the Country list'
       end,
       to_jsonb(s)
  from legacy.country s
 where not exists (
         select 1 from country_list l where l.old_code = pg_temp.clean_code(s.countryid))
 order by s.countryid collate "C", s.description collate "C";

-- Title Country: legacy.nationality -> public.title_country. Each link names its Country by its
-- old code, normalised as legacy Country codes are.

create temp table country_link_candidate on commit drop as
with cleaned as (
  select
    s.id as source_key,
    -- A merged Title's Countries are its survivor's.
    coalesce(m.surviving_title_number, s.titleid) as title_number,
    pg_temp.clean_code(s.countryid) as old_code,
    l.code as country_code,
    to_jsonb(s) as source_row
  from legacy.nationality s
  left join public.title_merge m on m.old_title_number = s.titleid
  left join country_list l on l.old_code = pg_temp.clean_code(s.countryid)
),
checked as (
  select
    c.*,
    case when junk.title_number is not null then 'Country link of a dropped junk Title' end
      as title_drop_rule,
    -- The first constraint of public.title_country the row breaks, if any.
    case
      when junk.title_number is not null then null
      when c.title_number is null then 'Country link has no Title'
      when not exists (select 1 from public.title t where t.title_number = c.title_number)
        then 'Title number is not a Title'
      when c.old_code is null then 'Country link has no Country'
      when c.country_code is null then 'Country code is not in the Country list'
    end as reject_reason
  from cleaned c
  left join (
    select distinct title_number from title_candidate where drop_rule is not null
  ) junk on junk.title_number = c.title_number
)
select
  k.*,
  case
    when k.title_drop_rule is not null then k.title_drop_rule
    -- A Title has each Country once, however many links legacy has. The one written is the
    -- first by legacy row ID.
    when k.reject_reason is null
     and row_number() over (
           partition by k.title_drop_rule is null and k.reject_reason is null,
                        k.title_number, k.country_code
           order by k.source_key
         ) > 1
      then 'Duplicate Country of the same Title'
  end as drop_rule
from checked k;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.nationality', source_key::text, reject_reason, source_row
  from country_link_candidate
 where reject_reason is not null
 order by source_key;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.nationality', source_key::text, drop_rule, source_row
  from country_link_candidate
 where drop_rule is not null
 order by source_key;

insert into public.title_country (title_number, country_code)
select title_number, country_code
  from country_link_candidate
 where drop_rule is null and reject_reason is null
 order by title_number, country_code;

-- Country decisions (overrides/title-countries.csv), in their slot of the override order: each
-- gives a Title a Country it was made in, by its ISO code, beside those legacy gives it, so a
-- Title legacy gives none can have one. An invalid decision is recorded and fails the run; it
-- decides nothing.
create temp table country_decision on commit drop as
select
  d.*,
  case
    when m.old_title_number is not null
      then format('Title %s is merged into Title %s', d.title_number, m.surviving_title_number)
    when not exists (select 1 from public.title t where t.title_number = d.title_number)
      then format('Title %s is not in the catalogue', d.title_number)
    when not exists (select 1 from country_list l where l.code = d.country_code)
      then format('ISO code "%s" is not a Country''s', d.country_code)
  end as problem
from override_country_decision d
left join public.title_merge m on m.old_title_number = d.title_number;

insert into pipeline.invalid_override (file, row_in_file, problem)
select file, row_in_file, problem
  from country_decision
 where problem is not null
 order by file, row_in_file;

-- A Country legacy already gives the Title is its once, and legacy's.
with decided as (
  insert into public.title_country (title_number, country_code)
  select distinct title_number, country_code
    from country_decision
   where problem is null
   order by title_number, country_code
  on conflict do nothing
  returning title_number, country_code
)
insert into pipeline.decided_title_country (title_number, country_code)
select title_number, country_code
  from decided
 order by title_number, country_code;
