-- Language: legacy.language -> public.language, then the Languages of each Title.
--
-- Overrides apply in a fixed order (overrides/README.md), and this step holds the Language
-- decisions' slot, after the junk and keep decisions of the Title step.

-- Codes are trimmed and uppercased. Legacy codes that only differed by case or trailing spaces
-- (one row in SQL Server's eyes) collapse into one Language. The row whose code was already
-- normalised is kept; otherwise the first by raw code.
create temp table language_candidate on commit drop as
select
  s.languageid as source_key,
  pg_temp.clean_code(s.languageid) as code,
  pg_temp.clean_text(s.description) as description,
  row_number() over (
    partition by pg_temp.clean_code(s.languageid)
    order by s.languageid = pg_temp.clean_code(s.languageid) desc,
             s.languageid collate "C",
             s.description collate "C"
  ) as rank,
  to_jsonb(s) as source_row
from legacy.language s;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.language', source_key, 'Language code is blank or a placeholder', source_row
  from language_candidate
 where code is null
 order by source_key collate "C", rank;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.language', source_key,
       'Duplicate Language code once trimmed and uppercased', source_row
  from language_candidate
 where code is not null and rank > 1
 order by code, rank;

-- The ISO 639-1 code stays empty: website salvage fills it in.
insert into public.language (code, description)
select code, description
  from language_candidate
 where code is not null and rank = 1;

select pg_temp.list_case_and_spacing_collisions(
  'Language', 'language_candidate', 'public.language');

-- Title Language: legacy.spoken -> public.title_language.
--
-- Languages belong to Titles, not Releases. Each legacy Language row names a Release and is
-- lifted to that Release's Title, so a Title's Languages are the union across its Releases.
-- Its main Language is the one most of its Releases mark as main. A tie goes to the one the
-- lowest-numbered Release marks, and within a Release to its first row. Where none is marked,
-- it is the first row's of the lowest-numbered Release.
--
-- Titles whose Releases leave the main Language in doubt go on the "Language disagreements"
-- review list, for the developer, with that computed main Language as the default: their
-- Releases mark more than one Language as main, or mark none while giving more than one.
--
-- A merged Title's Releases are its survivor's, so they give it their Languages too. A surviving
-- Title keeps its own main Language: only its own Releases count toward it, unless they give it
-- no Language, when those of the Titles merged into it do.

create temp table language_row_candidate on commit drop as
with cleaned as (
  select
    s.id as source_key,
    pg_temp.clean_number(s.releaseid) as legacy_release_id,
    pg_temp.clean_code(s.languageid) as language_code,
    -- The old system only counts a flag that is set.
    coalesce(s.isprimary, false) as marked_main,
    to_jsonb(s) as source_row
  from legacy.spoken s
),
checked as (
  select
    c.*,
    r.id as release_id,
    r.title_number,
    -- The Release is the Title's own, rather than a merged Title's.
    r.legacy_title_number = r.title_number as of_own_release,
    r.format_code,
    case
      when c.legacy_release_id is null then null
      -- The old system hard-deleted the Release and kept its Language rows.
      when r.id is null then 'Language of a deleted Release'
      when r.created_by_bug then 'Language of a Release an old-system bug created'
      when r.of_dropped_junk_title then 'Language of a dropped junk Title'
    end as release_drop_rule,
    -- The first constraint of public.title_language the row breaks, if any. A rejected Release
    -- whose Title is in the catalogue still gives that Title its Languages.
    case
      when c.legacy_release_id is null then 'Language row has no Release'
      when r.id is null or r.created_by_bug or r.of_dropped_junk_title then null
      when not exists (select 1 from public.title t where t.title_number = r.title_number)
        then 'Release''s Title is not in the catalogue'
      when c.language_code is null then 'Language row has no Language'
      when not exists (select 1 from public.language l where l.code = c.language_code)
        then 'Language code is not a Language'
    end as reject_reason
  from cleaned c
  left join release_candidate r on r.id = c.legacy_release_id
),
lifted as (
  select
    k.*,
    -- It gives its Release's Title a Language and counts toward the Title's main Language,
    -- whether or not it is the row written.
    k.release_drop_rule is null and k.reject_reason is null as lifted
  from checked k
)
select
  l.source_key,
  l.release_id,
  l.title_number,
  l.format_code,
  l.language_code,
  l.marked_main,
  l.lifted,
  -- It counts toward its Title's main Language: the Title's own Releases count if any of them
  -- gives it a Language, otherwise those of the Titles merged into it.
  l.lifted
    and (l.of_own_release
         or not bool_or(l.of_own_release) filter (where l.lifted)
                  over (partition by l.title_number)) as decides_main,
  case
    when l.release_drop_rule is not null then l.release_drop_rule
    -- A Title has each Language once, however many of its Releases give it. The row written is
    -- the first by Release number, then by legacy row ID.
    when l.lifted
     and row_number() over (
           partition by l.lifted, l.title_number, l.language_code
           order by l.release_id, l.source_key
         ) > 1
      then 'Duplicate Language of the same Title'
  end as drop_rule,
  l.reject_reason,
  l.source_row
from lifted l;

insert into pipeline.rejected_row (source_table, source_key, reason, source_row)
select 'legacy.spoken', source_key::text, reject_reason, source_row
  from language_row_candidate
 where reject_reason is not null
 order by source_key;

insert into pipeline.dropped_row (source_table, source_key, rule, source_row)
select 'legacy.spoken', source_key::text, drop_rule, source_row
  from language_row_candidate
 where drop_rule is not null
 order by source_key;

-- Each of a Title's Languages: whether the Releases that count toward its main Language give it,
-- how many of them mark it as main, and its first row, by Release number then legacy row ID,
-- among those marking it main and among all.
create temp table title_language_candidate on commit drop as
select
  title_number,
  language_code,
  bool_or(decides_main) as decides_main,
  count(distinct release_id) filter (where decides_main and marked_main)
    as releases_marking_main,
  min(array[release_id, source_key]) filter (where decides_main and marked_main)
    as first_row_marking_main,
  min(array[release_id, source_key]) filter (where decides_main) as first_row
from language_row_candidate
where lifted
group by title_number, language_code;

-- Each Title's main Language as the Releases that count toward it have it, and whether they leave
-- it in doubt.
create temp table computed_main_language on commit drop as
select distinct on (title_number)
  title_number,
  language_code,
  languages_marked_main > 1 or (languages_marked_main = 0 and languages > 1) as in_doubt
from (
  select
    c.*,
    count(*) filter (where releases_marking_main > 0) over (partition by title_number)
      as languages_marked_main,
    count(*) over (partition by title_number) as languages
  from title_language_candidate c
  where c.decides_main
) c
order by title_number, releases_marking_main desc, first_row_marking_main nulls last, first_row;

insert into pipeline.review_list_row (list, facts, default_decision)
select
  'language-disagreements',
  jsonb_build_object(
    'Title number', t.title_number,
    'Name', t.name,
    'Languages', (
      select string_agg(
               concat_ws(' ', c.language_code, '(' || l.description || ')'), ', '
               order by c.language_code)
        from title_language_candidate c
        join public.language l on l.code = c.language_code
       where c.title_number = m.title_number),
    'Main Language by Release', (
      select string_agg(
               format('%s: %s', concat_ws(' ', r.release_id, r.format_code),
                      coalesce(r.marked_main, 'none')),
               '; ' order by r.release_id)
        from (
          select
            release_id,
            format_code,
            string_agg(distinct language_code, ', ' order by language_code)
              filter (where marked_main) as marked_main
          from language_row_candidate
          where lifted and title_number = m.title_number
          group by release_id, format_code
        ) r)
  ),
  m.language_code
from computed_main_language m
join public.title t using (title_number)
where m.in_doubt
order by m.title_number;

-- Language decisions (overrides/language-disagreements.csv), in their slot of the override
-- order: each sets a Title's main Language to one of its Languages, whether or not the Title is
-- on the list. An invalid decision is recorded and fails the run; it decides nothing.
create temp table language_decision on commit drop as
select
  d.*,
  case
    when tm.old_title_number is not null
      then format('Title %s is merged into Title %s', d.title_number, tm.surviving_title_number)
    when not exists (select 1 from public.title t where t.title_number = d.title_number)
      then format('Title %s is not in the catalogue', d.title_number)
    when not exists (select 1 from public.language l where l.code = d.language_code)
      then format('Language code "%s" is not a Language', d.language_code)
    when languages.codes is null
      then format('Title %s has no Languages', d.title_number)
    when not d.language_code = any (languages.codes)
      then format(
        'Language %s is not one of Title %s''s Languages: %s',
        d.language_code, d.title_number, array_to_string(languages.codes, ', '))
  end as problem
from override_language_decision d
left join public.title_merge tm on tm.old_title_number = d.title_number
cross join lateral (
  select array_agg(c.language_code order by c.language_code) as codes
    from title_language_candidate c
   where c.title_number = d.title_number
) languages;

insert into pipeline.invalid_override (file, row_in_file, problem)
select file, row_in_file, problem
  from language_decision
 where problem is not null
 order by file, row_in_file;

-- Valid rows deciding the same Title agree, so each Title takes one decision.
create temp table main_language on commit drop as
select m.title_number, coalesce(d.language_code, m.language_code) as language_code
  from computed_main_language m
  left join (
    select distinct title_number, language_code from language_decision where problem is null
  ) d using (title_number);

insert into public.title_language (title_number, language_code, is_main)
select c.title_number, c.language_code, c.language_code = m.language_code
  from title_language_candidate c
  join main_language m using (title_number)
 order by c.title_number, c.language_code;
