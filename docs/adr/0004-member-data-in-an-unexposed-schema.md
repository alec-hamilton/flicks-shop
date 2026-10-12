# Member data lives in a schema the API doesn't serve

Supabase's usual pattern puts every table in the API-exposed `public` schema and protects it with row level security. We do that for the catalogue, which is meant to be public. Member data (Members, Rentals, notes and Balance entries) goes in a separate schema that the Data API doesn't serve at all. Members will eventually log in and rent from the website. When they do, they get a small set of purpose-built server functions in the app (ADR-0005), not Data API access ("my profile", "my rentals", "my balance", "have I rented this?", "rent this Copy"), each limited to the signed-in Member. Staff tools reach the schema from server code.

## Considered Options

- **Member tables in `public`, behind row level security.** This is the standard Supabase approach. The browser queries tables directly, and live updates are easy. Rejected: once Members log in, "authenticated" no longer means Staff. Every policy would then have to tell Staff from Members, and each Member's rows from everyone else's. One wrong policy exposes 83k people's details. The current website already shows how that goes wrong: any signed-in user can edit its catalogue. And renting needs server-side rules anyway, because availability, the Rental and the Balance entry have to change together.

## Consequences

- `load` copies the member schema as well as `public`.
- The access test asserts that the member schema has no grants to the public or authenticated roles.
- Live updates and typed client queries on member data need extra setup.
- Moving tables between schemas is cheap now, before any app exists, and costlier afterwards.
