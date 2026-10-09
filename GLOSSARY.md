# 20th Century Flicks

The shop system and public catalogue for 20th Century Flicks, an independent video rental shop in Bristol: what the shop stocks, who rents it, and what is out.

## Language

### Catalogue

**Title**:
A film, independent of format. The public catalogue lists Titles.
_Avoid_: Movie, film, game

**Title number**:
The shop's permanent number for a Title. It is part of every Copy label and of the Title's public web address.
_Avoid_: Movie number, Flicks ID, TitleID

**Language**:
A language a Title is spoken in. Each Title has one main language and may have others. Releases don't have languages of their own.
_Avoid_: Spoken

**Release**:
A Title on one Format, with its own rental price and loan period. A Title has at most one Release per Format.
_Avoid_: Edition, version

**Format**:
What a Release comes on: DVD, Blu-ray, VHS and so on.
_Avoid_: Media, medium

**Copy**:
One physical disc or tape of a Release that the shop owns. Copies are what get rented.
_Avoid_: Item, tape, Vtape, stock

**Copy label**:
The code handwritten on a Copy, usually its Title number followed by letters, e.g. `1234-XA`. It is what staff read off the disc, so it only changes when the disc is physically relabelled.
_Avoid_: Item ID, tape number

**Copy state**:
The condition of a Copy: in stock, damaged, missing, stolen or retired.
_Avoid_: Status, location

**Retired**:
The Copy state of a Copy the shop no longer rents out but still keeps a record of.
_Avoid_: Deleted

**Location**:
The place a Copy lives: the main store, a storage room or a partner venue. A drawer a Copy passes through, such as the booked or request drawer, is never a Location.
_Avoid_: Home, branch, drawer

**Hidden**:
A Copy kept off the public catalogue, though the shop still has it.
_Avoid_: Timecode

**Publicly visible**:
A Title is publicly visible when it has at least one in-stock Copy that isn't hidden: the shop can rent it to anyone.
_Avoid_: Available, active

**New to rent**:
A publicly visible Title the shop recently bought a Copy of, counting only the Copies that make it visible. How recently is the website's choice.
_Avoid_: New release, is new

### Shop

**Member**:
A customer registered with the shop who can rent Copies.
_Avoid_: Customer, card, account

**Member number**:
The number on a Member's card that identifies them.
_Avoid_: Card ID, card number

**Staff**:
A person who works in the shop and runs the admin. Being Staff does not make someone a Member.
_Avoid_: Admin, user

**Rental**:
One loan of one Copy to one Member, from when it goes out until it is returned.
_Avoid_: Hire, booking

**Out**:
A Copy is Out when it has a Rental that hasn't been returned.
_Avoid_: On hire
