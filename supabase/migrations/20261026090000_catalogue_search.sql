-- Searching the catalogue from the public website's header: Titles by name or second title, and
-- People by name, ranked by trigram similarity, so a small misspelling or part of a name still
-- finds them. GiST, not GIN, as the search reads these indexes in order of trigram distance
-- (`<->`), which pg_trgm marks immutable, where GIN would only serve its `%`, which it marks stable,
-- since it reads a setting: Hyperdrive won't cache a query that calls a stable function (ADR-0011).
-- They serve `like '%text%'` too. Compared lower-cased, as the search compares text, but not
-- without accents, as unaccent is stable too. In public, beside what they index, since
-- catalogue_reader can't use shop, where the Member search's are.

create index title_name_search_idx on public.title
  using gist (lower(name) extensions.gist_trgm_ops);

create index title_second_title_search_idx on public.title
  using gist (lower(second_title) extensions.gist_trgm_ops);

-- A Person's name as the website writes it, forenames then surname. A space where one is missing
-- changes neither its trigrams nor what a trimmed search finds in it.
create index person_name_search_idx on public.person
  using gist (lower(coalesce(forenames, '') || ' ' || coalesce(surname, '')) extensions.gist_trgm_ops);
