-- Title: legacy.title -> public.title, with the merge map public.title_merge. Every Title in
-- the catalogue keeps its Title number.
--
-- Junk Titles are test rows: Title number 0, a blank name, or a name on the junk-name list
-- (overrides/junk-title-names.csv). One with no Copies is dropped by rule, and the Release
-- step drops its Releases with it. One with Copies is never dropped automatically, in case
-- they are real: it goes on the "Junk-looking Titles with Copies" review list, kept by default.
--
-- Titles with the same name and year made go on the "Possible duplicate Titles" review list,
-- kept apart by default. A reviewer can say one duplicates another: it is merged into that one,
-- the surviving Title. It is dropped, the later steps give the surviving Title its Releases,
-- Copies, credits, Categories, Countries, Languages and Rentals, and the merge map records it.
--
-- Overrides apply in a fixed order (overrides/README.md), and this step holds the first two
-- slots: Title merges, then the junk and keep decisions, which meet the Titles the merges leave.

-- Title numbers an old-system bug filed Releases and Copies under, though they were never
-- Titles: 0, which the bug still uses, and those on overrides/bug-title-numbers.csv. Those
-- records aren't Releases or discs the shop owns, so the Release and Copy steps drop them by
-- rule. A listed number that is a Title is invalid: dropping a real Title's Copies quietly
-- would hide the very losses the hard checks are there to catch.
insert into pipeline.invalid_override (file, row_in_file, problem)
select file, row_in_file,
       format('Title %s is a Title, so an old-system bug didn''t create it', title_number)
  from override_bug_title_number b
 where exists (select 1 from legacy.title t where t.titleid = b.title_number)
 order by file, row_in_file;

create temp table bug_title_number on commit drop as
select 0 as title_number
union
select title_number
  from override_bug_title_number b
 where not exists (select 1 from legacy.title t where t.titleid = b.title_number);

-- Each legacy Title's Copies, reached through their legacy Release.
create temp table title_copy on commit drop as
select
  r.titleid as title_number,
  upper(pg_temp.clean_text(s.itemid)) as label,
  pg_temp.copy_state_code(
    pg_temp.clean_code(s.locationid), pg_temp.clean_code(s.homeid), pg_temp.clean_code(s.statusid)
  ) as copy_state_code
from legacy.item s
join legacy.release r on r.releaseid = pg_temp.clean_number(s.releaseid)
where r.titleid not in (select title_number from bug_title_number);

-- Each legacy Title, cleaned, with why it looks like junk if it does, the first constraint of
-- public.title it breaks, if any, and whether it is in the catalogue before any decision: one that
-- looks like junk with no Copies is dropped, and one that breaks a constraint is rejected.
create temp table title_judged on commit drop as
with cleaned as (
  select
    s.titleid as title_number,
    pg_temp.clean_text(s.title1) as name,
    pg_temp.clean_text(s.title2) as alternative_title,
    pg_temp.clean_text(s.titlealpha) as sort_title,
    pg_temp.clean_text(s.description) as description,
    pg_temp.clean_text(s.keywords) as alternative_spellings,
    pg_temp.clean_code(s.certificationid) as certification_code,
    -- Legacy 1900 is a placeholder for "unknown".
    nullif(extract(year from s.yearmade)::integer, 1900) as year_made,
    -- Legacy 0 means unrated.
    pg_temp.clean_number(s.rating) as rating,
    s.lastontv as last_shown_on_tv,
    -- Its name ignoring case and spacing, which Titles that may duplicate each other share.
    lower(regexp_replace(s.title1, '\s', '', 'g')) as normalised_name,
    to_jsonb(s) as source_row
  from legacy.title s
),
judged as (
  select
    c.*,
    case
      when c.title_number = 0 then 'Title number is 0'
      when c.name is null then 'Name is blank'
      -- Ignoring case and whitespace.
      when exists (
             select 1 from override_junk_title_name n
              where lower(regexp_replace(n.name, '\s', '', 'g'))
                  = lower(regexp_replace(c.name, '\s', '', 'g')))
        then 'Name is on the junk-name list'
    end as looks_like_junk_because,
    case
      when c.title_number <= 0 then 'Title number is not positive'
      when c.name is null then 'Title has no name'
      when c.certification_code is not null
           and not exists (select 1 from public.certification x where x.code = c.certification_code)
        then 'Certification code is not a Certification'
      when c.year_made not between 1880 and 2100 then 'Year made is out of range'
      when c.rating not between 1 and 5 then 'Rating is outside 1 to 5'
    end as constraint_reason,
    c.title_number in (select title_number from title_copy) as has_copies
  from cleaned c
)
select
  j.*,
  not (j.looks_like_junk_because is not null and not j.has_copies)
    and j.constraint_reason is null as in_catalogue
from judged j;

-- The "Possible duplicate Titles" review list, for Dave or staff: the Titles in the catalogue
-- before any decision with the same name, ignoring case and spacing, and the same year made, or
-- both with none, kept apart by default. Their Formats and Copies are their own, whatever a
-- decision merges.
insert into pipeline.review_list_row (list, facts, default_decision)
select
  'possible-duplicate-titles',
  jsonb_build_object(
    'Title number', j.title_number,
    'Name', j.name,
    'Alternative title', j.alternative_title,
    'Year made', j.year_made,
    'Same name and year as', array_to_string(array_remove(g.title_numbers, j.title_number), ', '),
    'Formats', (
      select string_agg(f.code, ', ' order by f.code collate "C")
        from (
          select distinct pg_temp.clean_code(r.formatid) as code
            from legacy.release r
           where r.titleid = j.title_number
        ) f),
    'Copies not Retired', (
      select count(*) from title_copy c
       where c.title_number = j.title_number and c.copy_state_code <> 'retired')
  ),
  'Keep both'
from title_judged j
join (
  select normalised_name, year_made, array_agg(title_number order by title_number) as title_numbers
    from title_judged
   where in_catalogue
   group by normalised_name, year_made
  having count(*) > 1
) g on g.normalised_name = j.normalised_name and g.year_made is not distinct from j.year_made
where j.in_catalogue
order by j.normalised_name, j.year_made, j.title_number;

-- Title merge decisions (overrides/possible-duplicate-titles.csv), in the first slot of the
-- override order, with what is wrong with each, if anything: each keeps a Title apart from those
-- with the same name and year, or says it duplicates another. Both must be in the catalogue
-- before any decision, and the other mustn't look like junk: a junk decision could drop it. It
-- holds whether or not they are still on the list. An invalid decision is recorded and fails the
-- run; it decides nothing.
create temp table title_merge_decision on commit drop as
with cleaned as (
  select
    d.file,
    d.row_in_file,
    d.title_number,
    case when d.decision <> 'Keep both' then d.decision::integer end as duplicate_of
  from override_title_merge_decision d
)
select
  r.*,
  case
    when not exists (
           select 1 from title_judged t where t.title_number = r.title_number and t.in_catalogue)
      then format('Title %s is not in the catalogue', r.title_number)
    when r.duplicate_of is not null
     and not exists (
           select 1 from title_judged t where t.title_number = r.duplicate_of and t.in_catalogue)
      then format('Title %s is not in the catalogue', r.duplicate_of)
    when exists (
           select 1 from title_judged t
            where t.title_number = r.duplicate_of and t.looks_like_junk_because is not null)
      then format('Title %s looks like junk, so no Title can be merged into it', r.duplicate_of)
  end as problem
from cleaned r;

-- Merges that go round in a circle (1234 into 5678 into 1234) leave no Title to survive them, so
-- each of their decisions is invalid. Valid rows deciding the same Title agree, so each Title is
-- merged into one other at most.
with recursive decided_merge as (
  select distinct title_number, duplicate_of
    from title_merge_decision
   where problem is null and duplicate_of is not null
),
walk (title_number, reached, path) as (
  select title_number, duplicate_of, array[title_number, duplicate_of] from decided_merge
  union all
  select w.title_number, m.duplicate_of, w.path || m.duplicate_of
    from walk w
    join decided_merge m on m.title_number = w.reached
   -- Until it reaches a Title it has reached before.
   where array_position(w.path, w.reached) = cardinality(w.path)
)
update title_merge_decision d
   set problem = format(
         'Title %s is merged in a circle: %s', d.title_number, array_to_string(w.path, ' into '))
  from walk w
 where w.title_number = d.title_number
   and w.reached = d.title_number
   and d.problem is null;

insert into pipeline.invalid_override (file, row_in_file, problem)
select file, row_in_file, problem
  from title_merge_decision
 where problem is not null
 order by file, row_in_file;

-- Each merged Title and the Title that survives it. A chain of merges (1234 into 5678 into 9012)
-- resolves to its last Title, which survives every Title in the chain.
create temp table title_survivor on commit drop as
with recursive decided_merge as (
  select distinct title_number, duplicate_of
    from title_merge_decision
   where problem is null and duplicate_of is not null
),
walk (title_number, reached) as (
  select title_number, duplicate_of from decided_merge
  union all
  select w.title_number, m.duplicate_of
    from walk w
    join decided_merge m on m.title_number = w.reached
)
select w.title_number, w.reached as surviving_title_number
  from walk w
 where not exists (select 1 from decided_merge m where m.title_number = w.reached);

-- Each Title's Copies once the merges are made: its own and those of the Titles merged into it.
-- A merged Title has none.
create temp table title_copies_after_merges on commit drop as
select
  coalesce(m.surviving_title_number, c.title_number) as title_number,
  count(*) as copies,
  count(*) filter (where c.copy_state_code <> 'retired') as copies_not_retired,
  string_agg(c.label, ' ' order by c.label collate "C") as copy_labels
from title_copy c
left join title_survivor m using (title_number)
group by 1;

-- Junk and keep decisions (overrides/junk-looking-titles-with-copies.csv), in the second slot of
-- the override order, with what is wrong with each, if anything. An invalid decision is recorded
-- and fails the run; it decides nothing.
create temp table junk_title_decision on commit drop as
select
  d.*,
  case
    when m.surviving_title_number is not null
      then format('Title %s is merged into Title %s', d.title_number, m.surviving_title_number)
    when j.title_number is null then format('Title %s does not exist', d.title_number)
    -- Keep is the default, so a Keep for a Title no longer on the list does no harm.
    when d.decision = 'Drop' and (j.looks_like_junk_because is null or n.copies is null)
      then format(
        'Title %s is not on the list of junk-looking Titles with Copies', d.title_number)
    -- The hard checks need every Copy that isn't Retired.
    when d.decision = 'Drop' and n.copies_not_retired > 0
      then format(
        'Title %s has Copies that aren''t Retired (%s), so it can''t be dropped',
        d.title_number,
        (select string_agg(c.label, ', ' order by c.label collate "C")
           from title_copy c
           left join title_survivor x using (title_number)
          where coalesce(x.surviving_title_number, c.title_number) = d.title_number
            and c.copy_state_code <> 'retired'))
  end as problem
from override_junk_title_decision d
left join lateral (
  select * from title_judged x where x.title_number = d.title_number limit 1
) j on true
left join title_copies_after_merges n on n.title_number = d.title_number
left join title_survivor m on m.title_number = d.title_number;

insert into pipeline.invalid_override (file, row_in_file, problem)
select file, row_in_file, problem
  from junk_title_decision
 where problem is not null
 order by file, row_in_file;

create temp table title_candidate on commit drop as
with outcome as (
  select
    j.*,
    coalesce(n.copies, 0) as copies,
    coalesce(n.copies_not_retired, 0) as copies_not_retired,
    n.copy_labels,
    case
      when m.surviving_title_number is not null then 'Duplicate Title merged by a reviewer'
      when j.looks_like_junk_because is null then null
      when n.copies is null then 'Junk Title with no Copies'
      when j.title_number in (
             select title_number from junk_title_decision
              where decision = 'Drop' and problem is null)
        then 'Junk Title dropped by a reviewer'
    end as drop_rule
  from title_judged j
  left join title_copies_after_merges n using (title_number)
  left join title_survivor m using (title_number)
)
select
  o.*,
  case when o.drop_rule is null then o.constraint_reason end as reject_reason
from outcome o;

insert into pipeline.review_list_row (list, facts, default_decision)
select
  'junk-looking-titles-with-copies',
  jsonb_build_object(
    'Title number', title_number,
    'Name', name,
    'Alternative title', alternative_title,
    'Looks like junk because', looks_like_junk_because,
    'Copies', copies,
    'Copies not Retired', copies_not_retired,
    'Copy labels', copy_labels
  ),
  'Keep'
from title_candidate
where looks_like_junk_because is not null and copies > 0
order by title_number;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.title', title_number::text, drop_rule, source_row
  from title_candidate
 where drop_rule is not null
 order by title_number;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.title', title_number::text, reject_reason, source_row
  from title_candidate
 where reject_reason is not null
 order by title_number;

-- The legacy primary key rules out a repeated Title number, so there is no rule for one. If
-- it ever happens, the extra row is left out here and fails reconciliation as unaccounted for.
insert into public.title (
  title_number, name, alternative_title, sort_title, description, alternative_spellings,
  certification_code, year_made, rating, last_shown_on_tv
)
select
  title_number, name, alternative_title, sort_title, description, alternative_spellings,
  certification_code, year_made, rating, last_shown_on_tv
from title_candidate
where drop_rule is null and reject_reason is null
order by title_number
on conflict (title_number) do nothing;

-- A merged Title's survivor is in the catalogue: it was before any decision, and doesn't look like
-- junk, so no junk decision drops it.
insert into public.title_merge (old_title_number, surviving_title_number)
select title_number, surviving_title_number
  from title_survivor
 order by title_number;
