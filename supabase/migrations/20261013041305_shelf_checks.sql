-- Pipeline bookkeeping for the "Shelf checks" review list: each Rental on it and what became of
-- it, by default or by a reviewer's decision, so reconciliation can check that every open legacy
-- Rental taken as returned was on the list and ended as decided there. Like the rest of pipeline
-- this stays local.

create table pipeline.shelf_check (
  -- The legacy rental ID, as shop.rental keys Rentals.
  rental_id integer primary key,
  -- returned (at the as-of time), out or never_returned.
  decision text not null,
  -- Whether a reviewer's decision chose it, rather than the default.
  reviewed boolean not null,
  constraint shelf_check_decision_is_known
    check (decision in ('returned', 'out', 'never_returned'))
);

comment on table pipeline.shelf_check is
  'Rentals on the "Shelf checks" review list: open legacy Rentals of in-stock Copies out for two '
  'years or more, and whether each was taken as returned, kept Out or ended as Never returned.';
