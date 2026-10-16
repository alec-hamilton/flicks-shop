-- Countries are keyed by their ISO code (ADR-0008), not the old system's codes, which aren't ISO
-- codes and many clash with them: its CY was Wales. The transform writes the Country list from
-- the pipeline's code, every Country named, and translates the legacy Title–Country links to it,
-- so website salvage no longer fills in an ISO 3166-1 code beside the old one.

-- The old codes are translated only inside the transform, which writes every Country anew on each
-- load (ADR-0006).
delete from public.title_country;
delete from public.country;

alter table public.country
  drop constraint country_code_is_normalised,
  drop constraint country_iso_3166_1_code_is_two_uppercase_letters,
  drop column iso_3166_1_code,
  alter column description set not null,
  -- An ISO 3166-1 alpha-2 code or TMDB's own in its place, e.g. YU, or an ISO 3166-2 code.
  add constraint country_code_is_an_iso_code check (code ~ '^[A-Z]{2}(-[A-Z0-9]{1,3})?$');

comment on table public.country is
  'A country Titles are made in, keyed by its ISO code: TMDB''s code for a country TMDB knows, '
  'e.g. JP or YU for Yugoslavia, or the ISO 3166-2 code of one it doesn''t, e.g. GB-WLS for '
  'Wales.';
comment on column public.country.description is 'Its name, e.g. Britain.';
