-- Every run rebuilds the clean schemas and the bookkeeping from scratch.
do $$
declare
  tables text;
begin
  select string_agg(format('%I.%I', schemaname, tablename), ', ')
    into tables
    from pg_tables
   where schemaname in ('public', 'shop', 'pipeline');
  if tables is not null then
    execute 'truncate ' || tables || ' restart identity';
  end if;
end
$$;
