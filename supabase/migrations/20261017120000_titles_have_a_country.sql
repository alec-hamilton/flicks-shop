-- Every Title was made in at least one Country (GLOSSARY.md). Checked at commit, so a transaction
-- can add a Title and then its Countries, or replace a Title's Countries.
--
-- The transform turns the check off inside its own transaction and leaves it to a hard check, so
-- a run that leaves a Title with no Country fails with a report naming it rather than at commit
-- (pipeline/transform.ts).

create function public.title_has_a_country() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  -- A Title added, or the Title a Country was taken from.
  checked_title integer := case when tg_table_name = 'title' then new.title_number
                                else old.title_number end;
begin
  -- A Title removed with its Countries has none to need.
  if exists (select 1 from public.title where title_number = checked_title)
     and not exists (select 1 from public.title_country where title_number = checked_title) then
    raise exception 'Title % has no Country', checked_title
      using errcode = 'check_violation',
            table = 'title_country',
            constraint = 'title_has_a_country';
  end if;
  return null;
end
$$;

revoke all on function public.title_has_a_country() from public;

create constraint trigger title_has_a_country
  after insert on public.title
  deferrable initially deferred
  for each row execute function public.title_has_a_country();

create constraint trigger title_has_a_country
  after update of title_number or delete on public.title_country
  deferrable initially deferred
  for each row execute function public.title_has_a_country();

comment on table public.title_country is 'The Countries a Title was made in: at least one.';

-- Pipeline bookkeeping: the Countries an override file gave Titles, which legacy didn't, so
-- reconciliation counts only legacy's links as legacy's. Like the rest of pipeline, it stays
-- local.
create table pipeline.decided_title_country (
  title_number integer not null,
  -- Its ISO code.
  country_code text not null,
  primary key (title_number, country_code)
);

comment on table pipeline.decided_title_country is
  'Countries a decision in overrides/title-countries.csv gave a Title, beyond those legacy gave '
  'it.';
