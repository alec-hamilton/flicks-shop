-- A Title Staff add in the admin records when, so the next Title number suggested can follow the
-- newest of them. An imported Title has none: the transform leaves it null.

alter table public.title add column added_at timestamptz;

comment on column public.title.added_at is
  'When Staff added the Title in the admin. Null for a Title imported from the old system.';
comment on column public.title.sort_title is
  'Its name as lists sort it, with a leading article moved to the end: The Third Man sorts as '
  'Third Man, The. The admin works it out from the name each time Staff save a Title.';
