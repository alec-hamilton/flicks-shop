import type { Balance } from "#/admin/lib/balance";
import {
	type DueDateRefusal,
	dueDateRefusal,
	returnedDateRefusal,
} from "#/admin/lib/visitRules";
import type { ShopStaffDatabase } from "./connection.server";
import {
	copiesLabelled,
	type Refusal,
	refusalOf,
} from "./counter/labelBox.server";
import { dayInBristol, dayInBristolOf, onDayInBristolAtTimeOf } from "./days";
import {
	adjustBalance,
	chargeForRental,
	memberBalance,
	recordPayment,
} from "./money.server";
import { backCatalogueTerms, overdueOn } from "./rentalTerms";

export {
	type CopyOutFound,
	findCopies,
	findCopyOut,
	type LabelFound,
	type Refusal,
	type RentalLine,
	type TitleToPickFrom,
} from "./counter/labelBox.server";
export type { TitleCopy } from "./counter/titleCopies.server";
export {
	findTitleCopies,
	type TitleCopiesFound,
	type TitleWithCopies,
} from "./counter/titleSearch.server";

/** A visit to the counter, as Staff confirm it. */
export type Visit = {
	memberNumber: number;
	/**
	 * The Copies the Member brought back, each Out to them, and any Out to another Member that Staff
	 * book in from them, as one in Staff's hand is before it goes out to this Member.
	 */
	returns: {
		copyLabel: string;
		/** The day it came back, in Bristol as YYYY-MM-DD. */
		returnedDate: string;
		/**
		 * The Overdue fee Staff agreed, in pence, if they changed the one the rule gives on the day it
		 * came back: 0 waives it.
		 */
		overdueFeePence?: number | undefined;
		/** What Staff wrote about how it came back, such as "scratched on return", if anything. */
		note?: string | undefined;
		/**
		 * The Member number of the other Member it's Out to, if it isn't Out to the Member visiting:
		 * it's booked in on their Rental, and its Overdue fee goes on their Balance.
		 */
		otherMemberNumber?: number | undefined;
	}[];
	/** The Copies Out to the Member that the shop has stopped expecting back. */
	neverReturned: {
		copyLabel: string;
		/** What Staff chose to charge for it, in pence, if anything: 0 charges nothing. */
		chargePence?: number | undefined;
		/** What Staff wrote about the charge, such as that it's for a replacement, if anything. */
		note?: string | undefined;
		/** What its Copy's Copy state becomes: Retired unless Staff chose missing or stolen. */
		copyState?: NeverReturnedCopyState | undefined;
	}[];
	/**
	 * The Copies Out to the Member whose Due dates Staff move, as when the Member keeps them longer,
	 * each to the day they agreed, in Bristol as YYYY-MM-DD.
	 */
	dueDateMoves: { copyLabel: string; dueDate: string }[];
	/** The Copies the Member rents, each with the price and Due date Staff agreed with them. */
	rentals: {
		copyLabel: string;
		rentalPricePence: number;
		/** In Bristol, as YYYY-MM-DD. */
		dueDate: string;
		/** What Staff wrote about how it went out, if anything. */
		note?: string | undefined;
	}[];
	/** What the Member paid, if anything. */
	payment?:
		| {
				/** In pence: negative for a refund. */
				amountPence: number;
				/** What Staff wrote about it, such as that it was an online top-up, if anything. */
				note?: string | undefined;
		  }
		| undefined;
	/** A credit or a charge Staff added by hand, if any. */
	adjustment?:
		| {
				/** In pence: negative for a charge. */
				amountPence: number;
				/** Why, which every adjustment needs. */
				note: string;
		  }
		| undefined;
	/** What Staff wrote about the Member, with their initials, if anything. */
	memberNote?: string | undefined;
	/** The changes Staff made to the Member's own notes, at most one to each. */
	noteChanges: {
		/** The note's identity, as the Member's page has it. */
		noteId: number;
		/** Its text as Staff saw it. */
		seenText: string;
		/** The text Staff typed in its place, or null to delete it. */
		newText: string | null;
	}[];
};

/** The Copy states Staff can give the Copy of a Rental they end as Never returned. */
export type NeverReturnedCopyState = "retired" | "missing" | "stolen";

/** What confirming a visit did. */
export type VisitConfirmed =
	| {
			confirmed: true;
			/** The Member's Balance after it. */
			balance: Balance;
	  }
	/**
	 * Nothing of it was recorded, since these of its Rentals, returns, Never returned endings, due
	 * date moves and note changes were refused.
	 */
	| { confirmed: false; refusals: VisitRefusals };

/**
 * The Rentals, returns, Never returned endings, due date moves and note changes of a visit that
 * were refused.
 */
export type VisitRefusals = {
	rentals: LineRefused[];
	returns: ReturnRefused[];
	neverReturned: NeverReturnedRefused[];
	dueDateMoves: DueDateMoveRefused[];
	noteChanges: NoteChangeRefused[];
};

/** A line of a visit that was refused, by its Copy label, and why. */
export type LineRefused = { copyLabel: string; refusal: Refusal };

/** A return of a visit that was refused, by its Copy label, and why. */
export type ReturnRefused = { copyLabel: string; refusal: ReturnRefusal };

/** Why a Copy can't be booked in. */
export type ReturnRefusal =
	/**
	 * It isn't Out to the Member it's booked in from: it was booked in already, or ended or rented
	 * to someone else since, or no Copy has its label, or no Member has the other Member number it
	 * names.
	 */
	| { refused: "notOut" }
	/** Its return day is before the day its Rental went out. */
	| { refused: "returnBeforeOut" }
	/** Its return day is after today. */
	| { refused: "returnAfterToday" };

/** A Never returned ending of a visit that was refused, by its Copy label, and why. */
export type NeverReturnedRefused = {
	copyLabel: string;
	refusal: NeverReturnedRefusal;
};

/** Why a Rental can't be ended as Never returned. */
export type NeverReturnedRefusal =
	/**
	 * Its Copy isn't Out to the Member: it was booked in or ended already, or rented to someone
	 * else, or no Copy has its label.
	 */
	{ refused: "notOut" };

/** A due date move of a visit that was refused, by its Copy label, and why. */
export type DueDateMoveRefused = {
	copyLabel: string;
	refusal: DueDateMoveRefusal;
};

/** Why a Copy Out's Due date can't be moved. */
export type DueDateMoveRefusal =
	/**
	 * Its Copy isn't Out to the Member: it was booked in or ended since, or rented to someone else,
	 * or no Copy has its label.
	 */
	| { refused: "notOut" }
	/** The day it's moved to is before today, or more than a year after. */
	| { refused: DueDateRefusal };

/** A change to one of the Member's notes that was refused, by the note's identity, and why. */
export type NoteChangeRefused = {
	noteId: number;
	refusal: NoteChangeRefusal;
};

/** Why a change to a note can't be recorded. */
export type NoteChangeRefusal =
	/**
	 * It isn't one of the Member's notes: it was deleted since, or it's another Member's, or a
	 * Rental's or a Copy's.
	 */
	| { refused: "gone" }
	/** Its text isn't what Staff saw: it was edited since. */
	| { refused: "changed" };

/** Rolls a visit back, since some of it was refused. */
class VisitRefused extends Error {
	constructor(readonly refusals: VisitRefusals) {
		super("Some of the visit was refused.");
	}
}

/**
 * Records a visit, at `now`, all of it or none of it: each return, with its Overdue fee; each
 * Never returned ending, with its charge; each due date move; each Rental Out from now, with the price and Due date
 * Staff agreed and its Release's overdue rate as it is now, its price charged to the Member's
 * Balance, and one added to its Title's all-time rental count; each change to the Member's notes;
 * then the adjustment, the payment and the note about the Member. If any return, ending, due date
 * move, line or note change is refused, nothing is recorded, and each refused one says why. Null, recording
 * nothing, if no Member has the Member number.
 */
export async function confirmVisit(
	db: ShopStaffDatabase,
	visit: Visit,
	now: Date,
): Promise<VisitConfirmed | null> {
	try {
		return await db.transaction().execute(async (trx) => {
			const memberId = await memberIdOf(trx, visit.memberNumber);
			if (memberId === undefined) {
				return null;
			}
			const refusals: VisitRefusals = {
				rentals: [],
				returns: [],
				neverReturned: [],
				dueDateMoves: [],
				noteChanges: [],
			};
			// Returns first, so a Copy brought back can go out again in the same visit.
			for (const ret of visit.returns) {
				const refusal = await bookIn(trx, memberId, ret, now);
				if (refusal) {
					refusals.returns.push({ copyLabel: ret.copyLabel, refusal });
				}
			}
			for (const ending of visit.neverReturned) {
				const refusal = await endAsNeverReturned(trx, memberId, ending, now);
				if (refusal) {
					refusals.neverReturned.push({ copyLabel: ending.copyLabel, refusal });
				}
			}
			for (const move of visit.dueDateMoves) {
				const refusal = await moveDueDate(trx, memberId, move, now);
				if (refusal) {
					refusals.dueDateMoves.push({ copyLabel: move.copyLabel, refusal });
				}
			}
			for (const line of visit.rentals) {
				const refusal = await rentOut(trx, memberId, line, now);
				if (refusal) {
					refusals.rentals.push({ copyLabel: line.copyLabel, refusal });
				}
			}
			for (const change of visit.noteChanges) {
				const refusal = await changeNote(trx, memberId, change, now);
				if (refusal) {
					refusals.noteChanges.push({ noteId: change.noteId, refusal });
				}
			}
			if (
				refusals.rentals.length > 0 ||
				refusals.returns.length > 0 ||
				refusals.neverReturned.length > 0 ||
				refusals.dueDateMoves.length > 0 ||
				refusals.noteChanges.length > 0
			) {
				throw new VisitRefused(refusals);
			}
			if (visit.adjustment) {
				await adjustBalance(trx, memberId, visit.adjustment, now);
			}
			if (visit.payment) {
				await recordPayment(trx, memberId, visit.payment, now);
			}
			await addNote(trx, { member_id: memberId }, visit.memberNote, now);
			return {
				confirmed: true,
				balance: await memberBalance(trx, memberId),
			} as const;
		});
	} catch (error) {
		if (error instanceof VisitRefused) {
			return { confirmed: false, refusals: error.refusals };
		}
		throw error;
	}
}

/** The internal key of the Member with this Member number, or undefined if no Member has it. */
async function memberIdOf(
	trx: ShopStaffDatabase,
	memberNumber: number,
): Promise<number | undefined> {
	const member = await trx
		.selectFrom("shop.member")
		.select("id")
		.where("member_number", "=", memberNumber)
		.executeTakeFirst();
	return member?.id;
}

/**
 * Books a Copy that came back in, unless it's refused, ending its Rental as returned on the day it
 * came back, and charges its Overdue fee at `now` to the Balance of the Member it was Out to: the
 * Member visiting, whose ID this is, or the other Member the return names. The fee is the one Staff
 * agreed, or else the one the rule gives on the day it came back. In a transaction, which a refusal
 * rolls back.
 */
async function bookIn(
	trx: ShopStaffDatabase,
	visitingMemberId: number,
	ret: Visit["returns"][number],
	now: Date,
): Promise<ReturnRefusal | null> {
	await lockCopy(trx, ret.copyLabel);
	const memberId =
		ret.otherMemberNumber === undefined
			? visitingMemberId
			: await memberIdOf(trx, ret.otherMemberNumber);
	if (memberId === undefined) {
		return { refused: "notOut" };
	}
	const rental = await rentalOut(trx, memberId, ret.copyLabel)
		.select([
			"shop.rental.id",
			dayInBristolOf("shop.rental.out_at").$castTo<string>().as("out_date"),
			dayInBristolOf("shop.rental.due_at").as("due_date"),
			"shop.rental.overdue_rate_pence",
		])
		.executeTakeFirst();
	if (!rental) {
		return { refused: "notOut" };
	}
	const dateRefusal = returnedDateRefusal(ret.returnedDate, {
		outDate: rental.out_date,
		today: dayInBristol(now),
	});
	if (dateRefusal) {
		return { refused: dateRefusal };
	}
	await trx
		.updateTable("shop.rental")
		.set((eb) => ({
			ending: "returned",
			// At the time of day it is now, on the day it came back, so today's return is now. A
			// Rental can't come back before it went out, so one returned on the day it went out is
			// returned no earlier than that.
			returned_at: eb.fn<Date>("greatest", [
				eb.ref("out_at"),
				onDayInBristolAtTimeOf(ret.returnedDate, now),
			]),
		}))
		.where("id", "=", rental.id)
		.execute();
	const overdueFeePence =
		ret.overdueFeePence ??
		overdueOn(ret.returnedDate, {
			dueDate: rental.due_date,
			// Only pre-2001 Rentals have none, and they have no Copy, so are never Out.
			overdueRatePence: rental.overdue_rate_pence ?? 0,
		})?.feePence ??
		0;
	await chargeForRental(trx, { memberId, id: rental.id }, overdueFeePence, now);
	await addNote(trx, { rental_id: rental.id }, ret.note, now);
	return null;
}

/**
 * Ends a Member's Rental of a Copy the shop has stopped expecting back as Never returned, with
 * no return time, and charges what Staff chose to their Balance at `now`, with their note. It
 * retires the Copy, or marks it missing or stolen if Staff chose, so it leaves the shelf and the
 * website but keeps its history, unless it's refused. In a transaction, which a refusal rolls
 * back.
 */
async function endAsNeverReturned(
	trx: ShopStaffDatabase,
	memberId: number,
	ending: Visit["neverReturned"][number],
	now: Date,
): Promise<NeverReturnedRefusal | null> {
	await lockCopy(trx, ending.copyLabel);
	const rental = await rentalOut(trx, memberId, ending.copyLabel)
		.select(["shop.rental.id", "copy.id as copy_id"])
		.executeTakeFirst();
	if (!rental) {
		return { refused: "notOut" };
	}
	await trx
		.updateTable("shop.rental")
		.set({ ending: "never_returned" })
		.where("id", "=", rental.id)
		.execute();
	await trx
		.updateTable("copy")
		.set({ copy_state_code: ending.copyState ?? "retired" })
		.where("id", "=", rental.copy_id)
		.execute();
	await chargeForRental(
		trx,
		{ memberId, id: rental.id },
		ending.chargePence ?? 0,
		now,
		ending.note,
	);
	return null;
}

/**
 * Moves the Due date of a Member's Rental Out to the day Staff agreed, keeping the time of day it's
 * due, or the time it went out if it had no Due date, unless it's refused. Its Overdue fee then
 * counts from the new day, and no earlier Due date is kept. Nothing is charged for it. In a
 * transaction, which a refusal rolls back.
 */
async function moveDueDate(
	trx: ShopStaffDatabase,
	memberId: number,
	move: Visit["dueDateMoves"][number],
	now: Date,
): Promise<DueDateMoveRefusal | null> {
	await lockCopy(trx, move.copyLabel);
	const rental = await rentalOut(trx, memberId, move.copyLabel)
		.select(["shop.rental.id", "shop.rental.out_at", "shop.rental.due_at"])
		.executeTakeFirst();
	if (!rental) {
		return { refused: "notOut" };
	}
	const dateRefusal = dueDateRefusal(move.dueDate, dayInBristol(now));
	if (dateRefusal) {
		return { refused: dateRefusal };
	}
	await trx
		.updateTable("shop.rental")
		.set({
			due_at: onDayInBristolAtTimeOf(
				move.dueDate,
				rental.due_at ?? rental.out_at,
			),
		})
		.where("id", "=", rental.id)
		.execute();
	return null;
}

/** The Member's Rental Out of the Copy with this label, if any, to select what's needed of it. */
function rentalOut(
	trx: ShopStaffDatabase,
	memberId: number,
	copyLabel: string,
) {
	return trx
		.selectFrom("shop.rental")
		.innerJoin("copy", "copy.id", "shop.rental.copy_id")
		.where("shop.rental.member_id", "=", memberId)
		.where("shop.rental.ending", "is", null)
		.where("copy.label", "=", copyLabel);
}

/**
 * Rents a Copy out to a Member at `now`, at the price and Due date Staff agreed, charging the
 * price to their Balance and adding one to its Title's all-time rental count, unless it's refused.
 * Its overdue rate is its Release's, or that of back-catalogue terms if it has none. In a
 * transaction, which a refusal rolls back.
 */
async function rentOut(
	trx: ShopStaffDatabase,
	memberId: number,
	line: Visit["rentals"][number],
	now: Date,
): Promise<Refusal | null> {
	await lockCopy(trx, line.copyLabel);
	const copy = await copiesLabelled(trx, [line.copyLabel]).executeTakeFirst();
	if (!copy) {
		return { refused: "noSuchCopy" };
	}
	const refusal = refusalOf(copy);
	if (refusal) {
		return refusal;
	}
	const dateRefusal = dueDateRefusal(line.dueDate, dayInBristol(now));
	if (dateRefusal) {
		return { refused: dateRefusal };
	}
	const rental = await trx
		.insertInto("shop.rental")
		.values({
			member_id: memberId,
			title_number: copy.title_number,
			copy_id: copy.id,
			out_at: now,
			// At the time of day it went out, so it's due back on its Due date in Bristol.
			due_at: onDayInBristolAtTimeOf(line.dueDate, now),
			rental_price_pence: line.rentalPricePence,
			overdue_rate_pence:
				copy.overdue_rate_pence ?? backCatalogueTerms.overdueRatePence,
			provenance: "new",
		})
		.returning("id")
		.executeTakeFirstOrThrow();
	await trx
		.updateTable("title")
		.set((eb) => ({
			all_time_rental_count: eb("all_time_rental_count", "+", 1),
		}))
		.where("title_number", "=", copy.title_number)
		.execute();
	await chargeForRental(
		trx,
		{ memberId, id: rental.id },
		line.rentalPricePence,
		now,
	);
	await addNote(trx, { rental_id: rental.id }, line.note, now);
	return null;
}

/**
 * Locks the Copy with this label, if any, until the visit is recorded. Each return, Never returned
 * ending and line locks its Copy before reading it, so nothing changes whether it can be booked in,
 * ended or go out meanwhile, and what's read includes whatever another visit recorded while
 * waiting for it.
 */
async function lockCopy(trx: ShopStaffDatabase, label: string): Promise<void> {
	await trx
		.selectFrom("copy")
		.select("id")
		.where("label", "=", label)
		.forUpdate()
		.execute();
}

/**
 * Gives one of the Member's notes the text Staff typed in its place, trimmed, as edited at `now`,
 * or deletes it, leaving nothing of it (ADR-0012), unless it's refused. It locks the note first,
 * so what's read includes whatever another visit recorded while waiting for it. In a transaction,
 * which a refusal rolls back.
 */
async function changeNote(
	trx: ShopStaffDatabase,
	memberId: number,
	change: Visit["noteChanges"][number],
	now: Date,
): Promise<NoteChangeRefusal | null> {
	const note = await trx
		.selectFrom("shop.note")
		.select("text")
		.where("id", "=", change.noteId)
		.where("member_id", "=", memberId)
		.forUpdate()
		.executeTakeFirst();
	if (!note) {
		return { refused: "gone" };
	}
	if (note.text !== change.seenText) {
		return { refused: "changed" };
	}
	if (change.newText === null) {
		await trx.deleteFrom("shop.note").where("id", "=", change.noteId).execute();
	} else {
		await trx
			.updateTable("shop.note")
			.set({ text: change.newText.trim(), edited_at: now })
			.where("id", "=", change.noteId)
			.execute();
	}
	return null;
}

/**
 * Adds what Staff wrote about a Member or a Rental at `now`, as typed: nothing, if they typed
 * nothing. A note has no author, since Staff may share a sign-in (ADR-0005), so Staff initial it
 * themselves.
 */
async function addNote(
	trx: ShopStaffDatabase,
	about: { member_id: number } | { rental_id: number },
	typed: string | undefined,
	now: Date,
): Promise<void> {
	const text = typed?.trim();
	if (!text) {
		return;
	}
	await trx
		.insertInto("shop.note")
		.values({ ...about, text, created_at: now })
		.execute();
}
