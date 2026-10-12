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

-- Opening Balance: each Member's legacy Balance, rounded to pence, becomes one opening Balance
-- entry dated at the as-of time, without the till transactions behind it. Where the stored
-- Balance disagrees with the till history, it wins: it is what the shop confirmed. The old system
-- counts a missing Balance as 0, and a Balance of 0 needs no entry.
insert into shop.balance_entry (member_id, kind, amount_pence, occurred_at)
select m.id, 'opening', pg_temp.pence(s.balance), pg_temp.moment(pg_temp.as_of())
  from legacy.member s
  join shop.member m on m.id = s.memberid
 where pg_temp.pence(s.balance) <> 0
 order by m.id;
