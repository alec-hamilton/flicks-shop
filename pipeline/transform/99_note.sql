-- Note: legacy.note -> shop.note. Everything staff wrote, under its legacy note ID, on the one
-- Member, Rental or Copy it is about, with its text and times exactly as legacy recorded them.

create temp table note_candidate on commit drop as
with linked as (
  select
    s.*,
    -- How its legacy links classify the note. The first that applies counts.
    case
      -- Member 0 marks a note on the old system's notice board, about no one.
      when s.memberid = 0 then 'notice board'
      -- Member -1 marks a note about the Copy its label names.
      when s.memberid = -1 and pg_temp.clean_text(s.itemid) is not null then 'copy'
      -- The old system deleted Members but kept their notes. Member -1 is no Member at all.
      when s.memberid <> -1 and s.memberid not in (select memberid from legacy.member)
        then 'deleted member'
      -- A note about a Rental goes on it, if it was written. Only Rentals from 2001 onwards keep
      -- their legacy rental IDs, which notes link to.
      when x.id is not null then 'rental'
      -- Otherwise on its Member: one about a Rental that wasn't written, about a payment at the
      -- till (RentalID -1), whose payment isn't carried over, or about the Member themselves.
      else 'member'
    end as classified_as,
    -- The clean Copy of the same label, trimmed and uppercased, as for Rentals.
    c.id as copy_id,
    c.bought_date,
    sm.id is not null as member_written,
    to_jsonb(s) as source_row
  from legacy.note s
  left join public.copy c on c.label = upper(pg_temp.clean_text(s.itemid))
  left join shop.rental x
    on x.id = s.rentalid
   and s.rentalid > 0
   and x.provenance = 'legacy_2001_onwards'
  left join shop.member sm on sm.id = s.memberid
),
classified as (
  select
    l.*,
    -- The first that applies counts.
    case
      -- Nothing written, wherever it was going.
      when pg_temp.clean_text(l.notes) is null then 'blank note'
      when l.classified_as = 'notice board' then 'notice-board note'
      when l.classified_as = 'copy' and l.copy_id is null then 'Copy not in catalogue'
      -- About an earlier disc with the label, which the old system deleted, so likewise.
      when l.classified_as = 'copy'
       and pg_temp.of_an_earlier_disc(l.createdate::date, l.bought_date)
        then 'Copy note from over a week before its Copy was bought'
      when l.classified_as = 'deleted member' then 'Member deleted'
      -- Nothing left for it to go on.
      when l.classified_as = 'member' and coalesce(l.memberid, -1) = -1 then 'no Member'
    end as drop_rule
  from linked l
)
select
  k.noteid as id,
  case when k.classified_as = 'member' then k.memberid end as member_id,
  case when k.classified_as = 'rental' then k.rentalid end as rental_id,
  case when k.classified_as = 'copy' then k.copy_id end as copy_id,
  -- Exactly as legacy stored them.
  k.notes as text,
  pg_temp.moment(k.createdate) as created_at,
  pg_temp.moment(k.expiredate) as expires_at,
  k.drop_rule,
  -- Otherwise, the first constraint of shop.note the row breaks, if any.
  case
    when k.drop_rule is not null then null
    when k.classified_as = 'member' and not k.member_written then 'Member was rejected'
  end as reject_reason,
  k.source_row
from classified k;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.note', id::text, drop_rule, source_row
  from note_candidate
 where drop_rule is not null
 order by id;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.note', id::text, reject_reason, source_row
  from note_candidate
 where reject_reason is not null
 order by id;

insert into shop.note (id, member_id, rental_id, copy_id, text, created_at, expires_at)
select id, member_id, rental_id, copy_id, text, created_at, expires_at
  from note_candidate
 where drop_rule is null and reject_reason is null
 order by id;

-- Notes written after cutover are numbered after every legacy one, written or not, so none takes
-- a legacy note's ID. Marked as used up to the highest, so load copies it to the target too.
select setval(pg_get_serial_sequence('shop.note', 'id'), max(noteid))
  from legacy.note
having max(noteid) is not null;
