import { sql } from "kysely";
import { parseMemberNumber } from "#/lib/memberNumber";
import type { ShopStaffDatabase } from "./connection.server";

/** What Staff see about a Member before serving them. */
export interface MemberPage {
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
}

/** A Member's Balance as Staff read it: what they owe, what they hold in credit, or neither. */
export interface Balance {
	state: "owing" | "inCredit" | "clear";
	/** How much they owe or hold in credit, in pence: never negative. */
	pence: number;
}

/** A Copy a Member has Out. */
export interface CopyOut {
	titleNumber: number;
	titleName: string;
	copyLabel: string;
	/** The day it's due back in Bristol, as YYYY-MM-DD. Imported Rentals may have none. */
	dueDate: string | null;
}

/** What a search for Members found. */
export type MemberSearch =
	| { found: "one"; memberNumber: number }
	| { found: "none" };

/** Finds the Member a search names: a Member number matches exactly. */
export async function findMember(
	db: ShopStaffDatabase,
	query: string,
): Promise<MemberSearch> {
	const memberNumber = parseMemberNumber(query);
	if (memberNumber === null) {
		return { found: "none" };
	}
	const member = await db
		.selectFrom("shop.member")
		.select("member_number")
		.where("member_number", "=", memberNumber)
		.executeTakeFirst();
	return member
		? { found: "one", memberNumber: member.member_number }
		: { found: "none" };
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
