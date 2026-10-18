-- Role: legacy.role -> public.role, with placeholders for the Role IDs credits use that legacy
-- has no Role for. Person: legacy.person -> public.person. Credit: legacy.titleperson ->
-- public.credit.
--
-- Overrides apply in a fixed order (overrides/README.md), and this step holds the credit and
-- person decisions' slot, after the junk and keep decisions of the Title step and before the
-- Language decisions. Title merges, in the Title step, and person decisions apply first, so a
-- credit decision can choose among the credits either kind of merge brings together.

insert into public.role (id, description, title_verb, person_verb, placeholder)
select
  s.roleid,
  pg_temp.clean_text(s.description),
  pg_temp.clean_text(s.titleverb),
  pg_temp.clean_text(s.personverb),
  false
from legacy.role s
order by s.roleid;

-- Placeholder Roles: one for each Role ID a credit uses that legacy has no Role for (3 and 12 in
-- the October 2026 backup), whatever the credit, so every credit's Role resolves. Each is
-- flagged. Role 3 has the name and title verb the old system's sp_load_roles created it with;
-- the others have none. A placeholder decision names one instead.
create temp table placeholder_role on commit drop as
select
  l.id,
  k.description as known_description,
  k.title_verb
from (
  select distinct pg_temp.clean_number(s.roleid) as id from legacy.titleperson s
) l
left join (
  values (3, 'Supporting', 'Supporting role in')
) as k (id, description, title_verb) using (id)
where l.id is not null
  and not exists (select 1 from public.role r where r.id = l.id);

-- Placeholder decisions (overrides/placeholder-lookups.csv), with what is wrong with each, if
-- anything. They only name Roles, which no other decision depends on, so their slot in the
-- override order doesn't matter. An invalid decision is recorded and fails the run; it decides
-- nothing.
create temp table placeholder_role_decision on commit drop as
select
  d.*,
  case
    when not exists (select 1 from placeholder_role p where p.id::text = d.code)
      then format('Role %s is not a placeholder Role', d.code)
  end as problem
from override_placeholder_decision d
where d.lookup = 'Role';

insert into pipeline.invalid_override (file, row_in_file, problem)
select file, row_in_file, problem
  from placeholder_role_decision
 where problem is not null
 order by file, row_in_file;

-- Valid rows deciding the same Role agree, so each takes one name.
insert into public.role (id, description, title_verb, person_verb, placeholder)
select p.id, coalesce(d.name, p.known_description), p.title_verb, null, true
  from placeholder_role p
  left join (
    select distinct code, name from placeholder_role_decision where problem is null
  ) d on d.code = p.id::text
 order by p.id;

-- People and their credits.
--
-- A person is in the catalogue for their credits, so one with no credits there is dropped by
-- rule. One with neither forenames nor a surname is rejected, and their credits with them. A
-- person decision can say a person duplicates another: their credits become the other's, and
-- they are dropped.

-- Each legacy credit, cleaned, with the rule it is dropped by or the first constraint of
-- public.credit it breaks, if any, short of its person being rejected.
create temp table credit_candidate on commit drop as
with cleaned as (
  select
    s.id as source_key,
    -- A merged Title's credits are its survivor's.
    coalesce(m.surviving_title_number, s.titleid) as title_number,
    pg_temp.clean_number(s.personid) as person_id,
    pg_temp.clean_number(s.roleid) as role_id,
    pg_temp.clean_number(s.rank) as billing_order,
    pg_temp.clean_text(s.rolename) as character_name,
    to_jsonb(s) as source_row
  from legacy.titleperson s
  left join public.title_merge m on m.old_title_number = s.titleid
),
checked as (
  select
    c.*,
    case
      when junk.title_number is not null then 'Credit of a dropped junk Title'
      -- Legacy credits person 0 when it credits no one.
      when c.person_id is null then 'Credit of no person'
    end as title_or_person_drop_rule,
    case
      when junk.title_number is not null or c.person_id is null then null
      when c.title_number is null then 'Credit has no Title'
      when not exists (select 1 from public.title t where t.title_number = c.title_number)
        then 'Title number is not a Title'
      when not exists (select 1 from legacy.person p where p.personid = c.person_id)
        then 'Person ID is not a person'
      when c.role_id is null then 'Credit has no Role'
      when c.billing_order <= 0 then 'Billing order is not positive'
    end as constraint_reason
  from cleaned c
  left join (
    select distinct title_number from title_candidate where drop_rule is not null
  ) junk on junk.title_number = c.title_number
)
select
  k.*,
  -- It credits its person in a Title in the catalogue, so they are in the catalogue too unless
  -- they are rejected.
  k.title_or_person_drop_rule is null and k.constraint_reason is null as credits_person
from checked k;

-- Each legacy person, cleaned, with whether they are in the catalogue before any person decision
-- and why they are rejected, if they are.
create temp table person_candidate on commit drop as
with cleaned as (
  select
    s.personid as id,
    pg_temp.clean_text(s.forenames) as forenames,
    pg_temp.clean_text(s.surname) as surname,
    pg_temp.clean_text(s.pseudonyms) as pseudonyms,
    pg_temp.clean_text(s.description) as biography,
    -- Their name ignoring case and spacing, which people who may be one person share.
    lower(regexp_replace(concat(s.forenames, s.surname), '\s', '', 'g')) as normalised_name,
    exists (
      select 1 from credit_candidate c where c.credits_person and c.person_id = s.personid
    ) as credited,
    to_jsonb(s) as source_row
  from legacy.person s
)
select
  c.*,
  -- The first constraint of public.person the row breaks, if any. One with no credits is
  -- dropped instead.
  case
    when c.credited and c.forenames is null and c.surname is null then 'Person has no name'
  end as reject_reason,
  c.credited and (c.forenames is not null or c.surname is not null) as in_catalogue
from cleaned c;

-- Person decisions (overrides/possible-duplicate-people.csv), with what is wrong with each, if
-- anything: each keeps a person apart from those with the same name, or says they duplicate
-- another. Both must be in the catalogue, and the other mustn't duplicate someone else in turn.
-- An invalid decision is recorded and fails the run; it decides nothing.
create temp table person_decision on commit drop as
with cleaned as (
  select
    d.file,
    d.row_in_file,
    d.person_id,
    case when d.decision <> 'Keep both' then d.decision::integer end as duplicate_of
  from override_person_decision d
),
checked as (
  select
    r.*,
    case
      when not exists (select 1 from person_candidate p where p.id = r.person_id and p.in_catalogue)
        then format('Person %s is not in the catalogue', r.person_id)
      when r.duplicate_of is not null
       and not exists (
             select 1 from person_candidate p where p.id = r.duplicate_of and p.in_catalogue)
        then format('Person %s is not in the catalogue', r.duplicate_of)
    end as problem
  from cleaned r
)
select
  k.file,
  k.row_in_file,
  k.person_id,
  k.duplicate_of,
  -- Valid rows deciding the same person agree, so each duplicates one person at most.
  coalesce(k.problem, (
    select distinct format('Person %s is itself a duplicate of person %s', x.person_id,
                           x.duplicate_of)
      from checked x
     where x.problem is null and x.person_id = k.duplicate_of and x.duplicate_of is not null
  )) as problem
from checked k;

insert into pipeline.invalid_override (file, row_in_file, problem)
select file, row_in_file, problem
  from person_decision
 where problem is not null
 order by file, row_in_file;

-- Each merged person and the person they duplicate.
create temp table person_merge on commit drop as
select distinct person_id, duplicate_of
  from person_decision
 where problem is null and duplicate_of is not null;

create temp table person_outcome on commit drop as
select
  p.*,
  case
    when not p.credited then 'Person with no credits in the catalogue'
    when m.person_id is not null then 'Duplicate person merged by a reviewer'
  end as drop_rule
from person_candidate p
left join person_merge m on m.person_id = p.id;

-- Credit decisions (overrides/duplicate-credits.csv), with what is wrong with each, if anything:
-- each names the credit to keep of a person's credits in a Title and Role, once person decisions
-- have merged people. An invalid decision is recorded and fails the run; it decides nothing.
create temp table credit_decision on commit drop as
select
  d.*,
  case
    when tm.old_title_number is not null
      then format('Title %s is merged into Title %s', d.title_number, tm.surviving_title_number)
    when not exists (select 1 from public.title t where t.title_number = d.title_number)
      then format('Title %s is not in the catalogue', d.title_number)
    when merged.duplicate_of is not null
      then format('Person %s is merged into person %s', d.person_id, merged.duplicate_of)
    when not exists (select 1 from person_candidate p where p.id = d.person_id and p.in_catalogue)
      then format('Person %s is not in the catalogue', d.person_id)
    when not exists (select 1 from public.role r where r.id = d.role_id)
      then format('Role %s is not a Role', d.role_id)
    when not exists (
           select 1
             from credit_candidate c
             left join person_merge m on m.person_id = c.person_id
            where c.credits_person
              and c.source_key = d.credit_id
              and (c.title_number, coalesce(m.duplicate_of, c.person_id), c.role_id)
                = (d.title_number, d.person_id, d.role_id))
      then format('Credit %s is not a credit of person %s as Role %s in Title %s',
                  d.credit_id, d.person_id, d.role_id, d.title_number)
  end as problem
from override_credit_decision d
left join public.title_merge tm on tm.old_title_number = d.title_number
left join person_merge merged on merged.person_id = d.person_id;

insert into pipeline.invalid_override (file, row_in_file, problem)
select file, row_in_file, problem
  from credit_decision
 where problem is not null
 order by file, row_in_file;

-- Each legacy credit's outcome. A person has one credit per Title and Role. Where legacy has more,
-- or a merge brings more together, the one written is the one a credit decision chooses,
-- otherwise the best-billed, then the first by legacy ID.
create temp table credit_outcome on commit drop as
with merged as (
  select
    c.source_key,
    c.title_number,
    -- A merged person's credits are the person's they duplicate.
    coalesce(m.duplicate_of, c.person_id) as person_id,
    c.role_id,
    c.billing_order,
    c.character_name,
    c.title_or_person_drop_rule,
    coalesce(
      c.constraint_reason,
      case when c.credits_person and p.reject_reason is not null then 'Person was rejected' end
    ) as reject_reason,
    -- It is the credit written, or one of its duplicates.
    c.credits_person and p.reject_reason is null as in_group,
    c.source_row
  from credit_candidate c
  left join person_candidate p on p.id = c.person_id
  left join person_merge m on m.person_id = c.person_id
),
ranked as (
  select
    k.*,
    row_number() over credit_group_order as billed_rank,
    -- Valid rows deciding the same group agree, so a group has one decided credit at most.
    row_number() over (
      credit_group
      order by k.source_key in (select credit_id from credit_decision where problem is null) desc,
               k.billing_order nulls last,
               k.source_key
    ) as written_rank
  from merged k
  window
    credit_group as (partition by k.in_group, k.title_number, k.person_id, k.role_id),
    credit_group_order as (credit_group order by k.billing_order nulls last, k.source_key)
)
select
  r.*,
  case
    when r.title_or_person_drop_rule is not null then r.title_or_person_drop_rule
    when r.in_group and r.written_rank > 1
      then 'Duplicate credit of the same Title, person and Role'
  end as drop_rule
from ranked r;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.person', id::text, drop_rule, source_row
  from person_outcome
 where drop_rule is not null
 order by id;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.person', id::text, reject_reason, source_row
  from person_outcome
 where reject_reason is not null
 order by id;

-- The legacy primary key rules out a repeated Person ID, so there is no rule for one. If it ever
-- happens, the extra row is left out here and fails reconciliation as unaccounted for.
insert into public.person (id, forenames, surname, pseudonyms, biography)
select id, forenames, surname, pseudonyms, biography
  from person_outcome
 where drop_rule is null and reject_reason is null
 order by id
on conflict (id) do nothing;

-- People added after cutover are numbered after every legacy one, written or not, so none takes a
-- legacy Person ID. Marked as used up to the highest, so load copies it to the target too.
select setval(pg_get_serial_sequence('public.person', 'id'), max(personid))
  from legacy.person
having max(personid) is not null;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.titleperson', source_key::text, reject_reason, source_row
  from credit_outcome
 where reject_reason is not null
 order by source_key;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.titleperson', source_key::text, drop_rule, source_row
  from credit_outcome
 where drop_rule is not null
 order by source_key;

insert into public.credit (title_number, person_id, role_id, billing_order, character_name)
select title_number, person_id, role_id, billing_order, character_name
  from credit_outcome
 where drop_rule is null and reject_reason is null
 order by title_number, person_id, role_id;

-- The "Possible duplicate people" review list, for Dave or staff: the people in the catalogue
-- before any person decision whose names are the same, ignoring case and spacing, kept apart by
-- default. Their credits are their own, whatever a decision merges, with the most rented Titles
-- as examples.
create temp table person_credit on commit drop as
select distinct person_id, title_number, role_id
  from credit_candidate
 where credits_person;

insert into pipeline.review_list_row (list, facts, default_decision)
select
  'possible-duplicate-people',
  jsonb_build_object(
    'Person ID', p.id,
    'Name', concat_ws(' ', p.forenames, p.surname),
    'Pseudonyms', p.pseudonyms,
    'Same name as', p.same_name_as,
    'Credits', (select count(*) from person_credit c where c.person_id = p.id),
    'Example credits', (
      select string_agg(
               format('%s %s%s, %s', e.title_number, e.name, ' (' || e.year_made || ')',
                      e.role),
               '; ' order by e.all_time_rental_count desc, e.title_number, e.role)
        from (
          select t.title_number, t.name, t.year_made, t.all_time_rental_count,
                 r.description as role
            from person_credit c
            join public.title t using (title_number)
            join public.role r on r.id = c.role_id
           where c.person_id = p.id
           order by t.all_time_rental_count desc, t.title_number, r.description
           limit 5
        ) e)
  ),
  'Keep both'
from (
  select
    p.*,
    (select string_agg(o.id::text, ', ' order by o.id)
       from person_candidate o
      where o.in_catalogue and o.normalised_name = p.normalised_name and o.id <> p.id
    ) as same_name_as
  from person_candidate p
  where p.in_catalogue
) p
where p.same_name_as is not null
order by p.normalised_name, p.id;

-- The "Duplicate credits" review list, for Dave or staff: each group of credits of the same
-- person in the same Title and Role, best-billed first, with that one as the default whatever a
-- decision chooses.
insert into pipeline.review_list_row (list, facts, default_decision)
select
  'duplicate-credits',
  jsonb_build_object(
    'Title number', c.title_number,
    'Name', t.name,
    'Person ID', c.person_id,
    'Person', concat_ws(' ', p.forenames, p.surname),
    'Role ID', c.role_id,
    'Role', r.description,
    'Credits', string_agg(
      format('%s (%s)', c.source_key,
             concat_ws(', ', coalesce('billed ' || c.billing_order, 'unbilled'),
                       'as ' || c.character_name)),
      '; ' order by c.billed_rank)
  ),
  min(c.source_key) filter (where c.billed_rank = 1)::text
from credit_outcome c
join public.title t using (title_number)
join public.person p on p.id = c.person_id
join public.role r on r.id = c.role_id
where c.in_group
group by c.title_number, t.name, c.person_id, p.forenames, p.surname, c.role_id, r.description
having count(*) > 1
order by c.title_number, c.person_id, c.role_id;

-- The "Placeholder lookups" review list, for the developer: each placeholder Role, with the name
-- it has without a decision as the default, and its Titles, the most rented first, to help name
-- it.
insert into pipeline.review_list_row (list, facts, default_decision)
select
  'placeholder-lookups',
  jsonb_build_object(
    'Lookup', 'Role',
    'Code', p.id,
    'Name from', case when p.known_description is not null then 'Old system''s sp_load_roles' end,
    'Titles', (select count(distinct c.title_number) from public.credit c where c.role_id = p.id),
    'Example Titles', (
      select string_agg(format('%s %s', e.title_number, e.name), '; '
                        order by e.all_time_rental_count desc, e.title_number)
        from (
          select t.title_number, t.name, t.all_time_rental_count
            from public.title t
           where exists (
                   select 1 from public.credit c
                    where c.role_id = p.id and c.title_number = t.title_number)
           order by t.all_time_rental_count desc, t.title_number
           limit 5
        ) e)
  ),
  coalesce(p.known_description, '')
from placeholder_role p
order by p.id;
