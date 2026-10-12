-- Country: legacy.country -> public.country, then the Countries of each Title.

-- Codes are trimmed and uppercased. Legacy codes that only differed by case or spacing (legacy
-- has no key on Country to stop them) collapse into one Country. The row whose code was already
-- normalised is kept; otherwise the first by raw code.
create temp table country_candidate on commit drop as
select
  s.countryid as source_key,
  pg_temp.clean_code(s.countryid) as code,
  pg_temp.clean_text(s.description) as description,
  row_number() over (
    partition by pg_temp.clean_code(s.countryid)
    order by s.countryid = pg_temp.clean_code(s.countryid) desc,
             s.countryid collate "C",
             s.description collate "C"
  ) as rank,
  to_jsonb(s) as source_row
from legacy.country s;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.country', source_key, 'Country code is blank or a placeholder', source_row
  from country_candidate
 where code is null
 order by source_key collate "C", rank;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.country', source_key,
       'Duplicate Country code once trimmed and uppercased', source_row
  from country_candidate
 where code is not null and rank > 1
 order by code, rank;

-- The ISO 3166-1 code stays empty: website salvage fills it in.
insert into public.country (code, description)
select code, description
  from country_candidate
 where code is not null and rank = 1
 order by code;

select pg_temp.list_case_and_spacing_collisions('Country', 'country_candidate', 'public.country');

-- Title Country: legacy.nationality -> public.title_country. Each link names its Country by
-- code, normalised as Country codes are.

create temp table country_link_candidate on commit drop as
with cleaned as (
  select
    s.id as source_key,
    -- A merged Title's Countries are its survivor's.
    coalesce(m.surviving_title_number, s.titleid) as title_number,
    pg_temp.clean_code(s.countryid) as country_code,
    to_jsonb(s) as source_row
  from legacy.nationality s
  left join public.title_merge m on m.old_title_number = s.titleid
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
      when c.country_code is null then 'Country link has no Country'
      when not exists (select 1 from public.country x where x.code = c.country_code)
        then 'Country code is not a Country'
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
