-- Category: legacy.category -> public.category, with the adult flags from legacy.setting. Then
-- the Categories of each Title.

-- legacy.setting holds only the Setting listing the adult category codes, comma-separated
-- (SC and TC in the October 2026 backup). Codes are normalised as Category codes are. A deleted
-- Category's code, such as TC, sets nothing.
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
--
-- Every Category has a name, and no two share one, compared as the database compares them
-- (category_name_is_unique): ignoring case, with runs of spaces collapsed. A legacy Category
-- that breaks either rule is rejected, with every other Category sharing its name, which fails
-- the run naming them (pipeline/reconciliation.ts) rather than at commit.
create temp table category_candidate on commit drop as
with cleaned as (
  select
    s.categoryid as source_key,
    pg_temp.clean_code(s.categoryid) as code,
    pg_temp.clean_text(s.description) as description,
    lower(regexp_replace(pg_temp.clean_text(s.description), ' +', ' ', 'g')) as name_key,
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
  from legacy.category s
)
select
  c.*,
  case
    when c.code is null or c.rank > 1 then null
    when c.description is null then 'Category has no name'
    when count(*) filter (where c.code is not null and c.rank = 1)
           over (partition by c.name_key) > 1
      then 'Category name is another Category''s, ignoring case and spacing'
  end as name_problem
from cleaned c;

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

-- Those with no name first, then those sharing each name together.
insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.category', source_key, name_problem, source_row
  from category_candidate
 where name_problem is not null
 order by name_key nulls first, code collate "C";

-- Each Category is numbered in the order of its code, so rerunning the same backup gives it the
-- same number. Its code goes only into the bookkeeping, which translates the links below.
create temp table category_written on commit drop as
select row_number() over (order by code collate "C")::integer as id, c.*
  from category_candidate c
 where code is not null and rank = 1 and name_problem is null;

insert into public.category (id, description, shown_in_browse, staff_favourite, adult)
select
  id, description, shown_in_browse, staff_favourite,
  code in (select code from adult_category_code)
from category_written
order by id;

insert into pipeline.category_old_code (category_id, old_code)
select id, code
  from category_written
 order by id;

-- Categories added after cutover are numbered after every imported one. Marked as used up to the
-- highest, so load copies it to the target too.
select setval(pg_get_serial_sequence('public.category', 'id'), max(id))
  from public.category
having max(id) is not null;

select pg_temp.list_case_and_spacing_collisions(
  'Category', 'category_candidate', 'category_written');

-- Title Category: legacy.titlecategory -> public.title_category.
--
-- Each link names its Category by its old code, normalised as Category codes are, so links that
-- only matched because SQL Server ignores case and trailing spaces still resolve, and translated
-- through the bookkeeping. Legacy didn't tie a link to its Category, so deleting a Category left
-- its links behind, which the old system never showed. A link whose code no legacy Category has
-- is dropped, whatever its Title (ADR-0010). One to a Category rejected for its name is rejected
-- with it.
--
-- A Title keeps its Categories in the order the old system listed them: by rank, the unranked
-- first as SQL Server sorts them, then by legacy row ID, the order they were added in. A
-- surviving Title keeps its own Categories first, in that order, then each Title merged into it
-- adds its others in turn.

create temp table category_link_candidate on commit drop as
with cleaned as (
  select
    s.id as source_key,
    s.titleid as legacy_title_number,
    -- A merged Title's Categories are its survivor's.
    coalesce(m.surviving_title_number, s.titleid) as title_number,
    pg_temp.clean_code(s.categoryid) as old_code,
    o.category_id,
    -- A code no legacy Category has is a deleted Category's.
    pg_temp.clean_code(s.categoryid) is not null and o.category_id is null
      and rejected.code is null as to_deleted_category,
    s.categoryrank as category_rank,
    to_jsonb(s) as source_row
  from legacy.titlecategory s
  left join public.title_merge m on m.old_title_number = s.titleid
  left join pipeline.category_old_code o on o.old_code = pg_temp.clean_code(s.categoryid)
  left join (
    select code from category_candidate where name_problem is not null
  ) rejected on rejected.code = pg_temp.clean_code(s.categoryid)
),
checked as (
  select
    c.*,
    case
      when c.to_deleted_category then 'Category link to a deleted Category'
      when junk.title_number is not null then 'Category link of a dropped junk Title'
    end as link_drop_rule,
    -- The first constraint of public.title_category the row breaks, if any.
    case
      when c.to_deleted_category or junk.title_number is not null then null
      when c.title_number is null then 'Category link has no Title'
      when not exists (select 1 from public.title t where t.title_number = c.title_number)
        then 'Title number is not a Title'
      when c.old_code is null then 'Category link has no Category'
      when c.category_id is null then 'Category was rejected'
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
      when k.link_drop_rule is not null then k.link_drop_rule
      -- A Title is in each Category once, however many links legacy has: at the first one's
      -- place in its order.
      when k.reject_reason is null
       and row_number() over (
             partition by k.link_drop_rule is null and k.reject_reason is null,
                          k.title_number, k.category_id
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

insert into public.title_category (title_number, category_id, position)
select title_number, category_id, position
  from category_link_candidate
 where drop_rule is null and reject_reason is null
 order by title_number, position;
