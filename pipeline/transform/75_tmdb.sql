-- TMDB matches (overrides/tmdb-matches.csv), which `npm run seed-tmdb` writes, in their slot of
-- the override order, after the Language decisions.
--
-- Each names a Title legacy has. One for a Title the catalogue leaves out, such as a dropped junk
-- Title, decides nothing, and so does one the seeder recorded for a merged Title. A reviewer's
-- confirmed match for a merged Title is invalid instead: it names the Title that survives it, so
-- the decision can move there rather than be lost. An invalid one is recorded and fails the run.
insert into pipeline.invalid_override (file, row_in_file, problem)
select file, row_in_file, problem
  from (
    select
      m.file,
      m.row_in_file,
      case
        when not exists (select 1 from legacy.title t where t.titleid = m.title_number)
          then format('Title %s does not exist', m.title_number)
        when m.status = 'confirmed' and tm.old_title_number is not null
          then format(
            'Title %s is merged into Title %s', m.title_number, tm.surviving_title_number)
      end as problem
    from override_tmdb_match m
    left join public.title_merge tm on tm.old_title_number = m.title_number
  ) p
 where problem is not null
 order by file, row_in_file;
