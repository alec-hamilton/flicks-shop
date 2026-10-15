-- Finding Members from the admin's home screen. Each word Staff type matches a Member's
-- forenames, surname, address or email, and a run of digits their phone numbers too, whatever
-- the case and accents, and whatever spacing and punctuation phone numbers are typed or stored
-- with. Every visit searches 83k Members, so the forms searches compare are indexed: trigram
-- indexes, which serve `like '%word%'`. The search itself is the app's: these functions are the
-- exception ADR-0005 allows, since unaccent can only be indexed inside an immutable function of
-- our own, and the app's queries must name the same expressions as the indexes. In shop, so the
-- Data API never offers them.

create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- Immutable, as an index expression must be, though unaccent itself is only stable: it holds
-- while the unaccent dictionary stays as installed.
create function shop.searchable(text text) returns text
language sql
immutable
parallel safe
set search_path = ''
return lower(extensions.unaccent('extensions.unaccent'::regdictionary, text));

comment on function shop.searchable(text) is
  'Text as a search compares it: lowercase, without accents.';

-- Separated by spaces, which no word typed contains, so a word can't match across two of them.
create function shop.member_search_text(
  forenames text,
  surname text,
  address text,
  email text
) returns text
language sql
immutable
parallel safe
set search_path = ''
return shop.searchable(
  coalesce(forenames, '') || ' ' || coalesce(surname, '') || ' ' || coalesce(address, '') || ' '
    || coalesce(email, '')
);

comment on function shop.member_search_text(text, text, text, text) is
  'A Member''s forenames, surname, address and email, as a search compares them.';

-- Separated by spaces, so digits typed can't match across two phone numbers.
create function shop.member_phone_digits(
  home_phone text,
  work_phone text,
  mobile_phone text
) returns text
language sql
immutable
parallel safe
set search_path = ''
return regexp_replace(coalesce(home_phone, ''), '\D', '', 'g') || ' '
  || regexp_replace(coalesce(work_phone, ''), '\D', '', 'g') || ' '
  || regexp_replace(coalesce(mobile_phone, ''), '\D', '', 'g');

comment on function shop.member_phone_digits(text, text, text) is
  'A Member''s phone numbers as a search compares them: digits only.';

create index member_search_text_idx on shop.member
  using gin (shop.member_search_text(forenames, surname, address, email) extensions.gin_trgm_ops);

create index member_phone_digits_idx on shop.member
  using gin (shop.member_phone_digits(home_phone, work_phone, mobile_phone) extensions.gin_trgm_ops);
