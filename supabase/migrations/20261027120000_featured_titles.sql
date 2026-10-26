-- Featured Titles: the Titles Staff pick for the website's home page, in the order they set. Staff
-- feature a Title from its page and reorder or clear the list from the Website page. A Title stays
-- on the list while it isn't publicly visible, and the home page leaves it out until it is again.
-- The old website's picks aren't carried over, so the transform loads it empty.

create table public.featured_title (
  title_number integer primary key references public.title (title_number),
  position integer not null,
  -- Checked at commit, so a transaction can reorder the list.
  constraint featured_title_position_is_unique unique (position)
    deferrable initially deferred,
  constraint featured_title_position_is_positive check (position > 0)
);

comment on table public.featured_title is
  'The Titles Staff pick for the website''s home page, which shows those publicly visible, in '
  'order.';
comment on column public.featured_title.position is
  'Its place in the list, 1 first.';

-- Public read-only, as the home page shows it. Staff read and write it, as every table in public.
alter table public.featured_title enable row level security;

create policy "Featured Titles are public" on public.featured_title
  for select to anon, authenticated using (true);

grant select on public.featured_title to anon, authenticated;

grant select, insert, update, delete on public.featured_title to shop_staff;

create policy "Staff read and write" on public.featured_title
  for all to shop_staff using (true) with check (true);
