import type { ShopStaffDatabase } from "./connection.server";
import { dayInBristolOf } from "./days";

/** A Member's Balance as Staff read it: what they owe, what they hold in credit, or neither. */
export type Balance = {
	state: "owing" | "inCredit" | "clear";
	/** How much they owe or hold in credit, in pence: never negative. */
	pence: number;
};

/** One change to a Member's Balance. */
export type BalanceEntry = {
	/**
	 * A charge, payment or adjustment, or the opening entry that carried their Balance over from
	 * the old system.
	 */
	kind: "opening" | "charge" | "payment" | "adjustment";
	/** What it added to their Balance, in pence: negative when it added to what they owe. */
	amountPence: number;
	/**
	 * The day it happened in Bristol, as YYYY-MM-DD. An opening entry's is the day the old system's
	 * data was taken.
	 */
	date: string;
	note: string | null;
	/** Their Balance once it was added. */
	balanceAfter: Balance;
};

/** A Member's Balance entries, newest first, each with the Balance it left them with. */
export async function balanceEntries(
	db: ShopStaffDatabase,
	memberId: number,
): Promise<BalanceEntry[]> {
	const entries = await db
		.selectFrom("shop.balance_entry")
		.select([
			"kind",
			"amount_pence",
			dayInBristolOf("occurred_at").$castTo<string>().as("date"),
			"note",
		])
		.$narrowType<{ kind: BalanceEntry["kind"] }>()
		.where("member_id", "=", memberId)
		// Oldest first, to add them up in the order they happened.
		.orderBy("occurred_at")
		.orderBy("id")
		.execute();
	let balancePence = 0;
	return entries
		.map((entry) => {
			balancePence += entry.amount_pence;
			return {
				kind: entry.kind,
				amountPence: entry.amount_pence,
				date: entry.date,
				note: entry.note,
				balanceAfter: balanceOf(balancePence),
			};
		})
		.reverse();
}

/** A Balance from its signed sum, negative when the Member owes. */
export function balanceOf(pence: number): Balance {
	if (pence < 0) {
		return { state: "owing", pence: -pence };
	}
	return { state: pence > 0 ? "inCredit" : "clear", pence };
}
