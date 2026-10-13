-- Pipeline bookkeeping for the "Large Balances" review list: each Member whose Balance a
-- reviewer's decision set in place of their legacy Balance, and what to, so reconciliation can
-- accept it. Decisions about named Members never go in git, and like the rest of pipeline this
-- stays local.

create table pipeline.reviewed_balance (
  -- The Member's legacy ID, as shop.member keys them.
  member_id integer primary key,
  -- In pence. Negative means the Member owes.
  balance_pence integer not null
);

comment on table pipeline.reviewed_balance is
  'Members whose Balance a decision on the "Large Balances" review list set in place of their '
  'legacy Balance, and what it set it to.';
