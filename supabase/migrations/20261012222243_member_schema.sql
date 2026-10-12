-- The member schema (ADR-0004), starting with Members. Member data is personal data, so the
-- Data API never serves this schema: it is not among the API's exposed schemas
-- (supabase/config.toml), and no API role is granted usage on it or privileges on its tables.
-- Row level security is on anyway, with no policies, so a grant made by mistake exposes no rows.
-- The app's roles, and the policies that let Staff in, come with the admin (ADR-0005). The
-- transform rebuilds every table here on each run.

create schema shop;

comment on schema shop is
  'Member data: Members, their Balances, Rentals and notes. Never served by the Data API.';

create table shop.member (
  -- The legacy member ID, kept so Rentals and notes stay traceable to the legacy backup.
  id integer primary key,
  member_number integer not null,
  forenames text,
  surname text,
  address text,
  home_phone text,
  work_phone text,
  mobile_phone text,
  -- Not unique: families share one.
  email text,
  join_date date,
  address_confirmed_date date,
  email_confirmed_date date,
  student_until date,
  special_terms_pence integer,
  left_off_overdue_report boolean not null,
  constraint member_number_is_unique unique (member_number),
  constraint member_special_terms_are_not_negative check (special_terms_pence >= 0)
);

comment on table shop.member is
  'A customer registered with the shop who can rent Copies. Once a member, always a member '
  '(ADR-0003).';
comment on column shop.member.id is
  'The internal key: the legacy member ID. Not shown to Members or Staff.';
comment on column shop.member.member_number is
  'The number on the Member''s card that identifies them. Legacy CardId.';
comment on column shop.member.address is 'One free-text block, its lines as written.';
comment on column shop.member.student_until is 'The date the Member is a student until.';
comment on column shop.member.special_terms_pence is
  'The Member''s own rental price, which replaces the Release''s whenever they rent. Null for '
  'none.';
comment on column shop.member.left_off_overdue_report is
  'Excused by the shop: the Member''s overdue Rentals are left off the overdue report.';

-- Not served: no policy, no grant.
alter table shop.member enable row level security;
