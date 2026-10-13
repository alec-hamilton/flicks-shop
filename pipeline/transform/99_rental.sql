-- Rental: legacy.member_rental -> shop.rental. Every Rental from 2001 onwards, under its legacy
-- rental ID, so Members keep their whole history for "have I rented this?".

create temp table member_rental_candidate on commit drop as
with labelled as (
  select
    s.*,
    upper(pg_temp.clean_text(s.itemid)) as label,
    pg_temp.moment(s.outdate) as out_at,
    pg_temp.moment(s.duedate) as legacy_due_at,
    pg_temp.moment(s.indate) as legacy_returned_at,
    to_jsonb(s) as source_row
  from legacy.member_rental s
),
resolved as (
  select
    l.rentalid as id,
    l.memberid as member_id,
    coalesce(r.title_number, named.title_number) as title_number,
    c.id as copy_id,
    -- As legacy wrote it, only trimmed.
    pg_temp.clean_text(l.itemid) as copy_label,
    l.out_at,
    -- Legacy records some Rentals as due, or returned, before they went out, on the same day or
    -- earlier. Each is taken as due or returned when it went out.
    case when l.legacy_due_at < l.out_at then l.out_at else l.legacy_due_at end as due_at,
    case when l.legacy_returned_at < l.out_at then l.out_at else l.legacy_returned_at end
      as returned_at,
    -- An open Rental stays Out only on an in-stock Copy. The shop has stopped expecting back a
    -- Copy that is Retired, damaged, missing or stolen, or no longer in the catalogue at all.
    case
      when l.legacy_returned_at is not null then 'returned'
      when c.id is null or c.copy_state_code <> 'in_stock' then 'never_returned'
    end as ending,
    -- But one that went out two or more years before the as-of time, never the time the
    -- transform runs, needs a shelf check first, even on an in-stock Copy.
    coalesce(
      l.legacy_returned_at is null
        and c.copy_state_code = 'in_stock'
        and l.outdate <= pg_temp.as_of() - interval '2 years',
      false
    ) as needs_shelf_check,
    -- The day it went out, in the shop's local time.
    l.outdate::date as out_date,
    pg_temp.pence(l.rentalcost) as rental_price_pence,
    pg_temp.pence(l.overduecost) as overdue_rate_pence,
    l.memberid not in (select memberid from legacy.member) as member_deleted,
    sm.id is not null as member_written,
    l.source_row
  from labelled l
  left join shop.member sm on sm.id = l.memberid
  -- The clean Copy of the same label, trimmed and uppercased, whose Release names the Title.
  left join public.copy c on c.label = l.label
  left join public.release r on r.id = c.release_id
  -- Otherwise the history-only exception to "labels are free text": the Title number the label
  -- starts with, written as the shop writes Title numbers, or the Title that survives it if it was
  -- merged. Popularity reads a hard-deleted Copy's label the same way.
  left join public.title_merge m
    on c.id is null
   and m.old_title_number::text = substring(l.label from '^([0-9]+)-')
  left join public.title named
    on c.id is null
   and named.title_number::text
     = coalesce(m.surviving_title_number::text, substring(l.label from '^([0-9]+)-'))
)
select
  k.*,
  -- The old system deleted Members but kept their Rentals, which still count toward popularity.
  case when k.member_deleted then 'Member deleted' end as drop_rule,
  -- The first constraint of shop.rental the row breaks, if any.
  case
    when k.member_deleted then null
    when k.member_id is null then 'Rental has no Member'
    when not k.member_written then 'Member was rejected'
    -- Neither its clean Copy nor its label names a Title in the catalogue.
    when k.title_number is null then 'Title not found'
    when k.out_at is null then 'Rental has no out time'
    when k.rental_price_pence is null then 'Rental has no rental price'
    when k.overdue_rate_pence is null then 'Rental has no overdue rate'
  end as reject_reason
from resolved k;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.member_rental', id::text, drop_rule, source_row
  from member_rental_candidate
 where drop_rule is not null
 order by id;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.member_rental', id::text, reject_reason, source_row
  from member_rental_candidate
 where reject_reason is not null
 order by id;

-- Shelf checks: each Rental written that needs one goes on the "Shelf checks" review list for
-- Dave or staff, to check the shelf for its Copy before cutover. By default its Copy is taken as
-- returned at the as-of time.
insert into pipeline.shelf_check (rental_id, decision, reviewed)
select id, 'returned', false
  from member_rental_candidate
 where needs_shelf_check and drop_rule is null and reject_reason is null
 order by id;

insert into pipeline.review_list_row (list, facts, default_decision)
select
  'shelf-checks',
  jsonb_build_object(
    'Copy label', c.label,
    'Title number', k.title_number,
    'Title', t.name,
    'Member number', m.member_number,
    'Member', concat_ws(' ', m.forenames, m.surname),
    'Out date', k.out_date
  ),
  'Returned'
from pipeline.shelf_check s
join member_rental_candidate k on k.id = s.rental_id
join public.copy c on c.id = k.copy_id
join public.title t on t.title_number = k.title_number
join shop.member m on m.id = k.member_id
order by k.title_number, c.label collate "C", k.id;

-- Shelf checks decisions (shelf-checks.csv in the member-overrides folder), after the Large
-- Balances decisions: Out keeps a Rental Out and Never returned ends it so, in place of Returned,
-- the default. An invalid decision is recorded and fails the run; it decides nothing.
create temp table shelf_check_decision on commit drop as
select
  d.*,
  c.id as copy_id,
  case
    when c.id is null then format('No Copy has Copy label %s', d.copy_label)
    -- Returned does no harm for a Copy whose Rental is no longer on the list, but any other
    -- decision would end a Rental no one was asked to check.
    when d.decision <> 'returned' and not exists (
           select 1
             from pipeline.shelf_check s
             join member_rental_candidate k on k.id = s.rental_id
            where k.copy_id = c.id)
      then format('Copy label %s is not on the Shelf checks list', d.copy_label)
  end as problem
from override_shelf_check_decision d
left join public.copy c on c.label = d.copy_label;

insert into pipeline.invalid_override (file, row_in_file, problem)
select file, row_in_file, problem
  from shelf_check_decision
 where problem is not null
 order by file, row_in_file;

-- Valid rows deciding the same Copy agree, so each Rental on the list takes one decision.
update pipeline.shelf_check s
   set decision = d.decision, reviewed = true
  from member_rental_candidate k,
       (select distinct copy_id, decision from shelf_check_decision where problem is null) d
 where k.id = s.rental_id
   and d.copy_id = k.copy_id;

-- The legacy primary key rules out a repeated RentalID, and the old system returns a Copy's open
-- Rental before it goes out again, so there is no rule for either. If one ever happens, the extra
-- Rental is left out here and fails reconciliation as unaccounted for.
insert into shop.rental (
  id, member_id, title_number, copy_id, copy_label, out_at, due_at, returned_at, ending,
  rental_price_pence, overdue_rate_pence, provenance
)
select
  k.id, k.member_id, k.title_number, k.copy_id, k.copy_label, k.out_at, k.due_at,
  -- One on the Shelf checks list ends as decided there: returned at the as-of time, Out or Never
  -- returned.
  case
    when s.rental_id is null then k.returned_at
    when s.decision = 'returned' then pg_temp.moment(pg_temp.as_of())
  end,
  case when s.rental_id is null then k.ending else nullif(s.decision, 'out') end,
  k.rental_price_pence, k.overdue_rate_pence, 'legacy_2001_onwards'
from member_rental_candidate k
left join pipeline.shelf_check s on s.rental_id = k.id
where k.drop_rule is null and k.reject_reason is null
order by k.id
on conflict do nothing;

-- Rentals made after cutover are numbered after every legacy one. Marked as used up to the
-- highest legacy ID, so load copies it to the target too.
select setval(pg_get_serial_sequence('shop.rental', 'id'), max(id))
  from shop.rental
having max(id) is not null;
