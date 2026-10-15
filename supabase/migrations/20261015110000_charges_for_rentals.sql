-- A charge for a Rental links to it, so a Rental's record shows what it cost: its rental price
-- when it goes out, and later its Overdue fee. Opening entries, payments and adjustments are for
-- no Rental, and the transform, which writes only opening entries, leaves the link null.

-- So a Balance entry can name a Rental together with its Member.
alter table shop.rental add constraint rental_is_one_members unique (id, member_id);

alter table shop.balance_entry add column rental_id integer;

alter table shop.balance_entry
  -- A Member is charged only for their own Rentals.
  add constraint balance_entry_rental_is_its_members
    foreign key (rental_id, member_id) references shop.rental (id, member_id),
  add constraint balance_entry_only_a_charge_is_for_a_rental
    check (rental_id is null or kind = 'charge');

comment on column shop.balance_entry.rental_id is
  'The Rental a charge is for: its rental price, or its Overdue fee. Null for a charge for '
  'nothing rented, and for every other kind of entry.';

-- A Rental's charges.
create index balance_entry_rental_id_idx on shop.balance_entry (rental_id);
