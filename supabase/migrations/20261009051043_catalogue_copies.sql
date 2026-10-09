-- The third slice of the clean catalogue: Copies, with their Copy states and Locations.

create table public.copy_state (
  code text primary key,
  description text not null
);

comment on table public.copy_state is
  'The condition of a Copy: in stock, damaged, missing, stolen or retired.';

-- Provisional: whether Location is worth tracking is still to be confirmed. If it isn't, this
-- table and public.copy.location_code go, and nothing else depends on them.
create table public.location (
  code text primary key,
  description text,
  constraint location_code_is_normalised check (code = upper(btrim(code)) and code <> '')
);

comment on table public.location is
  'A place a Copy lives: the main store, storage or a partner venue. Keyed by its legacy code '
  'trimmed and uppercased. Temporary drawers and problem codes are never Locations.';

create table public.copy (
  -- Separate from the label, so a relabelled disc keeps its history.
  id integer generated always as identity primary key,
  label text not null,
  release_id integer not null references public.release (id),
  copy_state_code text not null references public.copy_state (code),
  location_code text references public.location (code),
  bought_date date,
  -- Legacy 0 and -1 mean none and become null.
  bought_price_pence integer,
  supplier_invoice_reference text,
  screen_ratio numeric(5, 2),
  for_rent boolean not null,
  for_sale boolean not null,
  hidden_from_public boolean not null,
  -- Stored uppercased, so unique on the label is unique ignoring case.
  constraint copy_label_is_normalised check (label = upper(btrim(label)) and label <> ''),
  constraint copy_label_is_unique unique (label),
  constraint copy_bought_price_is_positive check (bought_price_pence > 0),
  constraint copy_screen_ratio_is_positive check (screen_ratio > 0)
);

comment on table public.copy is
  'One physical disc or tape of a Release that the shop owns. Its Title is reached through its '
  'Release, never read from its label.';
comment on column public.copy.label is
  'The Copy label handwritten on the disc, e.g. 1234-XA, trimmed and uppercased.';
comment on column public.copy.location_code is
  'Where the Copy lives: the Location its legacy home code names, or failing that its legacy '
  'current location code.';
comment on column public.copy.hidden_from_public is
  'Kept off the public catalogue. Legacy Timecode.';

-- Copy states and Locations are public read-only. Copies are not public: no policy, no grant.
alter table public.copy_state enable row level security;
alter table public.location enable row level security;
alter table public.copy enable row level security;

create policy "Copy states are public" on public.copy_state
  for select to anon, authenticated using (true);
create policy "Locations are public" on public.location
  for select to anon, authenticated using (true);

grant select on public.copy_state, public.location to anon, authenticated;
