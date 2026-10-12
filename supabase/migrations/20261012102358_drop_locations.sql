-- Locations go: the shop doesn't need to track where a Copy lives. Copy states are unaffected:
-- the transform still reads a Copy's legacy location and home codes for them.

alter table public.copy drop column location_code;

drop table public.location;
