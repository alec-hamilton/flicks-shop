import { sql } from "kysely";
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
	/** The Rental a charge is for, or null for an entry for no Rental. */
	rental: {
		titleNumber: number;
		titleName: string;
		copyLabel: string | null;
	} | null;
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
		.leftJoin("shop.rental", "shop.rental.id", "shop.balance_entry.rental_id")
		.leftJoin("copy", "copy.id", "shop.rental.copy_id")
		.leftJoin("title", "title.title_number", "shop.rental.title_number")
		.select([
			"shop.balance_entry.kind",
			"shop.balance_entry.amount_pence",
			dayInBristolOf("shop.balance_entry.occurred_at")
				.$castTo<string>()
				.as("date"),
			"shop.balance_entry.note",
			"title.title_number",
			"title.name as title_name",
			sql<string | null>`coalesce(copy.label, shop.rental.copy_label)`.as(
				"copy_label",
			),
		])
		.$narrowType<{ kind: BalanceEntry["kind"] }>()
		.where("shop.balance_entry.member_id", "=", memberId)
		// Oldest first, to add them up in the order they happened.
		.orderBy("shop.balance_entry.occurred_at")
		.orderBy("shop.balance_entry.id")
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
				rental:
					entry.title_number === null || entry.title_name === null
						? null
						: {
								titleNumber: entry.title_number,
								titleName: entry.title_name,
								copyLabel: entry.copy_label,
							},
				balanceAfter: balanceOf(balancePence),
			};
		})
		.reverse();
}

/** A Member's Balance as it is now. */
export async function memberBalance(
	db: ShopStaffDatabase,
	memberId: number,
): Promise<Balance> {
	const { balance_pence } = await db
		.selectFrom("shop.balance")
		.select("balance_pence")
		.where("member_id", "=", memberId)
		.executeTakeFirstOrThrow();
	return balanceOf(balance_pence ?? 0);
}

/** Charges a Member for one of their Rentals, adding to what they owe: nothing at all for £0. */
export async function chargeForRental(
	db: ShopStaffDatabase,
	rental: { memberId: number; id: number },
	pence: number,
	at: Date,
): Promise<void> {
	if (pence === 0) {
		return;
	}
	await db
		.insertInto("shop.balance_entry")
		.values({
			member_id: rental.memberId,
			rental_id: rental.id,
			kind: "charge",
			amount_pence: -pence,
			occurred_at: at,
			note: null,
		})
		.execute();
}

/**
 * Records what a Member paid, raising their Balance by it, or refunded them as a negative amount,
 * with what Staff wrote about it as typed: nothing at all for £0.
 */
export async function recordPayment(
	db: ShopStaffDatabase,
	memberId: number,
	payment: { amountPence: number; note?: string | undefined },
	at: Date,
): Promise<void> {
	await addEntry(db, memberId, "payment", payment, at);
}

/**
 * Adjusts a Member's Balance by hand, raising it by a credit or lowering it by a charge as a
 * negative amount, with why, as Staff typed it: nothing at all for £0.
 */
export async function adjustBalance(
	db: ShopStaffDatabase,
	memberId: number,
	adjustment: { amountPence: number; note: string },
	at: Date,
): Promise<void> {
	await addEntry(db, memberId, "adjustment", adjustment, at);
}

/**
 * Adds a Balance entry for no Rental to a Member's Balance, with its note as typed, or none if
 * nothing was typed: nothing at all for £0.
 */
async function addEntry(
	db: ShopStaffDatabase,
	memberId: number,
	kind: "payment" | "adjustment",
	entry: { amountPence: number; note?: string | undefined },
	at: Date,
): Promise<void> {
	if (entry.amountPence === 0) {
		return;
	}
	await db
		.insertInto("shop.balance_entry")
		.values({
			member_id: memberId,
			kind,
			amount_pence: entry.amountPence,
			occurred_at: at,
			note: entry.note?.trim() || null,
		})
		.execute();
}

/** A Balance from its signed sum, negative when the Member owes. */
export function balanceOf(pence: number): Balance {
	if (pence < 0) {
		return { state: "owing", pence: -pence };
	}
	return { state: pence > 0 ? "inCredit" : "clear", pence };
}
