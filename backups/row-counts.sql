-- How many rows every table in public and shop holds, a line each as `schema.table|rows` in order of
-- name, so the nightly check can compare a restored Backup's with production's (ADR-0013). Run it
-- with `psql --no-psqlrc --no-align --tuples-only --file backups/row-counts.sql`.
select format('select %L, count(*) from %I.%I',
              format('%I.%I', schemaname, tablename), schemaname, tablename)
  from pg_tables
 where schemaname in ('public', 'shop')
 order by schemaname, tablename
\gexec
