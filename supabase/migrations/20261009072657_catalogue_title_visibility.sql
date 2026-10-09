-- The fourth slice of the clean catalogue: what the public catalogue may know of a Title's
-- Copies. Derived from the Copies on every read and never stored, so it can't drift from them.

-- Not security_invoker: it reads Copies with its owner's rights, so the API roles see what it
-- derives and still can't read the Copies themselves. That is why Supabase's Security Advisor
-- lists it as a Security Definer View.
create view public.title_visibility with (security_invoker = false) as
select
  t.title_number,
  count(c.id) > 0 as publicly_visible,
  max(c.bought_date) as latest_bought_date
from public.title t
left join public.release r on r.title_number = t.title_number
-- Only the Copies that make the Title visible, for its latest bought date too: a Copy the
-- public can't rent doesn't make its Title new to rent.
left join public.copy c
  on c.release_id = r.id
 and c.copy_state_code = 'in_stock'
 and not c.hidden_from_public
group by t.title_number;

comment on view public.title_visibility is
  'Whether each Title is publicly visible, and when the shop last bought a Copy that makes it so.';
comment on column public.title_visibility.publicly_visible is
  'The Title has at least one in-stock Copy that isn''t hidden from the public.';
comment on column public.title_visibility.latest_bought_date is
  'The latest bought date of the Copies that make the Title publicly visible; null if it isn''t. '
  '"New to rent" is a window on it, which is the website''s to choose.';

-- The view reaches a Title's Copies through their Release.
create index copy_release_id_idx on public.copy (release_id);

-- Public read-only.
grant select on public.title_visibility to anon, authenticated;
