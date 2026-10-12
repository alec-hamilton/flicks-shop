-- Category: legacy.category -> public.category, with the adult flags from legacy.setting, and
-- placeholders for the codes Titles use that legacy has no Category for. Then the Categories of
-- each Title.
--
-- Placeholder decisions (overrides/placeholder-lookups.csv) name lookups, which no other
-- decision depends on, so their slot in the override order doesn't matter.

-- legacy.setting holds only the Setting listing the adult category codes, comma-separated
-- (SC and TC in the October 2026 backup). Codes are normalised as Category codes are.
create temp table adult_category_code on commit drop as
select distinct pg_temp.clean_code(code) as code
  from legacy.setting s
 cross join unnest(string_to_array(s.value, ',')) code
 where pg_temp.clean_code(code) is not null;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.setting', s.id, 'The adult category list sets Categories'' adult flags',
       to_jsonb(s)
  from legacy.setting s
 order by s.id collate "C";

-- Codes are trimmed and uppercased. Legacy codes that only differed by case or trailing spaces
-- (one row in SQL Server's eyes) collapse into one Category. The row whose code was already
-- normalised is kept; otherwise the first by raw code.
create temp table category_candidate on commit drop as
select
  s.categoryid as source_key,
  pg_temp.clean_code(s.categoryid) as code,
  pg_temp.clean_text(s.description) as description,
  -- The old site's browse list shows the Categories with Display 1.
  coalesce(s.display = 1, false) as shown_in_browse,
  -- The old system only counts a flag that is set.
  coalesce(s.stafffave, false) as staff_favourite,
  row_number() over (
    partition by pg_temp.clean_code(s.categoryid)
    order by s.categoryid = pg_temp.clean_code(s.categoryid) desc,
             s.categoryid collate "C",
             s.description collate "C"
  ) as rank,
  to_jsonb(s) as source_row
from legacy.category s;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.category', source_key, 'Category code is blank or a placeholder', source_row
  from category_candidate
 where code is null
 order by source_key collate "C", rank;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.category', source_key,
       'Duplicate Category code once trimmed and uppercased', source_row
  from category_candidate
 where code is not null and rank > 1
 order by code, rank;

insert into public.category (
  code, description, shown_in_browse, staff_favourite, adult, placeholder
)
select
  code, description, shown_in_browse, staff_favourite,
  code in (select code from adult_category_code), false
from category_candidate
where code is not null and rank = 1
order by code;

select pg_temp.list_case_and_spacing_collisions(
  'Category', 'category_candidate', 'public.category');

-- Placeholder Categories: one for each code a link uses that legacy has no Category for (63 in
-- the October 2026 backup), whatever the link's Title, so every link's code resolves. Each is
-- flagged and kept out of browse, and is adult if the adult category list names it. Its
-- description is the one the legacy category backup holds for its code, if any: the row whose
-- code was already normalised, otherwise the first by raw code. A placeholder decision names it
-- instead.

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.category_poo', s.categoryid,
       'The category backup only recovers placeholder Categories'' descriptions', to_jsonb(s)
  from legacy.category_poo s
 order by s.categoryid collate "C", s.description collate "C";

create temp table placeholder_category on commit drop as
select distinct on (l.code)
  l.code,
  b.description as recovered_description
from (
  select distinct pg_temp.clean_code(s.categoryid) as code from legacy.titlecategory s
) l
left join (
  select
    pg_temp.clean_code(s.categoryid) as code,
    pg_temp.clean_text(s.description) as description,
    s.categoryid = pg_temp.clean_code(s.categoryid) as normalised,
    s.categoryid as raw_code
  from legacy.category_poo s
  where pg_temp.clean_text(s.description) is not null
) b using (code)
where l.code is not null
  and not exists (select 1 from public.category c where c.code = l.code)
order by l.code, b.normalised desc, b.raw_code collate "C", b.description collate "C";

-- Placeholder decisions, with what is wrong with each, if anything. An invalid decision is
-- recorded and fails the run; it decides nothing.
create temp table placeholder_category_decision on commit drop as
select
  d.*,
  case
    when not exists (select 1 from placeholder_category p where p.code = d.code)
      then format('Category code "%s" is not a placeholder Category', d.code)
  end as problem
from override_placeholder_decision d
where d.lookup = 'Category';

insert into pipeline.invalid_override (file, row_in_file, problem)
select file, row_in_file, problem
  from placeholder_category_decision
 where problem is not null
 order by file, row_in_file;

-- Valid rows deciding the same Category agree, so each takes one name.
insert into public.category (
  code, description, shown_in_browse, staff_favourite, adult, placeholder
)
select
  p.code, coalesce(d.name, p.recovered_description), false, false,
  p.code in (select code from adult_category_code), true
from placeholder_category p
left join (
  select distinct code, name from placeholder_category_decision where problem is null
) d using (code)
order by p.code;

-- Title Category: legacy.titlecategory -> public.title_category.
--
-- Each link names its Category by code, normalised as Category codes are, so links that only
-- matched because SQL Server ignores case and trailing spaces still resolve. A Title keeps its
-- Categories in the order the old system listed them: by rank, the unranked first as SQL Server
-- sorts them, then by legacy row ID, the order they were added in. A surviving Title keeps its
-- own Categories first, in that order, then each Title merged into it adds its others in turn.

create temp table category_link_candidate on commit drop as
with cleaned as (
  select
    s.id as source_key,
    s.titleid as legacy_title_number,
    -- A merged Title's Categories are its survivor's.
    coalesce(m.surviving_title_number, s.titleid) as title_number,
    pg_temp.clean_code(s.categoryid) as category_code,
    s.categoryrank as category_rank,
    to_jsonb(s) as source_row
  from legacy.titlecategory s
  left join public.title_merge m on m.old_title_number = s.titleid
),
checked as (
  select
    c.*,
    case when junk.title_number is not null then 'Category link of a dropped junk Title' end
      as title_drop_rule,
    -- The first constraint of public.title_category the row breaks, if any.
    case
      when junk.title_number is not null then null
      when c.title_number is null then 'Category link has no Title'
      when not exists (select 1 from public.title t where t.title_number = c.title_number)
        then 'Title number is not a Title'
      when c.category_code is null then 'Category link has no Category'
    end as reject_reason
  from cleaned c
  left join (
    select distinct title_number from title_candidate where drop_rule is not null
  ) junk on junk.title_number = c.title_number
),
deduplicated as (
  select
    k.*,
    case
      when k.title_drop_rule is not null then k.title_drop_rule
      -- A Title is in each Category once, however many links legacy has: at the first one's
      -- place in its order.
      when k.reject_reason is null
       and row_number() over (
             partition by k.title_drop_rule is null and k.reject_reason is null,
                          k.title_number, k.category_code
             order by k.legacy_title_number <> k.title_number, k.legacy_title_number,
                      k.category_rank nulls first, k.source_key
           ) > 1
        then 'Duplicate Category of the same Title'
    end as drop_rule
  from checked k
)
select
  d.*,
  -- Its place in the Title's order, among the links written.
  row_number() over (
    partition by d.drop_rule is null and d.reject_reason is null, d.title_number
    order by d.legacy_title_number <> d.title_number, d.legacy_title_number,
             d.category_rank nulls first, d.source_key
  ) as position
from deduplicated d;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.titlecategory', source_key::text, reject_reason, source_row
  from category_link_candidate
 where reject_reason is not null
 order by source_key;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.titlecategory', source_key::text, drop_rule, source_row
  from category_link_candidate
 where drop_rule is not null
 order by source_key;

insert into public.title_category (title_number, category_code, position)
select title_number, category_code, position
  from category_link_candidate
 where drop_rule is null and reject_reason is null
 order by title_number, position;

-- The "Placeholder lookups" review list, for the developer: each placeholder Category, with the
-- name it has without a decision as the default, and its Titles, the most rented first, to help
-- name it.
insert into pipeline.review_list_row (list, facts, default_decision)
select
  'placeholder-lookups',
  jsonb_build_object(
    'Lookup', 'Category',
    'Code', p.code,
    'Name from', case when p.recovered_description is not null then 'Category backup' end,
    'Titles', (select count(*) from public.title_category l where l.category_code = p.code),
    'Example Titles', (
      select string_agg(format('%s %s', e.title_number, e.name), '; '
                        order by e.all_time_rental_count desc, e.title_number)
        from (
          select t.title_number, t.name, t.all_time_rental_count
            from public.title_category l
            join public.title t using (title_number)
           where l.category_code = p.code
           order by t.all_time_rental_count desc, t.title_number
           limit 5
        ) e)
  ),
  coalesce(p.recovered_description, '')
from placeholder_category p
order by p.code collate "C";
