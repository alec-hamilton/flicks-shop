# The shop's data replaces the website's catalogue

The public website (`flicks-fe`) has its own Supabase catalogue. It was loaded from the shop's data around March 2025 and has been edited separately since. It has no Releases or Copies, and 528 of its title numbers now point at a different film than the shop's. We retire it: the shop's data becomes the single source of truth for the catalogue. The new schema lives in a **new** Supabase project, production, in London (eu-west-2). The website's front end is pointed at it as the final step of the migration, and the old project is then deleted.

## Consequences

- The only things salvaged from the website database are its TMDB poster paths, news and featured items.
- The OMDb poster links are dropped. A seeding script matches every Title to TMDB and stores its TMDB ID, so posters and details can be refreshed later. Uncertain matches go to a review list.
- The 210 titles edited on the website after it was loaded are listed for a human to check.
- For the 528 clashing title numbers, existing public links (e.g. `/movie/26`) will show a different film after the switch. We accept this because the Title number is printed on every Copy label and must stay stable.
- The live website keeps running on its old project, untouched, until the switch.
