-- The admin's TMDB lookup credits a Title's directors and stars from its TMDB match, and changing
-- the match replaces those credits while keeping the ones the shop recorded. So a credit records
-- which it is. Every imported credit is the shop's: the transform leaves it false.

alter table public.credit add column from_tmdb boolean not null default false;

comment on column public.credit.from_tmdb is
  'Whether the admin wrote it from the Title''s TMDB match, so changing the match replaces it, '
  'rather than the shop recording it.';
