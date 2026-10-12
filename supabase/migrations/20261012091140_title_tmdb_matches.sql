-- The eleventh slice of the clean catalogue: each Title's TMDB film or series, from the TMDB
-- override file `npm run seed-tmdb` writes. TMDB numbers films and TV series apart, so a match
-- is its media type and TMDB ID together. Many Titles can be one TV series, a disc each.

alter table public.title
  add column tmdb_media_type text,
  add column tmdb_id integer,
  add constraint title_tmdb_media_type_is_movie_or_tv check (tmdb_media_type in ('movie', 'tv')),
  add constraint title_tmdb_id_is_positive check (tmdb_id > 0),
  add constraint title_tmdb_match_has_media_type_and_id
    check ((tmdb_media_type is null) = (tmdb_id is null));

-- Public read-only, with the rest of the Title.
comment on column public.title.tmdb_media_type is
  'Whether its TMDB match is a film (movie) or a TV series (tv), as TMDB has it.';
comment on column public.title.tmdb_id is
  'Its TMDB match''s ID among TMDB''s films or TV series, by its media type.';

-- A Title the shop recorded no Language for takes its TMDB match's original language as its main
-- Language.
alter table public.title_language
  add column from_tmdb boolean not null default false;

comment on column public.title_language.from_tmdb is
  'Whether it is TMDB''s original language for a Title the shop recorded no Language for, '
  'rather than one the shop recorded.';

create table pipeline.unmatched_original_language (
  id bigint generated always as identity primary key,
  title_number integer not null,
  -- As TMDB has it, e.g. ja.
  original_language text not null
);

comment on table pipeline.unmatched_original_language is
  'Titles with no Language whose TMDB original language matches no one Language by its ISO '
  '639-1 code, so they are left without one.';
