# 20th Century Flicks

This is the software that runs [20th Century Flicks](https://beta.20thcenturyflicks.co.uk), a video rental shop on Christmas Steps in Bristol. It's been renting out films since 1982, still has nearly 18,000 titles on its shelves, and since 5 November 2026 it has run on this.

I built it in my spare time, as a volunteer. It replaced the ColdFusion and SQL Server system the shop had used since the early 2000s.

I took it on because I wanted a real project with real users: the Staff behind the counter and the customers in front of it. Practice apps usually have one user, the person who built them. I wanted to grow my product skills, not just my engineering, and that meant working close to the people who'd use what I made.

![A Member's Visit at the counter: two films going out, one coming back, and the Balance worked out before anything is saved](docs/screenshots/admin-visit.png)

## What's in here

**The admin** is what Staff use behind the counter. They rent films out, take them back, take payments, and look after Members and the catalogue. It looks like Windows 95 on purpose: the old system came from the Windows 2000 era, and Staff wanted something that felt just as familiar.

**The public website** is the catalogue. You can browse, search, and see what's on the shelf right now. It runs on its own, with a database login that can only read the catalogue, so nothing on it can reach anyone's personal details.

**The migration** moved everything across in one go: every Member and their Balance, Rentals going back to 1997, and what was worth keeping from the old website. It can be rerun from scratch, and it checks its own work. It fails if a Member goes missing, if a Balance is out by a penny, or if a film ends up out to two people at once. Anything it couldn't decide by itself went on a review list for the shop.

| The website | A film's page |
| --- | --- |
| ![Browsing the catalogue](docs/screenshots/public-browse.jpg) | ![Akira's page, with what's on the shelf](docs/screenshots/public-title.jpg) |

## How it's built

- TypeScript throughout: [TanStack Start](https://tanstack.com/start) and React, on Cloudflare Workers. One app builds two Workers, the admin and the website.
- Postgres on Supabase, reached through Cloudflare Hyperdrive and queried with Kysely. Member data sits in a schema the Supabase API never serves.
- Staff sign in through Cloudflare Access. Every Staff action is a server function that checks who's asking before it touches the database.
- Tailwind with shadcn and Radix, styled twice: once as Windows 95, once in the old website's look.
- A Backup every night, encrypted with [age](https://age-encryption.org) and kept in Cloudflare R2. Each one is restored into a fresh database the same night to prove it works.
- Tests run against a real Postgres in Docker, built from the real migrations. One of them, the canary, fills a shop with marked private data, calls everything the website can call, and fails if any marker comes back.
- GitHub Actions checks pull requests and deploys main.

![A film in the admin: its Releases, its Copies, and who has them](docs/screenshots/admin-title.png)

## How I worked

I built it with Claude Code, using the workflow from [Matt Pocock's skills](https://github.com/mattpocock/skills). That's where the specs in Issues, the [ADRs](docs/adr/), the [glossary](GLOSSARY.md) and [AGENTS.md](AGENTS.md) come from.

## Running it

You'll need Node 22 and Docker.

```bash
cd app
npm install
npm test
```

The tests build their own database, so that's all they need. The dev servers need a database with the shop's data in it, and that never leaves the shop's own systems, so there isn't one here. The admin screenshots come from a throwaway database filled with made-up Members.
