-- A Title's running time, its own rather than its Releases' (ADR-0016). Staff set it on the Title
-- form, where the TMDB lookup fills it in or offers TMDB's, and both sites show it once per Title.
--
-- Each Title starts from its Releases' running times, as the old system kept one per Release: its
-- Blu-ray's, as the cinemas screen from Blu-ray whenever they can, else its DVD's, else the longest
-- of its other Releases', skipping those with none. A Title with no Release that has one starts
-- with none. The pipeline doesn't fill it, as it is deleted at the end of November 2026 and
-- production is never loaded again: production gets its running times here. The Releases' own
-- running times stay until the pipeline, which fills them, is deleted, and nothing reads them
-- meanwhile.

alter table public.title
  add column running_time_minutes integer,
  add constraint title_running_time_is_positive check (running_time_minutes > 0);

comment on column public.title.running_time_minutes is 'How long it runs, in minutes.';

update public.title
set running_time_minutes = started.minutes
from (
  select
    title_number,
    coalesce(
      max(running_time_minutes) filter (where format_code = 'BR'),
      max(running_time_minutes) filter (where format_code = 'DVD'),
      max(running_time_minutes)
    ) as minutes
  from public.release
  where running_time_minutes is not null
  group by title_number
) as started
where started.title_number = title.title_number;
