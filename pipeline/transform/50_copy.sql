-- Copy: legacy.item -> public.copy, with the Copy state lookup.

insert into public.copy_state (code, description) values
  ('in_stock', 'In stock'),
  ('damaged', 'Damaged'),
  ('missing', 'Missing'),
  ('stolen', 'Stolen'),
  ('retired', 'Retired');

-- The legacy status lookup has no clean table: the Copy state rules below name its codes.
insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.status', s.statusid, 'Status codes are mapped onto Copy states', to_jsonb(s)
  from legacy.status s
 order by s.statusid collate "C";

-- Where each legacy Release's Copies go: the Release itself, or the Release it collapsed into
-- as a duplicate of the same Title and Format, which for a merged Title's Release is the
-- surviving Title's of that Format. The Copies of a rejected Release, of one an old-system bug
-- created, or of a dropped junk Title's, go nowhere.
create temp table copy_destination on commit drop as
select distinct on (r.id)
  r.id as legacy_release_id,
  kept.id as release_id,
  r.created_by_bug,
  r.of_dropped_junk_title
from release_candidate r
left join public.release kept
  on r.reject_reason is null
 and kept.title_number = r.title_number
 and kept.format_code = r.format_code
order by r.id, kept.id;

create temp table copy_candidate on commit drop as
with cleaned as (
  select
    s.itemid as source_key,
    -- Kept as written on the disc, only trimmed and uppercased.
    upper(pg_temp.clean_text(s.itemid)) as label,
    pg_temp.clean_number(s.releaseid) as legacy_release_id,
    pg_temp.clean_code(s.locationid) as current_code,
    pg_temp.clean_code(s.homeid) as home_code,
    pg_temp.clean_code(s.statusid) as status_code,
    s.boughtdate::date as bought_date,
    pg_temp.pence(pg_temp.clean_number(s.boughtprice)) as bought_price_pence,
    pg_temp.clean_text(s.invoice) as supplier_invoice_reference,
    pg_temp.clean_number(s.screenratio) as screen_ratio,
    -- The old system only counts a flag that is set.
    coalesce(s.forrent, false) as for_rent,
    coalesce(s.forsale, false) as for_sale,
    -- Legacy Timecode marks a Copy hidden from the public. pipeline/reconciliation.ts states
    -- this again for the hard checks, so a change here goes there too.
    coalesce(s.timecode, false) as hidden_from_public,
    to_jsonb(s) as source_row
  from legacy.item s
),
checked as (
  select
    c.*,
    pg_temp.copy_state_code(c.current_code, c.home_code, c.status_code) as copy_state_code,
    -- The Location its legacy home code names, or failing that its current location code.
    -- Temporary drawers and problem codes are never Locations.
    coalesce(home_location.code, current_location.code) as location_code,
    d.release_id,
    case
      -- Whatever its Copy state: it was never a disc the shop owns.
      when d.created_by_bug then 'Copy record created by an old-system bug'
      -- Every one is Retired: a junk Title can only be dropped with Copies if they all are.
      when d.of_dropped_junk_title then 'Copy of a dropped junk Title'
    end as drop_rule,
    -- The first constraint of public.copy the row breaks, if any.
    case
      when d.created_by_bug or d.of_dropped_junk_title then null
      when c.label is null then 'Copy has no label'
      when c.legacy_release_id is null then 'Copy has no Release'
      when d.legacy_release_id is null then 'Release ID is not a Release'
      when d.release_id is null then 'Release was rejected'
      when c.bought_price_pence <= 0 then 'Bought price is not positive'
      when c.screen_ratio <= 0 then 'Screen ratio is not positive'
    end as constraint_reason
  from cleaned c
  left join public.location home_location on home_location.code = c.home_code
  left join public.location current_location on current_location.code = c.current_code
  left join copy_destination d on d.legacy_release_id = c.legacy_release_id
)
select
  k.*,
  -- Copy labels are unique ignoring case. Of the Copies that are otherwise fine and share a
  -- label once trimmed and uppercased, one is kept and the rest are rejected. The one kept is
  -- in stock if any is, then not Retired, so the shop loses as few Copies as it can; then the
  -- one already written in its normalised form; otherwise the first by raw label. The report
  -- lists these collisions by their reject reason.
  case
    when k.drop_rule is null then coalesce(
      k.constraint_reason,
      case
        when row_number() over (
               partition by k.label
               order by k.drop_rule is not null or k.constraint_reason is not null,
                        k.copy_state_code <> 'in_stock',
                        k.copy_state_code = 'retired',
                        k.source_key = k.label desc,
                        k.source_key collate "C"
             ) > 1
          then 'Duplicate Copy label once trimmed and uppercased'
      end
    )
  end as reject_reason
from checked k;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.item', source_key, drop_rule, source_row
  from copy_candidate
 where drop_rule is not null
 order by source_key collate "C";

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.item', source_key, reject_reason, source_row
  from copy_candidate
 where reject_reason is not null
 order by source_key collate "C";

insert into public.copy (
  label, release_id, copy_state_code, location_code, bought_date, bought_price_pence,
  supplier_invoice_reference, screen_ratio, for_rent, for_sale, hidden_from_public
)
select
  label, release_id, copy_state_code, location_code, bought_date, bought_price_pence,
  supplier_invoice_reference, screen_ratio, for_rent, for_sale, hidden_from_public
from copy_candidate
where drop_rule is null and reject_reason is null
order by label collate "C";
