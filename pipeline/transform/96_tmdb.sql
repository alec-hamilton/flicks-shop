-- TMDB matches (overrides/tmdb-matches.csv), which `npm run seed-tmdb` writes, in their slot of
-- the override order, after the Language decisions. The step follows website salvage, whose
-- posters they rank against and whose ISO codes map TMDB's original languages onto Languages.
-- `transform` never calls TMDB itself.
--
-- Each names a Title legacy has. One for a Title the catalogue leaves out, such as a dropped junk
-- Title, decides nothing, and so does one the seeder recorded for a merged Title. A reviewer's
-- confirmed match for a merged Title is invalid instead: it names the Title that survives it, so
-- the decision can move there rather than be lost. An invalid one is recorded and fails the run.
create temp table tmdb_match on commit drop as
select
  m.*,
  case
    when not exists (select 1 from legacy.title t where t.titleid = m.title_number)
      then format('Title %s does not exist', m.title_number)
    when m.status = 'confirmed' and tm.old_title_number is not null
      then format(
        'Title %s is merged into Title %s', m.title_number, tm.surviving_title_number)
  end as problem
from override_tmdb_match m
left join public.title_merge tm on tm.old_title_number = m.title_number;

insert into pipeline.invalid_override (file, row_in_file, problem)
select file, row_in_file, problem
  from tmdb_match
 where problem is not null
 order by file, row_in_file;

-- Each Title's TMDB film or series and poster, from the first of: a reviewer's decision, a poster
-- website salvage gave it, then a confident automatic match. A reviewer's decision that none of
-- the candidates is the Title gives it none, outranking a website poster, which is likely one of
-- theirs. An uncertain match counts as none. A website poster names no film or series, so beside
-- one a Title keeps its automatic match only when the match has the same poster, which makes
-- them the same film.
create temp table title_tmdb on commit drop as
with valid as (
  -- Valid rows of one Title agree on what they decide.
  select distinct title_number, status, media_type, tmdb_id, poster_path, original_language
    from tmdb_match
   where problem is null
)
select t.title_number, chosen.decided_by, chosen.media_type, chosen.tmdb_id,
       chosen.poster_path, chosen.original_language
  from public.title t
  left join valid r on r.title_number = t.title_number and r.status = 'confirmed'
  left join valid a on a.title_number = t.title_number and a.status = 'automatic'
 cross join lateral (select a.poster_path = t.tmdb_poster_path as same_film) website
 cross join lateral (
   select *
     from (
       select 1 as rank, 'reviewer' as decided_by,
              r.media_type, r.tmdb_id, r.poster_path, r.original_language
        where r.title_number is not null
       union all
       -- Website salvage is the only step before this one that gives a Title a poster.
       select 2, 'website',
              case when website.same_film then a.media_type end,
              case when website.same_film then a.tmdb_id end,
              t.tmdb_poster_path,
              case when website.same_film then a.original_language end
        where t.tmdb_poster_path is not null
       union all
       select 3, 'automatic', a.media_type, a.tmdb_id, a.poster_path, a.original_language
        where a.title_number is not null
     ) c
    order by rank
    limit 1
 ) chosen;

update public.title t
   set tmdb_media_type = c.media_type,
       tmdb_id = c.tmdb_id,
       tmdb_poster_path = c.poster_path
  from title_tmdb c
 where c.title_number = t.title_number;

-- A website poster a reviewer's decision outranks was salvaged for nothing.
insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'website.titles', w.title_number::text, 'A reviewer''s TMDB decision outranks it',
       w.source_row
  from website_title_candidate w
  join title_tmdb c using (title_number)
 where w.drop_rule is null
   and not w.breaks_constraint
   and c.decided_by = 'reviewer'
   and c.poster_path is distinct from w.tmdb_poster_path
 order by w.title_number;

-- A Title still without a Language takes its TMDB match's original language as its main
-- Language: the one Language with that ISO 639-1 code, which website salvage gave it. Where no
-- Language has it, or more than one does, as ISO 639-1 doesn't tell apart Mandarin and Cantonese,
-- the Title is left without one and counted.
create temp table title_original_language on commit drop as
select
  c.title_number,
  c.original_language,
  (select array_agg(l.code order by l.code)
     from public.language l
    where l.iso_639_1_code = c.original_language) as language_codes
from title_tmdb c
where c.original_language is not null
  and not exists (select 1 from public.title_language x where x.title_number = c.title_number);

insert into public.title_language (title_number, language_code, is_main, from_tmdb)
select title_number, language_codes[1], true, true
  from title_original_language
 where cardinality(language_codes) = 1
 order by title_number;

insert into pipeline.unmatched_original_language (title_number, original_language)
select title_number, original_language
  from title_original_language
 where coalesce(cardinality(language_codes), 0) <> 1
 order by title_number;
