-- Deleted Categories stay deleted (ADR-0010). The transform no longer recreates a placeholder
-- Category for each code legacy Titles use that legacy has no Category for: it drops their links,
-- as the old system never showed them. So no Category is a placeholder, and the mark goes.

-- The transform writes every Category anew on each load (ADR-0006), but a database loaded before
-- this migration still holds the placeholders and their Titles' links to them.
delete from public.title_category
 where category_code in (select code from public.category where placeholder);
delete from public.category where placeholder;

alter table public.category drop column placeholder;
