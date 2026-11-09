# Privacy requests

How the shop answers someone who asks about the personal data it holds on them: for a copy, a correction or an Erasure, or to object to being kept, and how it handles complaints. The Privacy notice, at `/privacy` on the public website, tells people they can ask. ADR-0003 keeps requests by hand, so the admin has no erase or export feature.

Staff handle requests, apart from two steps a developer takes: running the Erasure statements, and erasing Members again after a Backup is restored. The shop's record of processing, a Google Doc it keeps outside this repo, names the person responsible for requests and complaints, and holds the note of recent Erasures.

Examples here are made up. Nothing that names a Member goes in this repo, its issues or its PRs.

## Taking a request

Anyone who asks what the shop holds about them, or asks it to change or delete it, is making a request, whatever words they use and however they ask: by email, in person, by post, on the phone or on WhatsApp.

Keep the request, with the date it arrived: the email itself, the letter, or, for one made in person or on the phone, an email to the shop's own address saying who asked, for what and when. When you've checked who's asking, add that date too.

A request to restrict what the shop does with someone's data, while something is checked, is rare: pass it to the person responsible.

## Checking who's asking

Never give anyone's data to someone else. Before acting on a request, check it's from the person it's about:

- **In person:** they show their card, or you know them.
- **By email:** it comes from the email address on their Member record. Some families share one address, so if another Member has it too, check as below.
- **Otherwise:** ask them to come in, or to confirm their address and Member number.

Don't ask for more, such as a passport.

## Deadlines

Answer within a month of the later of the day the request arrived and the day you checked who's asking. A request checked on 3 March is due by 3 April.

A complicated request can take up to two months more, as long as you tell the person within the first month, and why.

Requests are free.

## Copies of their data

The Member's page in the admin shows everything the database holds about them: their details, the Copies they have Out, every Rental with its notes, the notes about them, and their Balance entries. Copy it into a document, or print it, and add what the shop's other services hold about them:

- **Stripe:** their online top-ups.
- **Acuity:** their cinema bookings.
- **Gift Up:** vouchers they bought.
- **The shop's email and WhatsApp:** their messages.

The Staff notes on the counter aren't on the Member's page, as each is about the shop rather than one Member: add any that name them.

Leave other people's details out of the copy, such as another Member named in a note or someone else in an email thread.

Give it to them the way they asked: by email to the address on their Member record, by post to their address, or in the shop. If they ask for it in a form a computer can read, copy the Member's page into a spreadsheet instead.

## Corrections

A correction is an edit to the Member's details, from Edit details on their page, which you can make on the spot once you've checked who's asking. A wrong note about the Member can be edited or deleted in a visit.

## Objections

A Member who objects to being kept on the shop's books is asking for an Erasure: they lose their Member number, their history and their Balance. Tell them so, then follow the Erasure steps.

## Erasure

### When it waits

An Erasure waits while the Member has a Copy Out, or a Balance that isn't zero, since the shop may need their details to get a Copy or money back. Tell them what's needed and that their Erasure follows once it's done. A Copy Out has to come back, or Staff end its Rental as Never returned.

### Settling the Balance

In a visit, one of:

- **They pay what they owe:** a Payment.
- **The shop waives it:** an adjustment, as a credit, saying why.
- **The shop refunds their credit:** a Payment given back, typed as a negative amount.

### The statements

A developer runs [`erasure.sql`](erasure.sql) on production, as `postgres`, since `shop_staff` can't delete a Member (ADR-0003):

```sh
psql "<production's connection string, as postgres>" -v member_number=<Member number> -f docs/privacy/erasure.sql
```

It shows who has that Member number, and goes on only when you type `yes`, so check it's the person who asked. It then deletes, in one transaction:

1. the notes on the Member and on their Rentals
2. their Balance entries, which come before the Rentals since a charge references its Rental
3. their Rentals, then the Member.

It refuses, and erases nothing, if they have a Copy Out or a Balance that isn't zero, and says how many of each it deleted once it has.

Titles' All-time rental counts are stored, not counted from Rentals, so they keep the Member's Rentals. Past Takings fall by the Member's Payments, which is expected, not a bug.

Run it on the dev target, `postgresql://postgres:postgres@127.0.0.1:54522/postgres`, only against a Member you made up for the purpose: the dev target holds real Members. Its output, like all dev target query output, stays out of git, issues and PRs.

### Staff notes

The statements don't touch the Staff notes on the counter, which aren't linked to any Member. Staff delete any that names them, from the counter.

### Records in other services

Staff delete what the shop's accounts don't need in Stripe, Acuity and Gift Up, and in the shop's email and WhatsApp. What the accounts need, such as payments, bookings and vouchers sold, stays until its 6 years from the end of the financial year are up, and goes in the yearly tidy-up.

### Noting it

Note the Member number and the date in the record of processing, under recent Erasures. Keep the note until the last Backup holding the Member expires, 31 days after the Erasure, then delete it.

## After restoring a Backup

A Backup restored within 31 days of an Erasure brings that Member back, as does one of Supabase's own backups within 7 days. After the restore, and before Staff use the admin again, a developer runs the Erasure statements for each Member number noted in the record of processing.

If the statements refuse, the Backup was taken before the Member settled up: settle it again as the shop did, then run them again.

Nothing ever looks a Member up in a Backup.

## Complaints

Anyone can complain about how the shop has handled their data, in any way they like. Keep the complaint with its date, as for a request. Acknowledge it within 30 days, look into it, and answer without undue delay, saying what you found and what the shop will do.

If they're still unhappy, they can complain to the Information Commission, as the Privacy notice says.
