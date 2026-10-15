import { type RawBuilder, sql } from "kysely";
import { parseMemberNumber } from "#/lib/memberNumber";
import type { ShopStaffDatabase } from "./connection.server";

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
	/** Each Copy they have Out, soonest due first. */
	copiesOut: CopyOut[];
};

/** A Member's Balance as Staff read it: what they owe, what they hold in credit, or neither. */
export type Balance = {
	state: "owing" | "inCredit" | "clear";
	/** How much they owe or hold in credit, in pence: never negative. */
	pence: number;
};

/** A Copy a Member has Out. */
export type CopyOut = {
	titleNumber: number;
	titleName: string;
	copyLabel: string;
	/** The day it's due back in Bristol, as YYYY-MM-DD. Imported Rentals may have none. */
	dueDate: string | null;
};

/** What a search for Members found. */
export type MemberSearch =
	| { found: "one"; memberNumber: number }
	/** In order of surname, then forenames. */
	| { found: "several"; members: MemberMatch[] }
	/** More than Staff can pick from: they narrow the search instead. */
	| { found: "tooMany" }
	| { found: "none" };

/** The most Members a search lists. */
const mostListed = 50;

/** A Member a search found, with enough to tell them from others it found. */
export type MemberMatch = {
	memberNumber: number;
	forenames: string | null;
	surname: string | null;
	/** One free-text block, its lines as written. */
	address: string | null;
	/** Their mobile, home and work phone numbers, those they have, in that order. */
	phones: string[];
};

/**
 * Finds the Members a search names. A Member number matches exactly. Otherwise every word
 * typed must match the Member's forenames, surname, address or email, and a run of digits may
 * match a phone number of theirs instead, whatever its spacing and punctuation.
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
	const members = await db
		.selectFrom("shop.member")
		.select([
			"member_number",
			"forenames",
			"surname",
			"address",
			"mobile_phone",
			"home_phone",
			"work_phone",
		])
		.where((eb) =>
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
		)
		.orderBy(sql`shop.searchable(surname)`, sql`asc nulls last`)
		.orderBy(sql`shop.searchable(forenames)`, sql`asc nulls last`)
		.orderBy("member_number")
		.limit(mostListed + 1)
		.execute();
	const [member] = members;
	if (!member) {
		return { found: "none" };
	}
	if (members.length === 1) {
		return { found: "one", memberNumber: member.member_number };
	}
	if (members.length > mostListed) {
		return { found: "tooMany" };
	}
	return {
		found: "several",
		members: members.map((match) => ({
			memberNumber: match.member_number,
			forenames: match.forenames,
			surname: match.surname,
			address: match.address,
			phones: [match.mobile_phone, match.home_phone, match.work_phone].filter(
				(phone) => phone !== null,
			),
		})),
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
	const words = query
		.split(/\s+/)
		.map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
		.filter((word) => word !== "");
	for (const word of words) {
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

/** Whether searchable text contains a word, compared as searches compare text. */
function contains(text: RawBuilder<string>, word: string): RawBuilder<boolean> {
	// Taken literally, wildcards and all.
	const literal = word.replace(/[\\%_]/g, "\\$&");
	return sql<boolean>`${text} like ('%' || shop.searchable(${literal}) || '%')`;
}

/** The page of the Member with this Member number, or null if nobody has it. */
export async function memberPage(
	db: ShopStaffDatabase,
	memberNumber: number,
): Promise<MemberPage | null> {
	const member = await db
		.selectFrom("shop.member")
		.innerJoin("shop.balance", "shop.balance.member_id", "shop.member.id")
		.select([
			"shop.member.id",
			"member_number",
			"forenames",
			"surname",
			"address",
			"home_phone",
			"work_phone",
			"mobile_phone",
			"email",
			"join_date",
			"balance_pence",
		])
		.where("member_number", "=", memberNumber)
		.executeTakeFirst();
	if (!member) {
		return null;
	}
	const copiesOut = await db
		.selectFrom("shop.rental")
		.innerJoin("copy", "copy.id", "shop.rental.copy_id")
		.innerJoin("title", "title.title_number", "shop.rental.title_number")
		.select([
			"title.title_number",
			"title.name",
			"copy.label",
			// Due dates are days in Bristol, whatever time of day the Rental is due.
			sql<
				string | null
			>`(shop.rental.due_at at time zone 'Europe/London')::date`.as("due_date"),
		])
		.where("shop.rental.member_id", "=", member.id)
		.where("shop.rental.ending", "is", null)
		.orderBy("due_date", sql`asc nulls last`)
		.orderBy("copy.label")
		.execute();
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
		balance: balanceOf(member.balance_pence ?? 0),
		copiesOut: copiesOut.map((copy) => ({
			titleNumber: copy.title_number,
			titleName: copy.name,
			copyLabel: copy.label,
			dueDate: copy.due_date,
		})),
	};
}

/** A Balance from its signed sum, negative when the Member owes. */
function balanceOf(pence: number): Balance {
	if (pence < 0) {
		return { state: "owing", pence: -pence };
	}
	return { state: pence > 0 ? "inCredit" : "clear", pence };
}
