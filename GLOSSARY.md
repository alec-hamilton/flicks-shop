# 20th Century Flicks

The shop system and public catalogue for 20th Century Flicks, an independent video rental shop in Bristol: what the shop stocks, who rents it, and what is out.

## Language

### Catalogue

**Title**:
A film, independent of format. The public catalogue lists Titles.
_Avoid_: Movie, film, game

**Title number**:
The shop's permanent number for a Title. It is part of every Copy label and of the Title's public web address. The shop never gives a Title a number that another Title, a Copy label or a Rental has ever carried, even if the old system has since dropped it.
_Avoid_: Movie number, Flicks ID, TitleID, Title ID

**Alternative title**:
Another name a Title is known by: its name in its original language, or what it's called in another country, as Hostile Hostages is The Ref in the US. A Title has at most one, and searches find it by it as well as by its name.
_Avoid_: Second title, Title 2, AKA

**Alternative spellings**:
Other ways of writing a Title's name, common misspellings among them, that Staff add so a search finds the Title by them, as 13th finds The Thirteenth Floor. Only Staff see them.
_Avoid_: Keywords, pseudonyms

**New Title**:
A Title the shop adds as it comes out to rent. Staff decide which Titles are new: being just added doesn't make a Title new. Each takes the next free number in the new-Title run.
_Avoid_: New release, new film

**Older Title**:
A Title the shop adds from the back catalogue rather than as it comes out. It fills a free Title number below 20000.
_Avoid_: Old film, back-catalogue Title

**New-Title run**:
The Title numbers from 20000 to 29999, which new Titles take one after another.
_Avoid_: New-film run

**Certificate**:
The UK age rating a Title carries: U, Uc, PG, 12, 15, 18, or E for a Title exempt from classification. Every Title has one.
_Avoid_: Certification, BBFC rating

**Star rating**:
The shop's verdict on a Title, from one to five stars. Every Title has one.
_Avoid_: Rating, score

**Review**:
What the catalogue says about a Title: the shop's own words, or TMDB's overview taken in their place. Every Title has one.
_Avoid_: Description, synopsis, overview

**Running time**:
How long a Title runs, in minutes. A Title has one running time, whatever Formats its Releases come on.
_Avoid_: Runtime, length, duration

**Language**:
A language a Title is spoken in, or Silent for a Title with no spoken dialogue. Each Title has one main language and may have others. Releases don't have languages of their own.
_Avoid_: Spoken

**Category**:
A grouping Titles are browsed by: a genre, a theme, a director or a member of staff's favourites. Every Title is in at least one and can be in several, in order: the first is its main Category. No two Categories share a name.
_Avoid_: Genre, tag

**Country**:
A country a Title was made in. A Title has at least one and can have several. Wales, Scotland and Northern Ireland are Countries of their own, apart from Britain.
_Avoid_: Nationality

**ISO code**:
The code a Country is known by. For a country TMDB knows, it's TMDB's code: the two-letter ISO 3166-1 code, e.g. `JP` for Japan, or TMDB's own for a country ISO doesn't list, e.g. `YU` for Yugoslavia. For one TMDB doesn't know, it's the ISO 3166-2 code, e.g. `GB-WLS` for Wales. No two Countries share one. The old system's Country codes weren't ISO codes, and many clashed with them: its `CY` was Wales, not Cyprus.
_Avoid_: Country code, nationality code

**Role**:
What someone credited on a Title did on it: directed it, starred in it, wrote its screenplay and so on. It is not the character they played.
_Avoid_: Job, part, credit type

**Person**:
Someone credited on Titles: a director, an actor, a writer and so on. A Person can be credited on one Title in several Roles. Staff find Titles by a Person as well as by name.
_Avoid_: Contributor, star, cast member, artist

**Release**:
A Title on one Format, with its own rental price, loan period and overdue rate. A Title has at most one Release per Format.
_Avoid_: Edition, version

**Loan period**:
How many days a Rental of a Release lasts before its Copy is due back.
_Avoid_: Rental period, hire period

**Overdue rate**:
What a Release charges for each day a Rental of it is Overdue.
_Avoid_: Late rate, overdue cost

**Back-catalogue terms**:
The rental price, loan period and overdue rate most Releases rent on: £3 for 7 days, then £1 a day overdue. A Release that starts on dearer terms moves to them 6 months after the shop's first Copy of it.
_Avoid_: Price band, catalogue price

**New-Title terms**:
The rental price, loan period and overdue rate a Release starts on when its Title is in the new-Title run: £4 for 3 days, then £2 a day overdue.
_Avoid_: New-film terms

**Format**:
What a Release comes on, as finely as the shop records it: DVD, Blu-ray, Blu-ray 3D, 4K, VHS, VHS widescreen and so on.
_Avoid_: Media, medium

**Format family**:
The Formats a customer asks for by one name: VHS covers VHS, VHS only, VHS widescreen and Video, and Blu-ray covers Blu-ray and Blu-ray 3D. 4K is a family of its own, as a Blu-ray player can't play it.
_Avoid_: Format type, format group, Category

**Copy**:
One physical disc or tape of a Release that the shop owns. Copies are what get rented.
_Avoid_: Item, tape, Vtape, stock

**Copy label**:
The code handwritten on a Copy, usually its Title number followed by letters, e.g. `1234-XA`. It is what staff read off the disc, so it only changes when the disc is physically relabelled. The shop never gives a label to another Copy, even after removing its Copy. The old system did, so a Rental it recorded can carry an earlier disc's label.
_Avoid_: Item ID, tape number

**Copy state**:
The condition of a Copy: in stock, damaged, missing, stolen or retired.
_Avoid_: Status, location

**Retired**:
The Copy state of a Copy the shop no longer rents out but still keeps a record of.
_Avoid_: Deleted

**Hidden**:
A Copy kept off the public catalogue, though the shop still has it.
_Avoid_: Timecode

**Publicly visible**:
A Title is publicly visible when it has at least one in-stock Copy that isn't hidden, whether that Copy is On the shelf or Out: the shop can rent it to anyone.
_Avoid_: Available, active

**New to rent**:
One of the 15 publicly visible Titles the shop most recently bought a Copy of, counting only the Copies that make a Title visible.
_Avoid_: New release, is new

**All-time rental count**:
How many Rentals a Title has had, on any of its Copies, across the shop's whole rental history. A count only, it identifies no Member.
_Avoid_: Rental counter, hire count

**News item**:
A piece of the shop's news, optionally with a button linking elsewhere. The website shows the newest, so Staff change the news by adding a News item, never by editing or deleting one.
_Avoid_: Post, announcement

**Featured item**:
A text blurb the website shows above its Featured Titles. It is text only. Like News items, the newest is shown, and Staff change it by adding a new one.
_Avoid_: Featured movie, strapline

**Featured Title**:
A Title Staff pick for the website's home page, in the order they set. It is shown only while it is publicly visible.
_Avoid_: Featured film, fave, staff pick

### Shop

**Member**:
A customer registered with the shop who can rent Copies.
_Avoid_: Customer, card, account

**Member number**:
The number on a Member's card that identifies them.
_Avoid_: Card ID, card number

**Balance**:
What a Member owes the shop or holds in credit with it: the sum of their Balance entries. Negative means the Member owes.
_Avoid_: Account, credit

**Balance entry**:
One charge, payment or adjustment on a Member's Balance, or the opening entry that carried their Balance over from the old system.
_Avoid_: Transaction, till line

**Payment**:
Money a Member pays the shop, at the counter or by topping up online, which raises their Balance. A refund is a payment given back, which lowers it.
_Avoid_: Transaction, till payment

**Takings**:
What Members paid the shop over a period: the sum of their Payments, less refunds. Charges and adjustments aren't Takings, since no money changes hands.
_Avoid_: Income, revenue, sales

**Special terms**:
A Member's own rental price, which replaces the Release's price whenever they rent.
_Avoid_: SpecTerms, discount

**Staff**:
A person who works in the shop and runs the admin. Being Staff does not make someone a Member.
_Avoid_: Admin, user

**Rental**:
One loan of one Copy to one Member, from when it goes out until it is returned or never returned.
_Avoid_: Hire, booking

**Never returned**:
How a Rental ends when its Copy didn't come back and the shop has stopped expecting it.
_Avoid_: Lost, written off

**Out**:
A Copy is Out when it has a Rental that hasn't ended: not yet returned, and not Never returned.
_Avoid_: On hire

**On the shelf**:
A Copy is On the shelf when it is in stock and not Out, so the shop could hand it over now.
_Avoid_: Available, in, on hand

**Due date**:
The day a Rental's Copy should be back. It starts as the day the Copy went out plus the Release's loan period, and Staff can move it when it goes out or while it's Out, in a visit.
_Avoid_: Return date

**Overdue**:
A Rental is Overdue when its Copy is Out after its due date.
_Avoid_: Late

**Overdue fee**:
What a Member is charged when an Overdue Rental's Copy comes back: nothing for the first day, then the overdue rate the Rental went out with for each further day, up to £50 for the Rental. Staff can change or waive it.
_Avoid_: Late fee, fine, overdue charge

**Note**:
Something Staff wrote, with their initials, about one Member, Rental or Copy. Staff can change or delete a Member's notes, and a deleted note is gone; Rental and Copy notes stay as written. A Balance entry's note is part of that entry, not a Note.
_Avoid_: Comment, memo, message

**Staff note**:
A note Staff leave each other on the counter, signed with their initials, about the shop rather than about one Member, Rental or Copy, so it isn't a Note. Staff can change or delete one, and a deleted Staff note is gone.
_Avoid_: Notice, notice board, message

**Visit**:
Everything Staff record for one Member at the counter in one go: Copies going out and coming back, Rentals ended as Never returned, money, and new or changed notes. Staff can start one by picking Copies before they know whose it is, and it stays open until they confirm or discard it. Staff confirm it once, and it is recorded whole or not at all.
_Avoid_: Cart, transaction, basket

**Backup**:
A copy of everything the shop records, taken each night and kept apart from the shop's database for 30 days, from which the shop's data can be brought back. The old system's last copy, which the new one was built from, is the legacy backup.
_Avoid_: Snapshot, dump, export

### Privacy

**Privacy notice**:
The shop's statement of what it records about the people it deals with, why, for how long and who else handles it. One notice covers Members, the shop's other customers and website visitors, but not Staff.
_Avoid_: Privacy policy

**Erasure**:
Removing a Member at their request, with everything the shop records about them: their details, notes, Rentals and Balance entries. It waits until they have nothing Out and a Balance of zero, and Titles' All-time rental counts keep their Rentals.
_Avoid_: Deleting a Member, anonymisation
