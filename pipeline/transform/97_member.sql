-- Member: legacy.member -> shop.member. Every Member is kept, however long ago they last
-- rented (ADR-0003), under their legacy member ID.

create temp table member_candidate on commit drop as
select
  s.memberid as id,
  s.cardid as member_number,
  pg_temp.clean_text(s.forenames) as forenames,
  pg_temp.clean_text(s.surname) as surname,
  pg_temp.clean_text(s.address) as address,
  pg_temp.clean_text(s.hometel) as home_phone,
  pg_temp.clean_text(s.worktel) as work_phone,
  pg_temp.clean_text(s.mobile) as mobile_phone,
  pg_temp.clean_text(s.email) as email,
  -- 1967-12-31, day 0 of the old system's day count, is a placeholder for unknown.
  nullif(s.joindate::date, date '1967-12-31') as join_date,
  s.addrdate::date as address_confirmed_date,
  s.emaildate::date as email_confirmed_date,
  s.studentdate::date as student_until,
  -- In pounds. The old system only applies Special terms of 0 or more: the default, -1, and any
  -- other negative mean none.
  case when s.specterms >= 0 then pg_temp.pence(s.specterms) end as special_terms_pence,
  -- The old system's overdue report lists a Member only where ShowOverdues <> 0, which null
  -- fails too.
  not coalesce(s.showoverdues <> 0, false) as left_off_overdue_report,
  -- The first constraint of shop.member the row breaks, if any. Of Members sharing a Member
  -- number, the one with the lowest legacy ID keeps it. None do in the October 2026 backup.
  case
    when s.cardid is null then 'Member has no Member number'
    when row_number() over (partition by s.cardid order by s.memberid) > 1
      then 'Member number is another Member''s'
  end as reject_reason,
  to_jsonb(s) as source_row
from legacy.member s;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.member', id::text, reject_reason, source_row
  from member_candidate
 where reject_reason is not null
 order by id;

insert into shop.member (
  id, member_number, forenames, surname, address, home_phone, work_phone, mobile_phone, email,
  join_date, address_confirmed_date, email_confirmed_date, student_until, special_terms_pence,
  left_off_overdue_report
)
select
  id, member_number, forenames, surname, address, home_phone, work_phone, mobile_phone, email,
  join_date, address_confirmed_date, email_confirmed_date, student_until, special_terms_pence,
  left_off_overdue_report
from member_candidate
where reject_reason is null
order by id;

-- Members added after cutover are numbered after every legacy one, so none takes a legacy member
-- ID. Marked as used up to the highest, so load copies it to the target too.
select setval(pg_get_serial_sequence('shop.member', 'id'), max(memberid))
  from legacy.member
having max(memberid) is not null;

-- Each written Member's legacy Balance, rounded to pence. Where the stored Balance disagrees with
-- the till history, it wins: it is what the shop confirmed. The old system counts a missing
-- Balance as 0. One over £100 either way is large.
create temp table legacy_balance on commit drop as
select b.*, abs(b.balance_pence) > 10000 as large
  from (
    select m.id as member_id, m.member_number, coalesce(pg_temp.pence(s.balance), 0) as balance_pence
      from legacy.member s
      join shop.member m on m.id = s.memberid
  ) b;

-- Large Balances: every large Balance, among them typing errors such as £59,904.64, goes on the
-- "Large Balances" review list for Dave or staff, kept as it is by default. Each Member's last
-- Rental date is when their latest Rental from 2001 onwards went out.
insert into pipeline.review_list_row (list, facts, default_decision)
select
  'large-balances',
  jsonb_build_object(
    'Member number', m.member_number,
    'Name', concat_ws(' ', m.forenames, m.surname),
    -- In pounds, negative when the Member owes, as a decision's amount is written.
    'Legacy Balance', (b.balance_pence / 100.0)::numeric(12, 2)::text,
    'Last Rental date', r.last_out_date
  ),
  'As-is'
from legacy_balance b
join shop.member m on m.id = b.member_id
left join (
  select memberid, max(outdate)::date as last_out_date from legacy.member_rental group by memberid
) r on r.memberid = b.member_id
where b.large
order by m.member_number;

-- Large Balances decisions (large-balances.csv in the member-overrides folder), in the member
-- slot after every catalogue decision: Zero or an amount in pounds replaces a Member's legacy
-- Balance, and As-is, the default, keeps it. An invalid decision is recorded and fails the run;
-- it decides nothing.
create temp table large_balance_decision on commit drop as
select
  d.*,
  b.member_id,
  case
    when b.member_id is null then format('No Member has Member number %s', d.member_number)
    -- As-is does no harm for a Member no longer on the list, but any other decision would
    -- replace a Balance no one was asked to review.
    when d.balance_pence is not null and not b.large
      then format('Member number %s is not on the Large Balances list', d.member_number)
  end as problem
from override_large_balance_decision d
left join legacy_balance b on b.member_number = d.member_number;

insert into pipeline.invalid_override (file, row_in_file, problem)
select file, row_in_file, problem
  from large_balance_decision
 where problem is not null
 order by file, row_in_file;

-- Valid rows deciding the same Member agree, so each Member takes one decision.
insert into pipeline.reviewed_balance (member_id, balance_pence)
select distinct member_id, balance_pence
  from large_balance_decision
 where problem is null and balance_pence is not null
 order by member_id;

-- Opening Balance: each Member's legacy Balance, or the reviewed amount in its place, becomes one
-- opening Balance entry dated at the as-of time, without the till transactions behind it. A
-- Balance of 0 needs no entry.
insert into shop.balance_entry (member_id, kind, amount_pence, occurred_at)
select b.member_id, 'opening', coalesce(r.balance_pence, b.balance_pence),
       pg_temp.moment(pg_temp.as_of())
  from legacy_balance b
  left join pipeline.reviewed_balance r using (member_id)
 where coalesce(r.balance_pence, b.balance_pence) <> 0
 order by b.member_id;
