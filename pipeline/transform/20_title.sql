-- Title: legacy.title -> public.title. Every Title keeps its Title number.
--
-- Junk Titles are test rows: Title number 0, a blank name, or a name on the junk-name list
-- (overrides/junk-title-names.csv). One with no Copies is dropped by rule, and the Release
-- step drops its Releases with it. One with Copies is never dropped automatically, in case
-- they are real: it goes on the "Junk-looking Titles with Copies" review list, kept by default.
--
-- Overrides apply in a fixed order (overrides/README.md), and this step holds the first two
-- slots: Title merges, when they come, apply ahead of the junk and keep decisions here.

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

-- Each legacy Title, cleaned, with why it looks like junk if it does.
create temp table title_judged on commit drop as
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
  coalesce(n.copies, 0) as copies,
  coalesce(n.copies_not_retired, 0) as copies_not_retired,
  n.copy_labels
from cleaned c
left join (
  select
    title_number,
    count(*) as copies,
    count(*) filter (where copy_state_code <> 'retired') as copies_not_retired,
    string_agg(label, ' ' order by label collate "C") as copy_labels
  from title_copy
  group by title_number
) n using (title_number);

-- Junk and keep decisions (overrides/junk-looking-titles-with-copies.csv), with what is
-- wrong with each, if anything. An invalid decision is recorded and fails the run; it decides
-- nothing.
create temp table junk_title_decision on commit drop as
select
  d.*,
  case
    when j.title_number is null then format('Title %s does not exist', d.title_number)
    -- Keep is the default, so a Keep for a Title no longer on the list does no harm.
    when d.decision = 'Drop' and (j.looks_like_junk_because is null or j.copies = 0)
      then format(
        'Title %s is not on the list of junk-looking Titles with Copies', d.title_number)
    -- The hard checks need every Copy that isn't Retired.
    when d.decision = 'Drop' and j.copies_not_retired > 0
      then format(
        'Title %s has Copies that aren''t Retired (%s), so it can''t be dropped',
        d.title_number,
        (select string_agg(c.label, ', ' order by c.label collate "C")
           from title_copy c
          where c.title_number = d.title_number and c.copy_state_code <> 'retired'))
  end as problem
from override_junk_title_decision d
left join lateral (
  select * from title_judged x where x.title_number = d.title_number limit 1
) j on true;

insert into pipeline.invalid_override (file, row_in_file, problem)
select file, row_in_file, problem
  from junk_title_decision
 where problem is not null
 order by file, row_in_file;

create temp table title_candidate on commit drop as
with outcome as (
  select
    j.*,
    case
      when j.looks_like_junk_because is null then null
      when j.copies = 0 then 'Junk Title with no Copies'
      when j.title_number in (
             select title_number from junk_title_decision
              where decision = 'Drop' and problem is null)
        then 'Junk Title dropped by a reviewer'
    end as drop_rule
  from title_judged j
)
select
  o.*,
  -- The first constraint of public.title the row breaks, if any.
  case
    when o.drop_rule is not null then null
    when o.title_number <= 0 then 'Title number is not positive'
    when o.name is null then 'Title has no name'
    when o.certification_code is not null
         and not exists (select 1 from public.certification x where x.code = o.certification_code)
      then 'Certification code is not a Certification'
    when o.year_made not between 1880 and 2100 then 'Year made is out of range'
    when o.rating not between 1 and 5 then 'Rating is outside 1 to 5'
  end as reject_reason
from outcome o;

insert into pipeline.review_list_row (list, facts, default_decision)
select
  'junk-looking-titles-with-copies',
  jsonb_build_object(
    'Title number', title_number,
    'Name', name,
    'Second title', second_title,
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
  title_number, name, second_title, sort_title, description, keywords,
  certification_code, year_made, rating, last_shown_on_tv
)
select
  title_number, name, second_title, sort_title, description, keywords,
  certification_code, year_made, rating, last_shown_on_tv
from title_candidate
where drop_rule is null and reject_reason is null
order by title_number
on conflict (title_number) do nothing;
