import { sql } from "kysely";
import type { Balance } from "#/admin/lib/balance";
import { parseMemberNumber } from "#/admin/lib/memberNumber";
import type { ShopStaffDatabase } from "./connection.server";
import { dayInBristol, dayInBristolOf } from "./days";
import {
	type BalanceEntry,
	balanceEntries,
	memberBalance,
} from "./money.server";
import {
	type MemberNote,
	memberNotes,
	type Note,
	noteFrom,
} from "./notes.server";
import { type Overdue, overdueOn } from "./rentalTerms";
import { contains, searchWords } from "./search";

/** What Staff see about a Member before serving them. */
export type MemberPage = {
	memberNumber: number;
	forenames: string | null;
	surname: string | null;
	/** One free-text block, its lines as written. */
	address: string | null;
	homePhone: string | null;
	workPhone: string | null;
	mobilePhone: string | null;
	email: string | null;
	/** The day they joined, as YYYY-MM-DD. */
	joinDate: string | null;
	balance: Balance;
	/** The day it is in Bristol, as YYYY-MM-DD: the day the page is as of. */
	today: string;
	/** Each change to their Balance, newest first. */
	balanceEntries: BalanceEntry[];
	/** Each Copy they have Out, soonest due first. */
	copiesOut: CopyOut[];
	/** Every Rental they've had, newest first. */
	rentalHistory: Rental[];
	/**
	 * What Staff wrote about them, newest written first, then imported notes whose date isn't known.
	 * Every note, whatever expiry date it was imported with.
	 */
	notes: MemberNote[];
};

/** A Copy a Member has Out. */
export type CopyOut = {
	titleNumber: number;
	titleName: string;
	copyLabel: string;
	/** The day it went out in Bristol, as YYYY-MM-DD. */
	outDate: string;
	/** The day it's due back in Bristol, as YYYY-MM-DD. Imported Rentals may have none. */
	dueDate: string | null;
	/** What each day it's Overdue adds to its Overdue fee, in pence, as it went out with. */
	overdueRatePence: number;
	/** How Overdue it is today, or null if it isn't. */
	overdue: Overdue | null;
	/**
	 * How many days its Release's Rentals last, as it is now, by which Staff usually move its Due
	 * date when the Member keeps it longer.
	 */
	loanPeriodDays: number;
};

/** One of a Member's Rentals, as their rental history lists it. */
export type Rental = {
	titleNumber: number;
	titleName: string;
	/**
	 * Its Copy's label, or the label as legacy wrote it for an imported Rental whose Copy is no
	 * longer in the catalogue.
	 */
	copyLabel: string | null;
	/** The day it went out in Bristol, as YYYY-MM-DD. */
	outDate: string;
	/** The day it was due back in Bristol, as YYYY-MM-DD. Imported Rentals may have none. */
	dueDate: string | null;
	/** The day it came back in Bristol, as YYYY-MM-DD, if it was returned. */
	returnedDate: string | null;
	/** How it ended, or null while it's Out. */
	ending: "returned" | "neverReturned" | null;
	/** What Staff wrote about it, in the order they wrote it. */
	notes: Note[];
};

/** What a search for Members found. */
export type MemberSearch =
	| { found: "one"; memberNumber: number }
	/** In order of surname, then forenames. */
	| { found: "several"; members: MemberMatch[] }
	/**
	 * More than Staff can pick from, so just those whose surname is a word of the search, in order
	 * of surname, then forenames.
	 */
	| {
			found: "surnamed";
			/** The surnames they have, each as the first of them listed writes it. */
			surnames: string[];
			members: MemberMatch[];
			/** How many the search matched, whatever their surnames. */
			matched: number;
	  }
	/** More than Staff can pick from, even by surname: they narrow the search instead. */
	| { found: "tooMany" }
	| { found: "none" };

/** The most Members a search lists: more than share any surname, so a surname alone lists them. */
const mostListed = 1000;

/** A Member a search found, with enough to tell them from others it found. */
export type MemberMatch = {
	memberNumber: number;
	forenames: string | null;
	surname: string | null;
	/** One free-text block, its lines as written. */
	address: string | null;
	/** Their mobile, home and work phone numbers, those they have, in that order. */
	phones: string[];
	/** The day they joined, as YYYY-MM-DD, if it's known. */
	joinDate: string | null;
	/** The day their newest Rental went out in Bristol, as YYYY-MM-DD, or null if they've had none. */
	lastRentedDate: string | null;
};

/**
 * Finds the Members a search names. A Member number matches exactly. Otherwise every word
 * typed must match the Member's forenames, surname, address or email, and a run of digits may
 * match a phone number of theirs instead, whatever its spacing and punctuation. When more match
 * than a search lists, it lists just those whose surname is a word typed, if few enough, as a
 * surname that's also in street names would otherwise never list.
 */
export async function findMember(
	db: ShopStaffDatabase,
	query: string,
): Promise<MemberSearch> {
	const memberNumber = parseMemberNumber(query);
	if (memberNumber !== null) {
		const member = await db
			.selectFrom("shop.member")
			.select("member_number")
			.where("member_number", "=", memberNumber)
			.executeTakeFirst();
		if (member) {
			return { found: "one", memberNumber: member.member_number };
		}
	}
	const terms = searchTerms(query);
	if (terms.length === 0) {
		return { found: "none" };
	}
	// As the indexes have them, so the search uses them.
	const searchText = sql<string>`shop.member_search_text(forenames, surname, address, email)`;
	const phoneDigits = sql<string>`shop.member_phone_digits(home_phone, work_phone, mobile_phone)`;
	const matching = db.selectFrom("shop.member").where((eb) =>
		eb.and(
			terms.map((term) => {
				const asWords = eb.and(
					term.words.map((word) => contains(searchText, word)),
				);
				return term.phoneDigits === null
					? asWords
					: eb.or([asWords, contains(phoneDigits, term.phoneDigits)]);
			}),
		),
	);
	const listed = matching
		.select((eb) => [
			"member_number",
			"forenames",
			"surname",
			"address",
			"mobile_phone",
			"home_phone",
			"work_phone",
			"join_date",
			eb
				.selectFrom("shop.rental")
				.select((eb) =>
					eb.fn.max(dayInBristolOf("shop.rental.out_at")).as("out_date"),
				)
				.whereRef("shop.rental.member_id", "=", "shop.member.id")
				.as("last_rented_date"),
		])
		.orderBy(sql`shop.searchable(surname)`, sql`asc nulls last`)
		.orderBy(sql`shop.searchable(forenames)`, sql`asc nulls last`)
		.orderBy("member_number")
		.limit(mostListed + 1);
	const members = await listed.execute();
	const memberMatch = (match: (typeof members)[number]): MemberMatch => ({
		memberNumber: match.member_number,
		forenames: match.forenames,
		surname: match.surname,
		address: match.address,
		phones: [match.mobile_phone, match.home_phone, match.work_phone].filter(
			(phone) => phone !== null,
		),
		joinDate: match.join_date,
		lastRentedDate: match.last_rented_date,
	});
	const [member] = members;
	if (!member) {
		return { found: "none" };
	}
	if (members.length === 1) {
		return { found: "one", memberNumber: member.member_number };
	}
	if (members.length <= mostListed) {
		return { found: "several", members: members.map(memberMatch) };
	}
	// Compared as the search compares text, so "hill" lists those surnamed Hill.
	const surname = sql<string>`shop.searchable(surname)`;
	const surnamed = await listed
		.select(surname.as("surname_key"))
		.where((eb) =>
			eb.or(
				terms
					.flatMap((term) => term.words)
					.map((word) =>
						eb(surname, "=", sql<string>`shop.searchable(${word})`),
					),
			),
		)
		.execute();
	if (surnamed.length === 0 || surnamed.length > mostListed) {
		return { found: "tooMany" };
	}
	const { count } = await matching
		.select((eb) => eb.fn.countAll<string>().as("count"))
		.executeTakeFirstOrThrow();
	const surnames = new Map<string, string>();
	for (const match of surnamed) {
		if (match.surname !== null && !surnames.has(match.surname_key)) {
			surnames.set(match.surname_key, match.surname);
		}
	}
	return {
		found: "surnamed",
		surnames: [...surnames.values()],
		members: surnamed.map(memberMatch),
		matched: Number(count),
	};
}

/** The fewest digits that match phone numbers, so a house number doesn't. */
const fewestPhoneDigits = 4;

/** Part of a search that a Member must match. */
type SearchTerm = {
	/** The words it was typed as, each of which matches the Member's details. */
	words: string[];
	/** Digits that match a phone number of the Member's instead, or null if it can't. */
	phoneDigits: string | null;
};

/**
 * A search's terms: each word typed, without punctuation at either end, so "Smith," is "Smith",
 * and words of digits and punctuation typed one after another, as phone numbers are, are one
 * term: "(0117) 496-0000" is one.
 */
function searchTerms(query: string): SearchTerm[] {
	const terms: SearchTerm[] = [];
	let run: string[] = [];
	const endRun = () => {
		if (run.length > 0) {
			const digits = run.join("").replace(/\D/g, "");
			terms.push({
				words: run,
				phoneDigits: digits.length >= fewestPhoneDigits ? digits : null,
			});
			run = [];
		}
	};
	for (const word of searchWords(query)) {
		if (/\d/.test(word) && !/\p{L}/u.test(word)) {
			run.push(word);
		} else {
			endRun();
			terms.push({ words: [word], phoneDigits: null });
		}
	}
	endRun();
	return terms;
}

/** The page of the Member with this Member number, as it is at `now`, or null if nobody has it. */
export async function memberPage(
	db: ShopStaffDatabase,
	memberNumber: number,
	now: Date,
): Promise<MemberPage | null> {
	const member = await db
		.selectFrom("shop.member")
		.select([
			"id",
			"member_number",
			"forenames",
			"surname",
			"address",
			"home_phone",
			"work_phone",
			"mobile_phone",
			"email",
			"join_date",
		])
		.where("member_number", "=", memberNumber)
		.executeTakeFirst();
	if (!member) {
		return null;
	}
	const today = dayInBristol(now);
	return {
		memberNumber: member.member_number,
		forenames: member.forenames,
		surname: member.surname,
		address: member.address,
		homePhone: member.home_phone,
		workPhone: member.work_phone,
		mobilePhone: member.mobile_phone,
		email: member.email,
		joinDate: member.join_date,
		balance: await memberBalance(db, member.id),
		today,
		balanceEntries: await balanceEntries(db, member.id),
		copiesOut: await copiesOut(db, member.id, today),
		rentalHistory: await rentalHistory(db, member.id),
		notes: await memberNotes(db, member.id),
	};
}

/** Each Copy a Member has Out, soonest due first, and how Overdue it is on a day in Bristol. */
async function copiesOut(
	db: ShopStaffDatabase,
	memberId: number,
	today: string,
): Promise<CopyOut[]> {
	const copies = await db
		.selectFrom("shop.rental")
		.innerJoin("copy", "copy.id", "shop.rental.copy_id")
		.innerJoin("release", "release.id", "copy.release_id")
		.innerJoin("title", "title.title_number", "shop.rental.title_number")
		.select([
			"title.title_number",
			"title.name",
			"copy.label",
			"release.loan_period_days",
			dayInBristolOf("shop.rental.out_at").$castTo<string>().as("out_date"),
			// Due dates are days in Bristol, whatever time of day the Rental is due.
			dayInBristolOf("shop.rental.due_at").as("due_date"),
			"shop.rental.overdue_rate_pence",
		])
		.where("shop.rental.member_id", "=", memberId)
		.where("shop.rental.ending", "is", null)
		.orderBy("due_date", sql`asc nulls last`)
		.orderBy("copy.label")
		.execute();
	return copies.map((copy) => {
		// Only pre-2001 Rentals have none, and they have no Copy, so are never Out.
		const overdueRatePence = copy.overdue_rate_pence ?? 0;
		return {
			titleNumber: copy.title_number,
			titleName: copy.name,
			copyLabel: copy.label,
			outDate: copy.out_date,
			dueDate: copy.due_date,
			overdueRatePence,
			overdue: overdueOn(today, { dueDate: copy.due_date, overdueRatePence }),
			loanPeriodDays: copy.loan_period_days,
		};
	});
}

/** Every Rental a Member has had, newest first, each with its notes. */
async function rentalHistory(
	db: ShopStaffDatabase,
	memberId: number,
): Promise<Rental[]> {
	const rentals = await db
		.selectFrom("shop.rental")
		.leftJoin("copy", "copy.id", "shop.rental.copy_id")
		.innerJoin("title", "title.title_number", "shop.rental.title_number")
		.select([
			"shop.rental.id",
			"title.title_number",
			"title.name",
			sql<string | null>`coalesce(copy.label, shop.rental.copy_label)`.as(
				"copy_label",
			),
			dayInBristolOf("shop.rental.out_at").$castTo<string>().as("out_date"),
			dayInBristolOf("shop.rental.due_at").as("due_date"),
			dayInBristolOf("shop.rental.returned_at").as("returned_date"),
			"shop.rental.ending",
		])
		// As the schema allows.
		.$narrowType<{ ending: "returned" | "never_returned" | null }>()
		.where("shop.rental.member_id", "=", memberId)
		.orderBy("shop.rental.out_at", "desc")
		.orderBy("shop.rental.id", "desc")
		.execute();
	// Each of their Rentals' notes, in the order they were written.
	const notes = new Map<number, Note[]>();
	for (const note of await db
		.selectFrom("shop.note")
		.innerJoin("shop.rental", "shop.rental.id", "shop.note.rental_id")
		.select([
			"shop.rental.id as rental_id",
			"shop.note.text",
			dayInBristolOf("shop.note.created_at").as("written_date"),
		])
		.where("shop.rental.member_id", "=", memberId)
		.orderBy("shop.note.created_at", sql`asc nulls first`)
		.orderBy("shop.note.id")
		.execute()) {
		const rentalNotes = notes.get(note.rental_id) ?? [];
		rentalNotes.push(noteFrom(note));
		notes.set(note.rental_id, rentalNotes);
	}
	return rentals.map((rental) => ({
		titleNumber: rental.title_number,
		titleName: rental.name,
		copyLabel: rental.copy_label,
		outDate: rental.out_date,
		dueDate: rental.due_date,
		returnedDate: rental.returned_date,
		ending:
			rental.ending === "never_returned" ? "neverReturned" : rental.ending,
		notes: notes.get(rental.id) ?? [],
	}));
}

/**
 * The Member number to suggest for a new Member: one more than the Member number of the Member
 * who joined most recently, skipping numbers already used. Most recently is by join date, then,
 * among Members who joined the same day, by internal key, the order they were added in. Not one
 * more than the highest Member number, since some imported Members have typing-error numbers
 * over 1,000,000.
 */
export async function suggestedMemberNumber(
	db: ShopStaffDatabase,
): Promise<number> {
	// The last number in the run of used Member numbers that starts at the latest Member's.
	const endOfRun = await db
		.with("latest", (db) =>
			db
				.selectFrom("shop.member")
				.select("member_number")
				// Imported Members with no join date never count as the latest to join.
				.orderBy("join_date", sql`desc nulls last`)
				.orderBy("id", "desc")
				.limit(1),
		)
		.selectFrom("shop.member as used")
		.innerJoin("latest", (join) =>
			join.onRef("used.member_number", ">=", "latest.member_number"),
		)
		.select("used.member_number")
		.where(({ eb, not, exists, selectFrom }) =>
			not(
				exists(
					selectFrom("shop.member as next")
						.select("next.id")
						.where("next.member_number", "=", eb("used.member_number", "+", 1)),
				),
			),
		)
		.orderBy("used.member_number")
		.limit(1)
		.executeTakeFirst();
	return (endOfRun?.member_number ?? 0) + 1;
}

/** A Member's details as Staff type them on the Member form, adding or editing them. */
export type MemberDetails = {
	forenames: string;
	surname: string;
	address: string;
	mobilePhone: string;
	email: string;
};

/** What adding a Member did. */
export type MemberAdded =
	| { added: true; memberNumber: number }
	/** Another Member has the Member number, so nothing was saved. */
	| { added: false };

/**
 * Adds a Member with this Member number, joined on the day it is now in Bristol, unless another
 * Member has the number.
 */
export async function addMember(
	db: ShopStaffDatabase,
	{ memberNumber, ...details }: MemberDetails & { memberNumber: number },
	now: Date,
): Promise<MemberAdded> {
	const member = await db
		.insertInto("shop.member")
		.values({
			member_number: memberNumber,
			...detailColumns(details),
			join_date: sql<string>`(${now}::timestamptz at time zone 'Europe/London')::date`,
			left_off_overdue_report: false,
		})
		// Checked as it saves, so two Members added at once can't both take the number.
		.onConflict((conflict) => conflict.column("member_number").doNothing())
		.returning("member_number")
		.executeTakeFirst();
	return member
		? { added: true, memberNumber: member.member_number }
		: { added: false };
}

/**
 * A Member's details as Staff edit them: those, and the home and work phones some were imported
 * with, for Staff to correct or clear.
 */
export type EditedMemberDetails = MemberDetails & {
	homePhone: string;
	workPhone: string;
};

/** What updating a Member did: nothing, if nobody has the Member number. */
export type MemberUpdated = { updated: boolean };

/**
 * Changes the name, address, phones and email of the Member with this Member number. Nothing
 * else about them changes, their Member number included.
 */
export async function updateMember(
	db: ShopStaffDatabase,
	{
		memberNumber,
		homePhone,
		workPhone,
		...details
	}: EditedMemberDetails & { memberNumber: number },
): Promise<MemberUpdated> {
	const { numUpdatedRows } = await db
		.updateTable("shop.member")
		.set({
			...detailColumns(details),
			home_phone: typed(homePhone),
			work_phone: typed(workPhone),
		})
		.where("member_number", "=", memberNumber)
		.executeTakeFirst();
	return { updated: numUpdatedRows > 0n };
}

/** A Member's details as their columns hold them: as typed, without spaces at either end. */
function detailColumns(details: MemberDetails) {
	return {
		forenames: typed(details.forenames),
		surname: typed(details.surname),
		address: typed(details.address),
		mobile_phone: typed(details.mobilePhone),
		email: typed(details.email),
	};
}

/** Text as typed, without spaces at either end, or null if nothing was. */
function typed(text: string): string | null {
	const trimmed = text.trim();
	return trimmed === "" ? null : trimmed;
}
