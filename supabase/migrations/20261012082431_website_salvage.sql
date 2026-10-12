-- The tenth slice of the clean catalogue: what is salvaged from the retiring website database
-- (ADR-0002). TMDB poster paths, where the website's title is the same film as the Title of
-- its number, and the website's News and Featured items, copied as they are. The ISO codes of
-- Languages and Countries fill columns those tables already have.

alter table public.title
  add column tmdb_poster_path text,
  -- A file at the root of TMDB's image server, e.g. /82PkCE4R95KhHICUDF7G4Ly2z3l.jpg.
  add constraint title_tmdb_poster_path_is_a_tmdb_file_path
    check (tmdb_poster_path ~ '^/[^/\s]+$');

-- Public read-only, with the rest of the Title.
comment on column public.title.tmdb_poster_path is
  'The path of its poster on TMDB''s image server, which the website puts after an image size '
  'such as https://image.tmdb.org/t/p/w500.';

-- Copied from the website as they are, keeping their website IDs.
create table public.news_item (
  id integer primary key,
  title text not null,
  content text not null,
  -- The website shows a button only when both are set.
  button_title text,
  button_link text,
  created_at timestamptz,
  updated_at timestamptz
);

comment on table public.news_item is
  'A piece of the shop''s news the website shows, carried over from the old website.';
comment on column public.news_item.button_link is 'Where the button goes, e.g. a ticket page.';

create table public.featured_item (
  id bigint primary key,
  description text,
  created_at timestamptz,
  updated_at timestamptz
);

comment on table public.featured_item is
  'A text blurb the website features, such as the line above its featured films, carried over '
  'from the old website. Not a link to a Title.';

-- Public read-only.
alter table public.news_item enable row level security;
alter table public.featured_item enable row level security;

create policy "News items are public" on public.news_item
  for select to anon, authenticated using (true);
create policy "Featured items are public" on public.featured_item
  for select to anon, authenticated using (true);

grant select on public.news_item, public.featured_item to anon, authenticated;
