-- The Title merge map becomes public read-only, so the public website, which reads only what
-- anon reads (ADR-0005, ADR-0011), redirects a merged Title's old links to the Title that
-- survives it. It holds Title numbers and nothing else.

create policy "Title merges are public" on public.title_merge
  for select to anon, authenticated using (true);

grant select on public.title_merge to anon, authenticated;
