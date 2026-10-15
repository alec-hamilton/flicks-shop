-- Format and Release: legacy.format -> public.format, legacy.release -> public.release.
-- One step, because whether a Format survives depends on its Releases.

-- Codes are trimmed and uppercased. Legacy codes that only differed by case or trailing spaces
-- (one row in SQL Server's eyes) collapse into one Format. The row whose code was already
-- normalised is kept; otherwise the first by raw code.
create temp table format_candidate on commit drop as
select
  s.formatid as source_key,
  pg_temp.clean_code(s.formatid) as code,
  pg_temp.clean_text(s.description) as description,
  row_number() over (
    partition by pg_temp.clean_code(s.formatid)
    order by s.formatid = pg_temp.clean_code(s.formatid) desc,
             s.formatid collate "C",
             s.description collate "C"
  ) as rank,
  to_jsonb(s) as source_row
from legacy.format s;

create temp table release_candidate on commit drop as
with cleaned as (
  select
    s.releaseid as id,
    s.titleid as legacy_title_number,
    -- A merged Title's Releases are its survivor's.
    coalesce(m.surviving_title_number, s.titleid) as title_number,
    pg_temp.clean_code(s.formatid) as format_code,
    pg_temp.pence(pg_temp.clean_number(s.rental)) as rental_price_pence,
    pg_temp.pence(pg_temp.clean_number(s.overdue)) as overdue_rate_pence,
    -- The old system lends for 2 days when a Release has no loan period of its own.
    coalesce(pg_temp.clean_number(s.defaultrentalperiod), 2) as loan_period_days,
    pg_temp.clean_number(s.runningtime) as running_time_minutes,
    coalesce(s.titleid in (select title_number from bug_title_number), false)
      as created_by_bug,
    -- Its Title was dropped as junk, so it goes too. A survivor never is.
    coalesce(
      coalesce(m.surviving_title_number, s.titleid) in (
        select title_number from title_candidate where drop_rule is not null),
      false
    ) as of_dropped_junk_title,
    to_jsonb(s) as source_row
  from legacy.release s
  left join public.title_merge m on m.old_title_number = s.titleid
),
checked as (
  select
    c.*,
    -- The first constraint of public.release the row breaks, if any.
    case
      when c.created_by_bug or c.of_dropped_junk_title then null
      when not exists (select 1 from public.title t where t.title_number = c.title_number)
        then 'Title number is not a Title'
      when c.format_code is null then 'Release has no Format'
      when not exists (select 1 from format_candidate f where f.code = c.format_code)
        then 'Format code is not a Format'
      when c.rental_price_pence <= 0 then 'Rental price is not positive'
      when c.overdue_rate_pence <= 0 then 'Overdue rate is not positive'
      when c.loan_period_days <= 0 then 'Loan period is not positive'
      when c.running_time_minutes <= 0 then 'Running time is not positive'
    end as reject_reason
  from cleaned c
),
kept as (
  select
    c.*,
    -- A Title has one Release per Format. Where legacy has more, or a merge brings more
    -- together, the Releases that are otherwise fine collapse into one: the surviving Title's
    -- own, then the lowest-numbered. Their Copies move onto it with the Copy step.
    first_value(c.id) over same_title_and_format as kept_release_id,
    first_value(c.legacy_title_number) over same_title_and_format as kept_release_title_number
  from checked c
  window same_title_and_format as (
    partition by c.reject_reason is null, c.title_number, c.format_code
    order by c.legacy_title_number <> c.title_number, c.id
  )
)
select
  k.*,
  case
    when k.created_by_bug then 'Release created by an old-system bug'
    when k.of_dropped_junk_title then 'Release of a dropped junk Title'
    when k.reject_reason is not null or k.id = k.kept_release_id then null
    -- Its Title in legacy is the kept Release's.
    when k.legacy_title_number = k.kept_release_title_number
      then 'Duplicate Release of the same Title and Format'
    else 'Release of a merged Title in a Format the surviving Title has'
  end as drop_rule
from kept k;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.format', source_key, 'Format code is blank or a placeholder', source_row
  from format_candidate
 where code is null
 order by source_key collate "C", rank;

-- A Format survives only if a Release in the catalogue is on it.
create temp table format_outcome on commit drop as
select
  f.*,
  case
    when f.rank > 1 then 'Duplicate Format code once trimmed and uppercased'
    when not exists (
           select 1 from release_candidate r
            where r.format_code = f.code
              and r.reject_reason is null
              and not r.created_by_bug
              and not r.of_dropped_junk_title)
      then 'Format has no Releases'
  end as drop_rule
from format_candidate f
where f.code is not null;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.format', source_key, drop_rule, source_row
  from format_outcome
 where drop_rule is not null
 order by code, rank;

insert into public.format (code, description)
select code, description
  from format_outcome
 where drop_rule is null;

select pg_temp.list_case_and_spacing_collisions('Format', 'format_candidate', 'public.format');

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.release', id::text, reject_reason, source_row
  from release_candidate
 where reject_reason is not null
 order by id;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.release', id::text, drop_rule, source_row
  from release_candidate
 where drop_rule is not null
 order by id;

-- The legacy primary key rules out a repeated ReleaseID, so there is no rule for one. If it
-- ever happens, the extra row is left out here and fails reconciliation as unaccounted for.
insert into public.release (
  id, title_number, format_code, rental_price_pence, overdue_rate_pence, loan_period_days,
  running_time_minutes
)
select
  id, title_number, format_code, rental_price_pence, overdue_rate_pence, loan_period_days,
  running_time_minutes
from release_candidate
where reject_reason is null and drop_rule is null
order by id
on conflict (id) do nothing;

-- Releases added after cutover are numbered after every legacy one, written or not, so none takes
-- a legacy ReleaseID. Marked as used up to the highest, so load copies it to the target too.
select setval(pg_get_serial_sequence('public.release', 'id'), max(releaseid))
  from legacy.release
having max(releaseid) is not null;
