-- Used Title numbers: legacy.title, legacy.movie, legacy.rent, legacy.item, legacy.itemaudit,
-- legacy.rental and website.titles -> public.used_title_number.
--
-- A Title number is never given to a second Title, so the admin gives a Title none the old data
-- carried: a legacy Title's, whatever the transform did with it, a Title's in the 1997–2001
-- system, one on a Copy label, including a Copy the catalogue left out or the old system
-- hard-deleted, one with Rentals, from 1997 on, and one with a page on the old website. The list
-- holds those no Title or merged Title has, which the catalogue and the merge map hold, so it
-- follows the Title step. It reads no staging table with Member columns, so it carries nothing
-- about Members, and consumes no staging row, so reconciliation has nothing new to account for.

insert into public.used_title_number (title_number)
select carried.title_number
  from (
    select s.titleid as title_number from legacy.title s
    union
    select pg_temp.written_title_number(pg_temp.clean_text(s.movie_number)) from legacy.movie s
    union
    select pg_temp.written_title_number(pg_temp.clean_text(s.movie_number)) from legacy.rent s
    union
    select pg_temp.label_title_number(pg_temp.clean_text(s.tape_number)) from legacy.rent s
    union
    select pg_temp.label_title_number(pg_temp.clean_text(s.itemid)) from legacy.item s
    union
    -- The labels of Copies the old system hard-deleted too.
    select pg_temp.label_title_number(pg_temp.clean_text(s.itemid)) from legacy.itemaudit s
    union
    -- The Rentals from 2001 on, staged without their Members.
    select pg_temp.label_title_number(pg_temp.clean_text(s.itemid)) from legacy.rental s
    union
    select s.id from website.titles s
  ) carried
 where carried.title_number > 0
   and not exists (select 1 from public.title t where t.title_number = carried.title_number)
   and not exists (
         select 1 from public.title_merge m where m.old_title_number = carried.title_number)
 order by carried.title_number;
