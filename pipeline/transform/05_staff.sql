-- Staff: the Staff file -> shop.staff. Reading the file checked each row (pipeline/staff.ts): one
-- that lists a Staff member is written, active; a blank one is dropped; one with a problem is
-- rejected, and the problem fails the run.

insert into pipeline.staff_file_row (row_in_file)
select row_in_file
  from staff_candidate
 order by row_in_file;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'Staff file', row_in_file::text, rule, source_row
  from staff_candidate
 where rule is not null
 order by row_in_file;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'Staff file', row_in_file::text, reason, source_row
  from staff_candidate
 where reason is not null
 order by row_in_file;

insert into shop.staff (email, name, active)
select email, name, true
  from staff_candidate
 where rule is null and reason is null
 order by row_in_file;
