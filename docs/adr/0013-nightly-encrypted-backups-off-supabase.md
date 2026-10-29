# Nightly encrypted Backups off Supabase

From cutover, production holds the only copy of the shop's data, and Supabase's own daily backups share its fate: deleting the project deletes them, an unpaid bill pauses it, a lost login can't be recovered, and Supabase's terms make backups the customer's job. So each night a GitHub Actions job takes a Backup. It dumps the data of `public`, `shop` and `supabase_migrations` as a read-only role, encrypts the dump with `age` to two keys, the shop's and the developer's, and uploads it to an R2 bucket in the EU, in the Workers' Cloudflare account, which locks each Backup for 30 days and deletes it at 31. The run then restores the dump into a throwaway database built from the migrations and compares every table's row count with production's, and the admin's status bar shows when the last Backup was taken, warning once it is over 26 hours old.

## Considered Options

- **Supabase's daily backups alone.** Rejected for the reasons above: nothing outside the project, account and bill holds a copy.
- **Point-in-time recovery.** Rejected for now: about $105 a month more for a 355 MB database, well under the 4 GB at which Supabase suggests it, and its copies live in the project too.
- **A copy on a USB stick.** Left to the shop, but discouraged: a stick is easy to lose, it keeps deleted notes and erased Members longest, and Staff couldn't restore from it.
- **Dumping from a Cloudflare Container** started by the admin Worker's cron, so the unencrypted dump never leaves Cloudflare. Rejected: a newer product and more code of our own, where GitHub Actions is the route Supabase documents. The cost accepted: GitHub becomes a processor of member data while the job runs.
- **A full dump, schema and data.** Rejected: a dump of these schemas leaves out the extensions and roles the migrations create, which a restore would then make by hand. A data-only dump restored over the migrations needs nothing else.
- **Backblaze B2 in compliance mode,** whose lock nobody can lift. Rejected for now: Cloudflare is already a processor, and the admin Worker can bind only to a bucket in its own account. The cost accepted: an administrator of that account can lift R2's lock.
- **`postgres` or `shop_staff` as the job's login.** Rejected: either would make the GitHub secret a key that writes.

## Consequences

- **A third database role, `backup_reader`** (ADR-0005), which the app never connects as. It reads every table and sequence in `public`, `shop` and `supabase_migrations`, bypassing row level security, since `shop`'s only policy is `shop_staff`'s, and writes nothing. A new table gets a grant for it, which the access test checks. Its production password is set by hand and kept only in GitHub's secrets.
- **Only the public keys go near GitHub,** so a stolen secret decrypts nothing. Either private key opens any Backup: the shop keeps its own, on paper unless it uses a password manager. Both are tested by decrypting a real Backup at setup and whenever the workflow's keys change, since the nightly check restores the dump before it is encrypted.
- **The upload comes before the check,** so a failed check never costs a night's Backup.
- **A migration PR left open overnight fails that night's check:** from cutover a migration reaches production before its PR merges, so the Backup has what main's migrations don't yet. The cure is merging promptly.
- **A restore is a developer's job.** Only loading the data is scripted, by the script the nightly check runs, which refuses a database already holding data unless told to replace it. Decrypting, bringing the target onto the Backup's migrations, setting the role passwords, which no Backup holds, and repointing Hyperdrive at a new project are done by hand.
- **Deleted notes and erased Members live on in Backups for up to 30 days** (ADR-0012), which the shop's privacy notice says. The shop's record of processing names GitHub and Cloudflare for Backups.
- **Backups start after cutover.** Until then Supabase's own are the only ones.
