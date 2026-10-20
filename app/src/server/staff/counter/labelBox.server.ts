import { type InferResult, sql } from "kysely";
import type { CopyStateCode } from "#/lib/copyDetails";
import { copyLabelTyped } from "#/lib/copyLabel";
import type { ShopStaffDatabase } from "../connection.server";
import { dayInBristol, dayInBristolOf, daysAfter } from "../days";
import { backCatalogueTerms } from "../rentalTerms";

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
export function copiesLabelled(db: ShopStaffDatabase, labels: string[]) {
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
export function refusalOf(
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
