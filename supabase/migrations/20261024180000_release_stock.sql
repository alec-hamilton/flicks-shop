-- What the public website shows of each Release's stock on its Title's page (ADR-0011): how many
-- of its Copies the public can rent, how many of those are On the shelf, and when the Out ones are
-- due back. Derived on every read and never stored, like title_visibility.

-- Not security_invoker, like title_visibility: it reads Copies and Rentals with its owner's
-- rights, so the API roles see what it derives and still can't read a Copy, a Rental or a Member.
-- It calls no function of the time, so Hyperdrive caches it: what has passed is the app's to work
-- out, from the request's time.
create view public.release_stock with (security_invoker = false) as
select
  -- The Title too, so a Title's page filters on a column of the grouping and reads only its own
  -- Copies: a filter on the Release's Title through a join reaches the view only after it has
  -- grouped every Copy.
  r.title_number,
  r.id as release_id,
  count(*)::integer as copies,
  (count(*) filter (where out.id is null))::integer as on_the_shelf,
  -- Days in Bristol, whatever time of day each is due, as the admin shows them. `at time zone`
  -- with a named zone is immutable, unlike a cast of the moment to a date.
  coalesce(
    array_agg((out.due_at at time zone 'Europe/London')::date order by out.due_at)
      filter (where out.due_at is not null),
    '{}'
  ) as due_dates
from public.copy c
join public.release r on r.id = c.release_id
-- A Copy that is Out keeps its in-stock Copy state, so it counts, and its Title stays publicly
-- visible.
left join shop.rental out on out.copy_id = c.id and out.ending is null
where c.copy_state_code = 'in_stock'
  and not c.hidden_from_public
group by r.id;

comment on view public.release_stock is
  'Each Release with a Copy the public can rent: in stock and not hidden, On the shelf or Out.';
comment on column public.release_stock.copies is
  'How many of its Copies are in stock and not hidden.';
comment on column public.release_stock.on_the_shelf is
  'How many of those are On the shelf: not Out.';
comment on column public.release_stock.due_dates is
  'The Due dates of those that are Out, earliest first, as days in Bristol. An imported Rental '
  'with no Due date has none here.';

-- Public read-only.
grant select on public.release_stock to anon, authenticated;
-- shop_staff reads every table and view in public (ADR-0005).
grant select on public.release_stock to shop_staff;
