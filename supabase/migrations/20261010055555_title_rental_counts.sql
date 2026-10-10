-- The fifth slice of the clean catalogue: popularity. Each Title's all-time rental count, built
-- from the shop's whole rental history so the website can offer a "most popular" signal that
-- identifies no one.

alter table public.title
  add column all_time_rental_count integer not null default 0,
  add constraint title_all_time_rental_count_is_not_negative check (all_time_rental_count >= 0);

-- Public read-only, with the rest of the Title.
comment on column public.title.all_time_rental_count is
  'How many times the Title has been rented, on any Copy, since the shop''s records began in '
  '1997. A count only: it says nothing about who rented it.';

-- Pipeline bookkeeping: the rentals each run counted toward each Title, so reconciliation can
-- account for every extracted rental row.
create table pipeline.attributed_rental (
  id bigint generated always as identity primary key,
  source_table text not null,
  -- How the rentals were attributed to the Title, e.g. through their Copy's Release.
  attribution text not null,
  title_number integer not null,
  rentals integer not null
);

comment on table pipeline.attributed_rental is
  'How many rentals of each source table the transform counted toward each Title, and how.';
