-- The seventh slice of the clean catalogue: Categories and Countries, and the Titles in each, so
-- the website can rebuild its browse lists.

create table public.category (
  code text primary key,
  description text,
  shown_in_browse boolean not null,
  staff_favourite boolean not null,
  adult boolean not null,
  placeholder boolean not null,
  constraint category_code_is_normalised check (code = upper(btrim(code)) and code <> '')
);

comment on table public.category is
  'A category Titles are browsed by (Drama, Art House, Hitchcock...), keyed by its legacy code '
  'trimmed and uppercased.';
comment on column public.category.shown_in_browse is
  'Listed among the categories to browse. Legacy Display.';
comment on column public.category.staff_favourite is
  'One of the staff''s picks, listed together on the old site. Legacy StaffFave.';
comment on column public.category.adult is
  'Named by the old system''s list of adult categories, which it kept out of a Member''s '
  'history. How to treat them is the website''s choice.';
comment on column public.category.placeholder is
  'Recreated for a code legacy Titles use but legacy has no category for. Its description is '
  'recovered from the legacy category backup where it can be, or a reviewer''s name for it.';

create table public.title_category (
  title_number integer not null references public.title (title_number),
  category_code text not null references public.category (code),
  position smallint not null,
  primary key (title_number, category_code),
  -- Checked at commit, so a transaction can reorder a Title's Categories.
  constraint title_category_position_is_unique unique (title_number, position)
    deferrable initially deferred,
  constraint title_category_position_is_positive check (position > 0)
);

comment on table public.title_category is 'The Categories a Title is in, in order.';
comment on column public.title_category.position is
  'Its place in the Title''s order of Categories, 1 first, as the old system listed them.';

-- Browse lists find a Category's Titles.
create index title_category_category_code_idx on public.title_category (category_code);

create table public.country (
  code text primary key,
  description text,
  -- Filled in by website salvage. Not unique: the shop tells apart countries ISO 3166-1
  -- doesn't, such as Britain and Wales.
  iso_3166_1_code text,
  constraint country_code_is_normalised check (code = upper(btrim(code)) and code <> ''),
  constraint country_iso_3166_1_code_is_two_uppercase_letters
    check (iso_3166_1_code ~ '^[A-Z]{2}$')
);

comment on table public.country is
  'A country Titles are made in, keyed by its legacy code trimmed and uppercased. The legacy '
  'codes aren''t ISO codes: Japan is JA.';
comment on column public.country.iso_3166_1_code is
  'Its two-letter ISO 3166-1 alpha-2 code, e.g. GB.';

create table public.title_country (
  title_number integer not null references public.title (title_number),
  country_code text not null references public.country (code),
  primary key (title_number, country_code)
);

comment on table public.title_country is 'The Countries a Title was made in.';

create index title_country_country_code_idx on public.title_country (country_code);

-- Public read-only.
alter table public.category enable row level security;
alter table public.title_category enable row level security;
alter table public.country enable row level security;
alter table public.title_country enable row level security;

create policy "Categories are public" on public.category
  for select to anon, authenticated using (true);
create policy "Title Categories are public" on public.title_category
  for select to anon, authenticated using (true);
create policy "Countries are public" on public.country
  for select to anon, authenticated using (true);
create policy "Title Countries are public" on public.title_country
  for select to anon, authenticated using (true);

grant select on public.category, public.title_category, public.country, public.title_country
  to anon, authenticated;
