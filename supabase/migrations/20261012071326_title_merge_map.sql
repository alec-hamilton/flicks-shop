-- The ninth slice of the clean catalogue: the Title merge map. A reviewer can say one Title
-- duplicates another, and the transform merges it into that one on every run. The map records
-- each merge, so the website can redirect the old Title's links later.

create table public.title_merge (
  old_title_number integer primary key,
  -- Chains of merges resolve to the last Title, so this is always a Title in the catalogue.
  surviving_title_number integer not null references public.title (title_number),
  constraint title_merge_old_title_number_is_positive check (old_title_number > 0),
  constraint title_merge_is_into_another_title check (old_title_number <> surviving_title_number)
);

comment on table public.title_merge is
  'Each Title merged into another as its duplicate: its old Title number, no longer a Title, and '
  'the Title number of the Title that survives it.';
comment on column public.title_merge.old_title_number is
  'The merged Title''s number, which Copy labels and old links may still carry.';

-- Not public: no policy, no grant.
alter table public.title_merge enable row level security;
