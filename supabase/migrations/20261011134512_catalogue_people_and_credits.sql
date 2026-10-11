-- The eighth slice of the clean catalogue: the people credited on Titles, and their Roles.

create table public.role (
  id integer primary key,
  description text,
  title_verb text,
  person_verb text,
  placeholder boolean not null
);

comment on table public.role is
  'What someone credited on a Title did (Director, Star, Screenplay...), keyed by its legacy '
  'Role ID.';
comment on column public.role.title_verb is
  'Heads a person''s Titles in this Role, e.g. Director of. Legacy TitleVerb.';
comment on column public.role.person_verb is
  'Heads a Title''s people in this Role, e.g. Directed by. Legacy PersonVerb.';
comment on column public.role.placeholder is
  'Recreated for a Role ID legacy credits use but legacy has no Role for. Its description is the '
  'old system''s name for it where known, or a reviewer''s name for it.';

create table public.person (
  -- The legacy Person ID, so override files can name a person on every run.
  id integer primary key,
  forenames text,
  surname text,
  pseudonyms text,
  biography text,
  constraint person_has_a_name
    check (btrim(coalesce(forenames, '') || coalesce(surname, '')) <> '')
);

comment on table public.person is
  'Someone credited on Titles: an actor, director, writer and so on. Keyed by their legacy '
  'Person ID.';
comment on column public.person.pseudonyms is
  'Other names they go by or are spelled as, as legacy wrote them.';

create table public.credit (
  title_number integer not null references public.title (title_number),
  person_id integer not null references public.person (id),
  role_id integer not null references public.role (id),
  billing_order integer,
  character_name text,
  primary key (title_number, person_id, role_id),
  constraint credit_billing_order_is_positive check (billing_order > 0)
);

comment on table public.credit is
  'A person credited on a Title in one Role. A person has at most one credit per Title and Role.';
comment on column public.credit.billing_order is
  'Its place in the Title''s billing, 1 first. Legacy Rank.';
comment on column public.credit.character_name is 'Who they played. Legacy Rolename.';

-- A person's page finds their Titles.
create index credit_person_id_idx on public.credit (person_id);

-- Public read-only.
alter table public.role enable row level security;
alter table public.person enable row level security;
alter table public.credit enable row level security;

create policy "Roles are public" on public.role
  for select to anon, authenticated using (true);
create policy "People are public" on public.person
  for select to anon, authenticated using (true);
create policy "Credits are public" on public.credit
  for select to anon, authenticated using (true);

grant select on public.role, public.person, public.credit to anon, authenticated;
