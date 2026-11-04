-- A Title's alternative title and alternative spellings, as the glossary calls them, in place of
-- the legacy names, second title and keywords. Staff set both on the Title form, and searches find
-- a Title by both: the admin's by words of either, the public website's by trigram similarity, for
-- which the alternative spellings get a trigram index like the name's and the alternative title's.
-- GiST, not GIN, for the reason the catalogue search's migration gives: Hyperdrive won't cache a
-- query that calls a stable function, as GIN's `%` does. The website never shows the alternative
-- spellings, since they include misspellings, but they are catalogue data, not private.

alter table public.title rename column second_title to alternative_title;
alter table public.title rename column keywords to alternative_spellings;

alter index public.title_second_title_search_idx
  rename to title_alternative_title_search_idx;

create index title_alternative_spellings_search_idx on public.title
  using gist (lower(alternative_spellings) extensions.gist_trgm_ops);

comment on column public.title.alternative_title is
  'Another name it is known by: its name in its original language, or in another country.';
comment on column public.title.alternative_spellings is
  'Other ways of writing its name, misspellings among them, that searches find it by. The website '
  'never shows them.';
