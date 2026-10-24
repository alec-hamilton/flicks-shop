-- A Release on dearer terms moves to back-catalogue terms by itself, once, 6 months after the
-- shop's first Copy of it: the admin's weekly move sets its terms and records the day it moved.
-- Only adds a nullable column, which the transform leaves empty, as no imported Release has
-- moved. Public, as the rest of the Release is. shop_staff already updates Releases, under its
-- "Staff read and write" policy.

alter table public.release add column moved_to_back_catalogue_on date;

comment on column public.release.moved_to_back_catalogue_on is
  'The day in Bristol it moved to back-catalogue terms by itself, if it has. A Release moves only '
  'once, so one Staff put back on dearer terms stays on them.';
