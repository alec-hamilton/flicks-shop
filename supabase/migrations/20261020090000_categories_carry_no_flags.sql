-- Categories carry none of the old system's flags: whether the old site listed one first among
-- the Categories to browse (legacy Display), among the Staff favourites (legacy StaffFave), or
-- whether its Titles were adult, kept out of a Member's rental history. Nothing read them, and
-- the shop doesn't want them.

alter table public.category
  drop column shown_in_browse,
  drop column staff_favourite,
  drop column adult;
