-- The sixth slice of the clean catalogue: Languages, which belong to Titles rather than
-- Releases.

create table public.language (
  code text primary key,
  description text,
  -- Filled in by website salvage, so TMDB's original language can map onto the shop's
  -- Languages. Not unique: the shop tells apart languages ISO 639-1 doesn't, such as Mandarin
  -- and Cantonese.
  iso_639_1_code text,
  constraint language_code_is_normalised check (code = upper(btrim(code)) and code <> ''),
  constraint language_iso_639_1_code_is_two_lowercase_letters
    check (iso_639_1_code ~ '^[a-z]{2}$')
);

comment on table public.language is
  'A language a Title is spoken in, keyed by its legacy code trimmed and uppercased. English '
  'is GB.';
comment on column public.language.iso_639_1_code is 'Its two-letter ISO 639-1 code, e.g. en.';

create table public.title_language (
  title_number integer not null references public.title (title_number),
  language_code text not null references public.language (code),
  is_main boolean not null,
  primary key (title_number, language_code)
);

comment on table public.title_language is
  'The Languages a Title is spoken in. A Title that has any has exactly one main Language.';

-- No Title has two main Languages.
create unique index title_language_one_main_per_title
  on public.title_language (title_number)
  where is_main;

-- No Title with Languages is without a main one. Checked at commit, so a transaction can
-- change which Language is main.
create function public.title_language_has_a_main_language() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  changed_title integer;
begin
  foreach changed_title in array array_remove(
    array[
      case when tg_op <> 'DELETE' then new.title_number end,
      case when tg_op <> 'INSERT' then old.title_number end
    ],
    null
  ) loop
    if exists (select 1 from public.title_language where title_number = changed_title)
       and not exists (
         select 1 from public.title_language where title_number = changed_title and is_main
       ) then
      raise exception 'Title % has Languages but no main Language', changed_title
        using errcode = 'check_violation',
              table = 'title_language',
              constraint = 'title_language_has_a_main_language';
    end if;
  end loop;
  return null;
end
$$;

revoke all on function public.title_language_has_a_main_language() from public;

create constraint trigger title_language_has_a_main_language
  after insert or update or delete on public.title_language
  deferrable initially deferred
  for each row execute function public.title_language_has_a_main_language();

-- Public read-only.
alter table public.language enable row level security;
alter table public.title_language enable row level security;

create policy "Languages are public" on public.language
  for select to anon, authenticated using (true);
create policy "Title Languages are public" on public.title_language
  for select to anon, authenticated using (true);

grant select on public.language, public.title_language to anon, authenticated;
