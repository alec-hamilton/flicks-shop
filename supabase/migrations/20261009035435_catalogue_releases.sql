-- The second slice of the clean catalogue: Releases and their Formats.

create table public.format (
  code text primary key,
  description text,
  constraint format_code_is_normalised check (code = upper(btrim(code)) and code <> '')
);

comment on table public.format is
  'A format a Release comes on (DVD, Blu-ray, VHS...), keyed by its legacy code trimmed and uppercased.';

create table public.release (
  id integer primary key,
  title_number integer not null references public.title (title_number),
  format_code text not null references public.format (code),
  -- Legacy 0 and -1 mean none and become null, here and for the overdue rate and running time.
  rental_price_pence integer,
  overdue_rate_pence integer,
  -- Where legacy has none, the old system's 2 days.
  loan_period_days integer not null,
  running_time_minutes integer,
  constraint release_is_one_per_title_and_format unique (title_number, format_code),
  constraint release_rental_price_is_positive check (rental_price_pence > 0),
  constraint release_overdue_rate_is_positive check (overdue_rate_pence > 0),
  constraint release_loan_period_is_positive check (loan_period_days > 0),
  constraint release_running_time_is_positive check (running_time_minutes > 0)
);

comment on table public.release is
  'A Title on one format, with its own rental terms. A Title has at most one Release per format.';
comment on column public.release.id is 'The legacy ReleaseID, unchanged.';
comment on column public.release.rental_price_pence is 'The price of one Rental.';
comment on column public.release.overdue_rate_pence is
  'What each day a Copy is overdue costs.';
comment on column public.release.loan_period_days is
  'How long a Rental lasts before it is overdue.';

-- Public read-only.
alter table public.format enable row level security;
alter table public.release enable row level security;

create policy "Formats are public" on public.format
  for select to anon, authenticated using (true);
create policy "Releases are public" on public.release
  for select to anon, authenticated using (true);

grant select on public.format, public.release to anon, authenticated;
