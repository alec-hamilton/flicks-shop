-- TMDB matches (overrides/tmdb-matches.csv), which `npm run seed-tmdb` writes, in their slot of
-- the override order, after the Language decisions.
--
-- Each names a Title legacy has. One for a Title the catalogue leaves out, such as a dropped junk
-- Title, decides nothing. An invalid one is recorded and fails the run.
insert into pipeline.invalid_override (file, row_in_file, problem)
select file, row_in_file, format('Title %s does not exist', title_number)
  from override_tmdb_match m
 where not exists (select 1 from legacy.title t where t.titleid = m.title_number)
 order by file, row_in_file;
