-- The first slice of the clean catalogue: Titles and their Certifications, plus the
-- pipeline's bookkeeping schema. The transform rebuilds every table here on each run.

-- Closed by default. Supabase grants the API roles everything on new tables, sequences and
-- functions in public. Revoke that, so a table is only reachable once a migration grants
-- access to it explicitly.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated, service_role;

create table public.certification (
  code text primary key,
  description text,
  constraint certification_code_is_normalised check (code = upper(btrim(code)) and code <> '')
);

comment on table public.certification is
  'A certification a Title can carry (U, PG, 15...), keyed by its legacy code trimmed and uppercased.';

create table public.title (
  title_number integer primary key,
  name text not null,
  second_title text,
  sort_title text,
  description text,
  keywords text,
  certification_code text references public.certification (code),
  year_made smallint,
  rating smallint,
  -- The shop's local time, as legacy recorded it. Mostly midnight, sometimes the broadcast time.
  last_shown_on_tv timestamp,
  constraint title_number_is_positive check (title_number > 0),
  constraint title_name_is_not_blank check (btrim(name) <> ''),
  -- Wide enough for any real film; legacy 1900 means unknown and becomes null.
  constraint title_year_made_is_plausible check (year_made between 1880 and 2100),
  -- Legacy 0 means unrated and becomes null.
  constraint title_rating_is_one_to_five check (rating between 1 and 5)
);

comment on table public.title is
  'A film, independent of format. Keyed by its Title number, which never changes.';
comment on column public.title.title_number is
  'The shop''s permanent number for the Title, unchanged from legacy. Part of every Copy label.';
comment on column public.title.description is 'The shop''s review text.';

-- Public read-only.
alter table public.certification enable row level security;
alter table public.title enable row level security;

create policy "Certifications are public" on public.certification
  for select to anon, authenticated using (true);
create policy "Titles are public" on public.title
  for select to anon, authenticated using (true);

grant select on public.certification, public.title to anon, authenticated;

-- Pipeline bookkeeping. No API role is granted usage on this schema.
create schema pipeline;

comment on schema pipeline is
  'Pipeline bookkeeping: source rows the transform rejected or dropped. Never exposed.';

create table pipeline.rejected_row (
  id bigint generated always as identity primary key,
  source_table text not null,
  source_key text,
  reason text not null,
  source_row jsonb not null
);

comment on table pipeline.rejected_row is
  'Source rows that break a constraint of the clean schema, with the reason.';

create table pipeline.dropped_row (
  id bigint generated always as identity primary key,
  source_table text not null,
  source_key text,
  rule text not null,
  source_row jsonb not null
);

comment on table pipeline.dropped_row is
  'Source rows deliberately left out by a named transform rule.';
