-- Website salvage: the website staging schema -> what the clean catalogue keeps of the retiring
-- website database (ADR-0002). `extract website` copies only what is salvaged, so the OMDb image
-- links and the website's own copy of the catalogue never reach staging.

-- TMDB poster paths: website.titles -> public.title.tmdb_poster_path. The website was loaded
-- from the shop and then edited apart from it, so a website title is the shop's Title of the
-- same number only if their names match, ignoring case, spacing and punctuation. Under a
-- clashing Title number it is a different film, and nothing of it is salvaged.
create temp table website_title_candidate on commit drop as
with cleaned as (
  select
    s.id as title_number,
    pg_temp.website_comparable_name(s.title) as name,
    pg_temp.clean_text(s.tmdb_image_path) as tmdb_poster_path,
    to_jsonb(s) as source_row
  from website.titles s
)
select
  c.*,
  case
    -- Against the legacy Title, so every clashing Title number is counted, in the catalogue or
    -- not.
    when exists (
           select 1 from legacy.title l
            where l.titleid = c.title_number
              and pg_temp.website_comparable_name(l.title1) is distinct from c.name)
      then 'Title number is a different film in the shop'
    -- Such as a dropped junk Title, or one merged into another.
    when not exists (select 1 from public.title t where t.title_number = c.title_number)
      then 'Title number is not a Title in the catalogue'
    when c.tmdb_poster_path is null then 'No TMDB poster path'
  end as drop_rule,
  -- The constraint of public.title.tmdb_poster_path.
  c.tmdb_poster_path !~ '^/[^/\s]+$' as breaks_constraint
from cleaned c;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'website.titles', title_number::text, drop_rule, source_row
  from website_title_candidate
 where drop_rule is not null
 order by title_number;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'website.titles', title_number::text,
       'TMDB poster path is not a file path on TMDB''s image server', source_row
  from website_title_candidate
 where drop_rule is null and breaks_constraint
 order by title_number;

update public.title t
   set tmdb_poster_path = c.tmdb_poster_path
  from website_title_candidate c
 where c.title_number = t.title_number
   and c.drop_rule is null
   and not c.breaks_constraint;

-- News and Featured items: website.news -> public.news_item and website.featured ->
-- public.featured_item, as they are. The website's keys and not-null columns are the clean
-- tables', so every row is written.
insert into public.news_item (
  id, title, content, button_title, button_link, created_at, updated_at
)
select id, title, content, button_title, button_link, created_at, updated_at
  from website.news
 order by id;

insert into public.featured_item (id, description, created_at, updated_at)
select id, description, created_at, updated_at
  from website.featured
 order by id;

-- ISO codes: website.languages -> public.language.iso_639_1_code, so TMDB's original languages
-- can map onto the shop's Languages, and website.nationalities -> public.country.iso_3166_1_code.
-- A website Language gives its code to the shop's Language of the same name, ignoring case and
-- surrounding spacing, and a website Country to the shop's Country. Where the website has two of
-- one name with different codes, the first by website ID gives its code.
create temp table website_language_candidate on commit drop as
with cleaned as (
  select
    s.id as source_key,
    lower(pg_temp.clean_text(s.language)) as name,
    lower(pg_temp.clean_text(s.iso639_1)) as iso_code,
    to_jsonb(s) as source_row
  from website.languages s
),
judged as (
  select
    c.*,
    case
      when not exists (
             select 1 from public.language l where lower(pg_temp.clean_text(l.description)) = c.name)
        then 'No Language of that name'
      when c.iso_code is null then 'No ISO code'
    end as drop_rule,
    -- The constraint of public.language.iso_639_1_code.
    case when c.iso_code !~ '^[a-z]{2}$' then 'ISO 639-1 code is not two letters' end
      as constraint_reason
  from cleaned c
),
valid as (
  select
    j.*,
    j.drop_rule is null and j.constraint_reason is null as is_valid
  from judged j
)
select
  v.source_key,
  v.name,
  v.iso_code,
  v.source_row,
  case
    when v.drop_rule is not null then v.drop_rule
    when v.is_valid
     and v.iso_code <> first_value(v.iso_code) over (
           partition by v.is_valid, v.name order by v.source_key)
      then 'Another website Language of the same name has a different ISO code'
  end as drop_rule,
  case when v.drop_rule is null then v.constraint_reason end as reject_reason
from valid v;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'website.languages', source_key::text, drop_rule, source_row
  from website_language_candidate
 where drop_rule is not null
 order by source_key;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'website.languages', source_key::text, reject_reason, source_row
  from website_language_candidate
 where reject_reason is not null
 order by source_key;

update public.language l
   set iso_639_1_code = c.iso_code
  from website_language_candidate c
 where c.name = lower(pg_temp.clean_text(l.description))
   and c.drop_rule is null
   and c.reject_reason is null;

create temp table website_country_candidate on commit drop as
with cleaned as (
  select
    s.id as source_key,
    lower(pg_temp.clean_text(s.country)) as name,
    upper(pg_temp.clean_text(s.iso3166_1)) as iso_code,
    to_jsonb(s) as source_row
  from website.nationalities s
),
judged as (
  select
    c.*,
    case
      when not exists (
             select 1 from public.country x where lower(pg_temp.clean_text(x.description)) = c.name)
        then 'No Country of that name'
      when c.iso_code is null then 'No ISO code'
    end as drop_rule,
    -- The constraint of public.country.iso_3166_1_code.
    case when c.iso_code !~ '^[A-Z]{2}$' then 'ISO 3166-1 code is not two letters' end
      as constraint_reason
  from cleaned c
),
valid as (
  select
    j.*,
    j.drop_rule is null and j.constraint_reason is null as is_valid
  from judged j
)
select
  v.source_key,
  v.name,
  v.iso_code,
  v.source_row,
  case
    when v.drop_rule is not null then v.drop_rule
    when v.is_valid
     and v.iso_code <> first_value(v.iso_code) over (
           partition by v.is_valid, v.name order by v.source_key)
      then 'Another website Country of the same name has a different ISO code'
  end as drop_rule,
  case when v.drop_rule is null then v.constraint_reason end as reject_reason
from valid v;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'website.nationalities', source_key::text, drop_rule, source_row
  from website_country_candidate
 where drop_rule is not null
 order by source_key;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'website.nationalities', source_key::text, reject_reason, source_row
  from website_country_candidate
 where reject_reason is not null
 order by source_key;

update public.country x
   set iso_3166_1_code = c.iso_code
  from website_country_candidate c
 where c.name = lower(pg_temp.clean_text(x.description))
   and c.drop_rule is null
   and c.reject_reason is null;
