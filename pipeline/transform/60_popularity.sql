-- Popularity: legacy.rental, legacy.rent and legacy.itemaudit ->
-- public.title.all_time_rental_count, with pipeline.attributed_rental for reconciliation.
--
-- Each Title's all-time rental count is the Rentals attributed to it from the shop's whole
-- rental history, 1997 on, so the website can offer a "most popular" signal that identifies no
-- one. The history is extracted without Member columns. A Rental that can't be attributed to a
-- Title in the catalogue is dropped by a named "Unattributable" rule. A Rental attributed to a
-- merged Title counts toward the Title that survives it.

-- Each legacy Copy label, trimmed and uppercased, with the Title its legacy Release names.
-- Copies the catalogue left out are here too: a Rental of one still counts toward its Title,
-- if that Title is in the catalogue. Where labels collide, the Copy the catalogue kept.
create temp table copy_title on commit drop as
select distinct on (c.label)
  c.label,
  r.title_number
from copy_candidate c
left join release_candidate r on r.id = c.legacy_release_id
where c.label is not null
order by c.label,
         c.drop_rule is null and c.reject_reason is null desc,
         c.source_key collate "C";

-- The labels the Copy audit log records, trimmed and uppercased. One that isn't a legacy Copy's
-- was a hard-deleted Copy's.
create temp table audited_label on commit drop as
select distinct upper(pg_temp.clean_text(s.itemid)) as label
  from legacy.itemaudit s
 where pg_temp.clean_text(s.itemid) is not null;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.itemaudit', s.itemid,
       'Copy audit log labels only identify hard-deleted Copies', to_jsonb(s)
  from legacy.itemaudit s
 order by s.itemid collate "C";

create temp table rental_candidate on commit drop as
with labelled as (
  select
    s.itemid as source_key,
    upper(pg_temp.clean_text(s.itemid)) as label,
    to_jsonb(s) as source_row
  from legacy.rental s
),
classified as (
  select
    l.*,
    case
      when c.label is not null then 'existing'
      when a.label is not null then 'hard-deleted'
      -- Including a Rental with no label.
      else 'never a Copy'
    end as copy_kind,
    case
      when c.label is not null then catalogued.title_number
      -- The history-only exception to "labels are free text": the Title number a hard-deleted
      -- Copy's label starts with, written as the shop writes Title numbers.
      when a.label is not null then named.title_number
    end as title_number
  from labelled l
  left join copy_title c on c.label = l.label
  left join public.title catalogued on catalogued.title_number = c.title_number
  left join audited_label a on a.label = l.label
  left join public.title_merge m
    on m.old_title_number::text = substring(l.label from '^([0-9]+)-')
  left join public.title named
    on named.title_number::text
     = coalesce(m.surviving_title_number::text, substring(l.label from '^([0-9]+)-'))
)
select
  k.*,
  case when k.title_number is not null then rule.attribution end as attribution,
  case when k.title_number is null then rule.unattributable end as drop_rule
from classified k
join (values
  ('existing',
   'Rental of an existing Copy, through its Release',
   'Unattributable Rental: its Copy''s Title is not in the catalogue'),
  ('hard-deleted',
   'Rental of a hard-deleted Copy, by its label''s Title number',
   'Unattributable Rental: its hard-deleted Copy''s label names no Title'),
  ('never a Copy',
   null,
   'Unattributable Rental: its label was never a Copy''s')
) as rule (copy_kind, attribution, unattributable) using (copy_kind);

insert into pipeline.attributed_rental (source_table, attribution, title_number, rentals)
select 'legacy.rental', attribution, title_number, count(*)
  from rental_candidate
 where drop_rule is null
 group by attribution, title_number
 order by attribution, title_number;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.rental', source_key, drop_rule, source_row
  from rental_candidate
 where drop_rule is not null
 order by source_key collate "C";

-- The 1997–2001 system's Rentals name their Title by its number: its Movie_number became the
-- Title number.
create temp table pre_2001_rental_candidate on commit drop as
select
  s.tape_number as source_key,
  t.title_number,
  case
    when t.title_number is null
      then 'Unattributable pre-2001 Rental: its Title number is not a Title'
  end as drop_rule,
  to_jsonb(s) as source_row
from legacy.rent s
left join public.title_merge m on m.old_title_number::text = pg_temp.clean_text(s.movie_number)
left join public.title t
  on t.title_number::text
   = coalesce(m.surviving_title_number::text, pg_temp.clean_text(s.movie_number));

insert into pipeline.attributed_rental (source_table, attribution, title_number, rentals)
select 'legacy.rent', 'Pre-2001 Rental, by its Title number', title_number, count(*)
  from pre_2001_rental_candidate
 where drop_rule is null
 group by title_number
 order by title_number;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.rent', source_key, drop_rule, source_row
  from pre_2001_rental_candidate
 where drop_rule is not null
 order by source_key collate "C";

update public.title t
   set all_time_rental_count = n.rentals
  from (
    select title_number, sum(rentals) as rentals
      from pipeline.attributed_rental
     group by title_number
  ) n
 where n.title_number = t.title_number;
