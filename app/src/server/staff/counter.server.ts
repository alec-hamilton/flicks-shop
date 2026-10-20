import { type InferResult, sql } from "kysely";
import type { Balance } from "#/lib/balance";
import type { CopyStateCode } from "#/lib/copyDetails";
import { copyLabelTyped } from "#/lib/copyLabel";
import { dueDateRefusal, returnedDateRefusal } from "#/lib/visitRules";
import type { ShopStaffDatabase } from "./connection.server";
import {
	dayInBristol,
	dayInBristolOf,
	daysAfter,
	onDayInBristolAtTimeOf,
} from "./days";
import {
	adjustBalance,
	chargeForRental,
	memberBalance,
	recordPayment,
} from "./money.server";
import { backCatalogueTerms, overdueOn } from "./rentalTerms";

/** A Copy for a Member to rent, as a line of their visit for Staff to check with them. */
export type RentalLine = {
	copyLabel: string;
	titleNumber: number;
	titleName: string;
	/** Its Release's Format, as Staff read it. */
	format: string;
	/**
	 * What it rents for unless Staff change it, in pence: its Release's rental price, or the price
	 * of back-catalogue terms if it has none.
	 */
	rentalPricePence: number;
	/**
	 * The day it's due back unless Staff change it, in Bristol as YYYY-MM-DD: today plus its
	 * Release's loan period.
	 */
	dueDate: string;
	/** Why it can't go out, or null if it can. */
	refusal: Refusal | null;
};

/** Why a Copy can't go out. */
export type Refusal =
	/**
	 * It's Out already: settling that comes first, by booking it in from whoever has it, by the
	 * usual return rules.
	 */
	| {
			refused: "out";
			/** Who has it. */
			member: {
				memberNumber: number;
				forenames: string | null;
				surname: string | null;
			};
			/** The day it went out to them in Bristol, as YYYY-MM-DD. */
			outDate: string;
			/**
			 * The day it's due back from them in Bristol, as YYYY-MM-DD. Imported Rentals may have
			 * none.
			 */
			dueDate: string | null;
			/** What each day it's Overdue adds to their Overdue fee, in pence, as it went out with. */
			overdueRatePence: number;
	  }
	/** Its Copy state isn't in stock, as every Copy Out must be. */
	| { refused: "notInStock"; copyState: string }
	/** Its Due date is before today: confirming only, as one typed before midnight can be. */
	| { refused: "dueBeforeToday" }
	/** Its Due date is more than a year after today: confirming only. */
	| { refused: "dueOverAYearAhead" }
	/** No Copy has its label any more: confirming only. */
	| { refused: "noSuchCopy" };

/** What a Copy label typed in the label box found. */
export type LabelFound =
	| { found: "copy"; line: RentalLine }
	/**
	 * No Copy has the label. Its Title number's Title is offered instead, or null if no Title has
	 * the number.
	 */
	| { found: "none"; copyLabel: string; title: TitleToPickFrom | null };

/**
 * A Title an unknown label names, with the Copies of it the shop still has, every one but Retired
 * ones, for Staff to pick the right one from.
 */
export type TitleToPickFrom = {
	titleNumber: number;
	titleName: string;
	/** By Copy label. */
	copies: TitleCopy[];
};

/** One of a Title's Copies, as an unknown label offers it. */
export type TitleCopy = {
	copyLabel: string;
	format: string;
	/** Its Copy state, as Staff read it. */
	copyState: string;
};

/** A Format's name, as Staff read it. */
const formatName = sql<string>`coalesce(format.description, format.code)`;

/** What each Copy label typed in the label box finds, at `now`. */
export async function findCopies(
	db: ShopStaffDatabase,
	typed: string,
	now: Date,
): Promise<LabelFound[]> {
	const labels = copyLabelsTyped(typed);
	if (labels.length === 0) {
		return [];
	}
	const today = dayInBristol(now);
	const lines = new Map(
		(await copiesLabelled(db, labels).execute()).map((copy) => [
			copy.label,
			{
				copyLabel: copy.label,
				titleNumber: copy.title_number,
				titleName: copy.title_name,
				format: copy.format,
				rentalPricePence:
					copy.rental_price_pence ?? backCatalogueTerms.rentalPricePence,
				dueDate: daysAfter(today, copy.loan_period_days),
				refusal: refusalOf(copy),
			},
		]),
	);
	const titles = await titlesToPickFrom(
		db,
		labels.filter((label) => !lines.has(label)),
	);
	return labels.map((label): LabelFound => {
		const line = lines.get(label);
		if (line) {
			return { found: "copy", line };
		}
		const titleNumber = titleNumberOf(label);
		return {
			found: "none",
			copyLabel: label,
			title: (titleNumber !== null && titles.get(titleNumber)) || null,
		};
	});
}

/** The Copies with these labels, each with what renting it out depends on, as it is now. */
function copiesLabelled(db: ShopStaffDatabase, labels: string[]) {
	return db
		.selectFrom("copy")
		.innerJoin("release", "release.id", "copy.release_id")
		.innerJoin("title", "title.title_number", "release.title_number")
		.innerJoin("format", "format.code", "release.format_code")
		.innerJoin("copy_state", "copy_state.code", "copy.copy_state_code")
		.leftJoin("shop.rental as out", (join) =>
			join.onRef("out.copy_id", "=", "copy.id").on("out.ending", "is", null),
		)
		.leftJoin("shop.member as out_member", "out_member.id", "out.member_id")
		.select([
			"copy.id",
			"copy.label",
			"copy.copy_state_code",
			"copy_state.description as copy_state",
			"title.title_number",
			"title.name as title_name",
			formatName.as("format"),
			"release.rental_price_pence",
			"release.overdue_rate_pence",
			"release.loan_period_days",
			"out_member.member_number as out_member_number",
			"out_member.forenames as out_member_forenames",
			"out_member.surname as out_member_surname",
			dayInBristolOf("out.out_at").as("out_date"),
			// Due dates are days in Bristol, whatever time of day the Rental is due.
			dayInBristolOf("out.due_at").as("out_due_date"),
			"out.overdue_rate_pence as out_overdue_rate_pence",
		])
		.where("copy.label", "in", labels);
}

/** Why a Copy can't go out, or null if it can. */
function refusalOf(
	copy: InferResult<ReturnType<typeof copiesLabelled>>[number],
): Refusal | null {
	if (copy.out_member_number !== null && copy.out_date !== null) {
		return {
			refused: "out",
			member: {
				memberNumber: copy.out_member_number,
				forenames: copy.out_member_forenames,
				surname: copy.out_member_surname,
			},
			outDate: copy.out_date,
			dueDate: copy.out_due_date,
			// Only pre-2001 Rentals have none, and they have no Copy, so are never Out.
			overdueRatePence: copy.out_overdue_rate_pence ?? 0,
		};
	}
	if (copy.copy_state_code !== "in_stock") {
		return { refused: "notInStock", copyState: copy.copy_state };
	}
	return null;
}

/** The Titles that unknown labels' Title numbers name, each with its Copies but Retired ones. */
async function titlesToPickFrom(
	db: ShopStaffDatabase,
	unknownLabels: string[],
): Promise<Map<number, TitleToPickFrom>> {
	const titleNumbers = [
		...new Set(
			unknownLabels
				.map(titleNumberOf)
				.filter((titleNumber) => titleNumber !== null),
		),
	];
	if (titleNumbers.length === 0) {
		return new Map();
	}
	const titles = await db
		.selectFrom("title")
		.select(["title_number", "name"])
		.where("title_number", "in", titleNumbers)
		.execute();
	const copies = await db
		.selectFrom("copy")
		.innerJoin("release", "release.id", "copy.release_id")
		.innerJoin("format", "format.code", "release.format_code")
		.innerJoin("copy_state", "copy_state.code", "copy.copy_state_code")
		.select([
			"release.title_number",
			"copy.label",
			formatName.as("format"),
			"copy_state.description as copy_state",
		])
		.where("release.title_number", "in", titleNumbers)
		.where("copy.copy_state_code", "<>", "retired")
		.orderBy("copy.label")
		.execute();
	return new Map(
		titles.map((title) => [
			title.title_number,
			{
				titleNumber: title.title_number,
				titleName: title.name,
				copies: copies
					.filter((copy) => copy.title_number === title.title_number)
					.map((copy) => ({
						copyLabel: copy.label,
						format: copy.format,
						copyState: copy.copy_state,
					})),
			},
		]),
	);
}

/** The Title number a Copy label starts with, or null if it doesn't start with one. */
function titleNumberOf(label: string): number | null {
	// Short enough to be a Title number Postgres can store.
	const digits = /^\d{1,9}(?!\d)/.exec(label);
	return digits ? Number(digits[0]) : null;
}

/** The Copy labels typed, separated by spaces, each once in the order typed, as written. */
function copyLabelsTyped(typed: string): string[] {
	const labels = typed
		.split(/\s+/)
		.filter((label) => label !== "")
		.map(copyLabelTyped);
	return [...new Set(labels)];
}

/** What a Copy label typed to book its Copy in found. */
export type CopyOutFound =
	/** Its Copy, Out to the Member with this Member number. */
	| { found: "out"; copyLabel: string; memberNumber: number }
	/** Its Copy, which isn't Out, so there's nothing to book in. */
	| { found: "notOut"; copyLabel: string }
	/**
	 * Its Copy, which isn't Out, as its Copy state is missing or stolen: a disc that's turned up,
	 * for Staff to put back in stock so it can be rented again.
	 */
	| { found: "missingOrStolen"; copyLabel: string; copyState: string }
	/** No Copy has it. */
	| { found: "none"; copyLabel: string };

/** The Copy states a Copy typed to book in is offered back into stock from, once it turns up. */
const missingOrStolen: ReadonlySet<string> = new Set<CopyStateCode>([
	"missing",
	"stolen",
]);

/** Who has the Copy with the label typed Out, for Staff to book it in on their page. */
export async function findCopyOut(
	db: ShopStaffDatabase,
	typed: string,
): Promise<CopyOutFound> {
	const copyLabel = copyLabelTyped(typed);
	const copy = await copiesLabelled(db, [copyLabel]).executeTakeFirst();
	if (!copy) {
		return { found: "none", copyLabel };
	}
	if (copy.out_member_number !== null) {
		return { found: "out", copyLabel, memberNumber: copy.out_member_number };
	}
	// A Copy Out is always in stock, so only one that isn't Out can be missing or stolen.
	if (missingOrStolen.has(copy.copy_state_code)) {
		return { found: "missingOrStolen", copyLabel, copyState: copy.copy_state };
	}
	return { found: "notOut", copyLabel };
}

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
	 * Nothing of it was recorded, since these of its Rentals, returns and Never returned endings
	 * were refused.
	 */
	| { confirmed: false; refusals: VisitRefusals };

/** The Rentals, returns and Never returned endings of a visit that were refused. */
export type VisitRefusals = {
	rentals: LineRefused[];
	returns: ReturnRefused[];
	neverReturned: NeverReturnedRefused[];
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

/** Rolls a visit back, since some of it was refused. */
class VisitRefused extends Error {
	constructor(readonly refusals: VisitRefusals) {
		super("Some of the visit was refused.");
	}
}

/**
 * Records a visit, at `now`, all of it or none of it: each return, with its Overdue fee; each
 * Never returned ending, with its charge; each Rental Out from now, with the price and Due date
 * Staff agreed and its Release's overdue rate as it is now, and its price charged to the Member's
 * Balance; then the adjustment, the payment and the note about the Member. If any return, ending
 * or line is refused, nothing is recorded, and each refused one says why. Null, recording nothing,
 * if no Member has the Member number.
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
			for (const line of visit.rentals) {
				const refusal = await rentOut(trx, memberId, line, now);
				if (refusal) {
					refusals.rentals.push({ copyLabel: line.copyLabel, refusal });
				}
			}
			if (
				refusals.rentals.length > 0 ||
				refusals.returns.length > 0 ||
				refusals.neverReturned.length > 0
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
 * price to their Balance, unless it's refused. Its overdue rate is its Release's, or that of
 * back-catalogue terms if it has none. In a transaction, which a refusal rolls back.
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
 * Adds what Staff wrote about a Member or a Rental at `now`, as typed: nothing, if they typed
 * nothing. A note has no author, since Staff share one sign-in, so Staff initial it themselves.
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
