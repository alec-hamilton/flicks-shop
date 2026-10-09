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
    s.titleid as title_number,
    pg_temp.clean_code(s.formatid) as format_code,
    pg_temp.pence(pg_temp.clean_number(s.rental)) as rental_price_pence,
    pg_temp.pence(pg_temp.clean_number(s.overdue)) as overdue_rate_pence,
    -- The old system lends for 2 days when a Release has no loan period of its own.
    coalesce(pg_temp.clean_number(s.defaultrentalperiod), 2) as loan_period_days,
    pg_temp.clean_number(s.runningtime) as running_time_minutes,
    to_jsonb(s) as source_row
  from legacy.release s
),
checked as (
  select
    c.*,
    -- The first constraint of public.release the row breaks, if any.
    case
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
)
select
  k.*,
  -- A Title has one Release per Format. Where legacy has more, the Releases that are otherwise
  -- fine collapse into the lowest-numbered one. Their Copies move onto it with the Copy step.
  case
    when k.reject_reason is null
     and k.id > min(k.id) filter (where k.reject_reason is null)
                 over (partition by k.title_number, k.format_code)
      then 'Duplicate Release of the same Title and Format'
  end as drop_rule
from checked k;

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
            where r.format_code = f.code and r.reject_reason is null)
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
