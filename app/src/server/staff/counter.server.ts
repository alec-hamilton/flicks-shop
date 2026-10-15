import { type InferResult, sql } from "kysely";
import type { ShopStaffDatabase } from "./connection.server";
import {
	dayInBristol,
	dayInBristolOf,
	daysAfter,
	onDayInBristolAtTimeOf,
} from "./days";
import { type Balance, chargeForRental, memberBalance } from "./money.server";
import { backCatalogueTerms } from "./rentalTerms";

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
	/** It's Out already: settling that comes first. */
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
	  }
	/** Its Copy state isn't in stock, as every Copy Out must be. */
	| { refused: "notInStock"; copyState: string }
	/** Its Due date is before today: confirming only, as one typed before midnight can be. */
	| { refused: "dueBeforeToday" }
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

/**
 * The Copy labels typed, separated by spaces, each once in the order typed and as Copy labels are
 * written: uppercased, with the hyphen after the Title number added if it was left out, so
 * "1234xa" is 1234-XA.
 */
function copyLabelsTyped(typed: string): string[] {
	const labels = typed
		.split(/\s+/)
		.filter((label) => label !== "")
		.map((label) => label.toUpperCase().replace(/^(\d+)(?=[^\d-])/, "$1-"));
	return [...new Set(labels)];
}

/** A visit to the counter, as Staff confirm it. */
export type Visit = {
	memberNumber: number;
	/** The Copies the Member rents, each with the price and Due date Staff agreed with them. */
	rentals: {
		copyLabel: string;
		rentalPricePence: number;
		/** In Bristol, as YYYY-MM-DD. */
		dueDate: string;
	}[];
};

/** What confirming a visit did. */
export type VisitConfirmed =
	| {
			confirmed: true;
			/** The Member's Balance after it. */
			balance: Balance;
	  }
	/** Nothing of it was recorded, since these lines were refused. */
	| { confirmed: false; refusals: LineRefused[] };

/** A line of a visit that was refused, by its Copy label, and why. */
export type LineRefused = { copyLabel: string; refusal: Refusal };

/** Rolls a visit back, since lines of it were refused. */
class VisitRefused extends Error {
	constructor(readonly refusals: LineRefused[]) {
		super("Lines of the visit were refused.");
	}
}

/**
 * Records a visit, at `now`, all of it or none of it: each Rental Out from now, with the price
 * and Due date Staff agreed and its Release's overdue rate as it is now, and its price charged to
 * the Member's Balance. If any line is refused, nothing is recorded, and each refused line says
 * why. Null, recording nothing, if no Member has the Member number.
 */
export async function confirmVisit(
	db: ShopStaffDatabase,
	visit: Visit,
	now: Date,
): Promise<VisitConfirmed | null> {
	try {
		return await db.transaction().execute(async (trx) => {
			const member = await trx
				.selectFrom("shop.member")
				.select("id")
				.where("member_number", "=", visit.memberNumber)
				.executeTakeFirst();
			if (!member) {
				return null;
			}
			const refusals: LineRefused[] = [];
			for (const line of visit.rentals) {
				const refusal = await rentOut(trx, member.id, line, now);
				if (refusal) {
					refusals.push({ copyLabel: line.copyLabel, refusal });
				}
			}
			if (refusals.length > 0) {
				throw new VisitRefused(refusals);
			}
			return {
				confirmed: true,
				balance: await memberBalance(trx, member.id),
			} as const;
		});
	} catch (error) {
		if (error instanceof VisitRefused) {
			return { confirmed: false, refusals: error.refusals };
		}
		throw error;
	}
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
	// Locked first, so nothing changes whether it can go out until the visit is recorded, and
	// then read, so what's read includes whatever another visit recorded while waiting for it.
	await trx
		.selectFrom("copy")
		.select("id")
		.where("label", "=", line.copyLabel)
		.forUpdate()
		.execute();
	const copy = await copiesLabelled(trx, [line.copyLabel]).executeTakeFirst();
	if (!copy) {
		return { refused: "noSuchCopy" };
	}
	const refusal = refusalOf(copy);
	if (refusal) {
		return refusal;
	}
	// Days as YYYY-MM-DD are in order as text.
	if (line.dueDate < dayInBristol(now)) {
		return { refused: "dueBeforeToday" };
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
	return null;
}
