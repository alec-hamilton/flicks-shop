-- Erasure: removing a Member at their request, with their details, notes, Rentals and Balance
-- entries. docs/privacy/requests.md says when, and what it changes. Run as postgres, since
-- shop_staff can't delete a Member (ADR-0003), giving their Member number:
--
--   psql "<connection string>" -v member_number=<Member number> -f docs/privacy/erasure.sql

\set ON_ERROR_STOP on

\if :{?member_number}
\else
  \echo 'Give the Member number: psql "<connection string>" -v member_number=<Member number> -f docs/privacy/erasure.sql'
  \quit
\endif

begin;

-- Erases the Member with this Member number, once confirmed, saying how much it removed.
create function pg_temp.erase(erased_number integer, confirmation text) returns text
language plpgsql
set search_path = ''
as $$
declare
  erased_member_id integer;
  balance integer;
  notes_deleted integer;
  balance_entries_deleted integer;
  rentals_deleted integer;
begin
  if confirmation is distinct from 'yes' then
    raise exception 'Not confirmed, so nothing is erased';
  end if;

  select m.id into erased_member_id from shop.member m where m.member_number = erased_number;
  if not found then
    raise exception 'No Member has Member number %', erased_number;
  end if;

  if exists (select from shop.rental r where r.member_id = erased_member_id and r.ending is null) then
    raise exception 'Member % has a Copy Out: erase them once it has been returned or Never returned',
      erased_number;
  end if;

  select b.balance_pence into balance from shop.balance b where b.member_id = erased_member_id;
  if balance <> 0 then
    raise exception 'Member %''s Balance is % pence, not zero: erase them once it is settled',
      erased_number, balance;
  end if;

  -- The notes on the Member and on their Rentals.
  delete from shop.note n
   where n.member_id = erased_member_id
      or n.rental_id in (select r.id from shop.rental r where r.member_id = erased_member_id);
  get diagnostics notes_deleted = row_count;

  -- Before the Rentals, since a charge references its Rental.
  delete from shop.balance_entry e where e.member_id = erased_member_id;
  get diagnostics balance_entries_deleted = row_count;

  delete from shop.rental r where r.member_id = erased_member_id;
  get diagnostics rentals_deleted = row_count;

  delete from shop.member m where m.id = erased_member_id;

  return format('Erased Member %s: %s notes, %s Balance entries and %s Rentals',
    erased_number, notes_deleted, balance_entries_deleted, rentals_deleted);
end
$$;

-- Who that is, to check against the request before going on.
select member_number, forenames, surname, join_date
  from shop.member
 where member_number = :'member_number';

\prompt 'Erase this Member? Type yes to go on: ' answer

select pg_temp.erase(:'member_number', :'answer') as erasure;

commit;
