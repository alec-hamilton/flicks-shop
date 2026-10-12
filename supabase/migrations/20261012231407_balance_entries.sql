-- Balance entries, and each Member's Balance as the sum of them, so every change to a Balance is
-- explainable. The transform writes only opening entries: each Member's legacy Balance, without
-- the till transactions behind it. Unexposed like the rest of the member schema (ADR-0004).

create table shop.balance_entry (
  id bigint generated always as identity primary key,
  member_id integer not null references shop.member (id),
  kind text not null,
  -- Negative means the Member owes.
  amount_pence integer not null,
  occurred_at timestamptz not null,
  note text,
  constraint balance_entry_kind_is_known
    check (kind in ('opening', 'charge', 'payment', 'adjustment'))
);

comment on table shop.balance_entry is
  'One charge, payment or adjustment on a Member''s Balance, or the opening entry that carried '
  'their legacy Balance over.';
comment on column shop.balance_entry.kind is
  'opening (the Member''s legacy Balance), charge, payment or adjustment.';
comment on column shop.balance_entry.amount_pence is
  'What the entry adds to the Member''s Balance, in pence. Negative means the Member owes.';
comment on column shop.balance_entry.occurred_at is
  'When it happened. An opening entry is dated at the legacy data''s as-of time.';

-- A Member's legacy Balance carries over once.
create unique index balance_entry_one_opening_per_member
  on shop.balance_entry (member_id) where kind = 'opening';

-- The Balance view sums a Member's entries.
create index balance_entry_member_id_idx on shop.balance_entry (member_id);

-- security_invoker, so whoever reads it sees only the entries they could read themselves.
create view shop.balance with (security_invoker = true) as
select
  m.id as member_id,
  coalesce(sum(e.amount_pence), 0)::integer as balance_pence
from shop.member m
left join shop.balance_entry e on e.member_id = m.id
group by m.id;

comment on view shop.balance is
  'Each Member''s Balance: the sum of their Balance entries, 0 if they have none.';
comment on column shop.balance.balance_pence is
  'In pence. Negative means the Member owes.';

-- Not served: no policy, no grant.
alter table shop.balance_entry enable row level security;
