import { jsonArrayFrom } from "kysely/helpers/postgres";
import { choiceName } from "#/admin/lib/format";
import { type Choice, titleSortOrder } from "./catalogue.server";
import type { ShopStaffDatabase } from "./connection.server";
import { dayInBristol, dayInBristolOf } from "./days";
import { type Overdue, overdueOn } from "./rentalTerms";

/** An Out Copy, as Staff see what's Out. */
export type OutCopy = {
	/** Who has it Out. */
	member: {
		memberNumber: number;
		forenames: string | null;
		surname: string | null;
	};
	titleNumber: number;
	titleName: string;
	/** Its Release's. */
	format: Choice;
	copyLabel: string;
	/** The day it went out in Bristol, as YYYY-MM-DD. */
	outDate: string;
	/** The day it's due back in Bristol, as YYYY-MM-DD. Imported Rentals may have none. */
	dueDate: string | null;
	/** How Overdue it is today, or null if it isn't. */
	overdue: Overdue | null;
};

/**
 * Every Out Copy at `now`, soonest due first, so those whose Rentals are Overdue come first, as the
 * Overdue Rentals list has them, then by Member number, then by Copy label, and those with no Due
 * date last.
 */
export async function outCopies(
	db: ShopStaffDatabase,
	now: Date,
): Promise<OutCopy[]> {
	const today = dayInBristol(now);
	const rentals = await outRentals(db)
		.innerJoin("release", "release.id", "copy.release_id")
		.innerJoin("format", "format.code", "release.format_code")
		.select([
			"title.title_number",
			"format.code as format_code",
			"format.description as format_description",
		])
		.execute();
	return rentals.map((rental) => ({
		member: {
			memberNumber: rental.member_number,
			forenames: rental.forenames,
			surname: rental.surname,
		},
		titleNumber: rental.title_number,
		titleName: rental.title_name,
		format: {
			code: rental.format_code,
			description: rental.format_description,
		},
		copyLabel: rental.label,
		outDate: rental.out_date,
		dueDate: rental.due_date,
		overdue: overdueToday(today, rental),
	}));
}

/** An Overdue Rental, as Staff chase it. */
export type OverdueRental = {
	/** Who has it Out, with what to reach them by. */
	member: {
		memberNumber: number;
		forenames: string | null;
		surname: string | null;
		/** One free-text block, its lines as written. */
		address: string | null;
		mobilePhone: string | null;
		homePhone: string | null;
		workPhone: string | null;
		email: string | null;
	};
	titleName: string;
	copyLabel: string;
	/** The day it went out in Bristol, as YYYY-MM-DD. */
	outDate: string;
	/** The day it was due back in Bristol, as YYYY-MM-DD. */
	dueDate: string;
	/** How Overdue it is today. */
	overdue: Overdue;
};

/**
 * Every Overdue Rental at `now`, longest Overdue first, then by Member number, so a Member's
 * Copies due the same day are together, then by Copy label.
 */
export async function overdueRentals(
	db: ShopStaffDatabase,
	now: Date,
): Promise<OverdueRental[]> {
	const today = dayInBristol(now);
	const rentals = await outRentals(db)
		.select([
			"shop.member.address",
			"shop.member.mobile_phone",
			"shop.member.home_phone",
			"shop.member.work_phone",
			"shop.member.email",
		])
		// Due before today, so Overdue: Due dates are days in Bristol, whatever time of day the
		// Rental is due. Those with none, as some imported ones have, are never Overdue.
		.where(dayInBristolOf("shop.rental.due_at"), "<", today)
		.execute();
	return rentals.flatMap((rental) => {
		const overdue = overdueToday(today, rental);
		// Never null, as each was due before today.
		if (!overdue || rental.due_date === null) {
			return [];
		}
		return [
			{
				member: {
					memberNumber: rental.member_number,
					forenames: rental.forenames,
					surname: rental.surname,
					address: rental.address,
					mobilePhone: rental.mobile_phone,
					homePhone: rental.home_phone,
					workPhone: rental.work_phone,
					email: rental.email,
				},
				titleName: rental.title_name,
				copyLabel: rental.label,
				outDate: rental.out_date,
				dueDate: rental.due_date,
				overdue,
			},
		];
	});
}

/**
 * The query the lists of what's Out build on: every Rental Out, with who has it, its Title, its
 * Copy label and its days, soonest due first, which among those Overdue is longest Overdue first,
 * then by Member number, so a Member's Copies due the same day are together, then by Copy label,
 * and those with no Due date last.
 */
function outRentals(db: ShopStaffDatabase) {
	return db
		.selectFrom("shop.rental")
		.innerJoin("shop.member", "shop.member.id", "shop.rental.member_id")
		.innerJoin("copy", "copy.id", "shop.rental.copy_id")
		.innerJoin("title", "title.title_number", "shop.rental.title_number")
		.select([
			"shop.member.member_number",
			"shop.member.forenames",
			"shop.member.surname",
			"title.name as title_name",
			"copy.label",
			dayInBristolOf("shop.rental.out_at").$castTo<string>().as("out_date"),
			dayInBristolOf("shop.rental.due_at").as("due_date"),
			"shop.rental.overdue_rate_pence",
		])
		.where("shop.rental.ending", "is", null)
		.orderBy("due_date", (order) => order.asc().nullsLast())
		.orderBy("shop.member.member_number")
		.orderBy("copy.label");
}

/** How Overdue an Out Rental is today, or null if it isn't, by the rule the Member page uses. */
function overdueToday(
	today: string,
	rental: { due_date: string | null; overdue_rate_pence: number | null },
): Overdue | null {
	return overdueOn(today, {
		dueDate: rental.due_date,
		// Only pre-2001 Rentals have none, and they have no Copy, so are never Out.
		overdueRatePence: rental.overdue_rate_pence ?? 0,
	});
}

/** How long each of the lists is, for every Staff page to show beside them. */
export type ListCounts = {
	/** Out Copies, as the Out Copies list has them. */
	out: number;
	/** Overdue Rentals, as the Overdue Rentals list has them. */
	overdue: number;
	/** missing Copies, as the missing Copies list has them. */
	missing: number;
};

/**
 * How many Copies are Out, how many Rentals are Overdue and how many Copies are missing at `now`,
 * by the lists' own rules.
 */
export async function listCounts(
	db: ShopStaffDatabase,
	now: Date,
): Promise<ListCounts> {
	const today = dayInBristol(now);
	const [rentals, missing] = await Promise.all([
		db
			.selectFrom("shop.rental")
			.select((eb) => [
				eb.fn.countAll<string>().as("out"),
				eb.fn
					.countAll<string>()
					.filterWhere(dayInBristolOf("shop.rental.due_at"), "<", today)
					.as("overdue"),
			])
			.where("shop.rental.ending", "is", null)
			.executeTakeFirstOrThrow(),
		db
			.selectFrom("copy")
			.select((eb) => eb.fn.countAll<string>().as("count"))
			.where("copy.copy_state_code", "=", "missing")
			.executeTakeFirstOrThrow(),
	]);
	return {
		out: Number(rentals.out),
		overdue: Number(rentals.overdue),
		missing: Number(missing.count),
	};
}

/** A missing Copy, as Staff look for it. */
export type MissingCopy = {
	titleNumber: number;
	titleName: string;
	/** Its Release's. */
	format: Choice;
	copyLabel: string;
};

/** Every Copy whose Copy state is missing, by Title as lists sort them, then by Copy label. */
export async function missingCopies(
	db: ShopStaffDatabase,
): Promise<MissingCopy[]> {
	const copies = await db
		.selectFrom("copy")
		.innerJoin("release", "release.id", "copy.release_id")
		.innerJoin("title", "title.title_number", "release.title_number")
		.innerJoin("format", "format.code", "release.format_code")
		.select([
			"title.title_number",
			"title.name as title_name",
			"format.code as format_code",
			"format.description as format_description",
			"copy.label",
		])
		.where("copy.copy_state_code", "=", "missing")
		.orderBy(titleSortOrder)
		.orderBy("title.title_number")
		.orderBy("copy.label")
		.execute();
	return copies.map((copy) => ({
		titleNumber: copy.title_number,
		titleName: copy.title_name,
		format: { code: copy.format_code, description: copy.format_description },
		copyLabel: copy.label,
	}));
}

/** The catalogue spreadsheet, for anyone who likes browsing the catalogue as a list: a CSV file to download. */
export type CatalogueSpreadsheet = {
	/** What it downloads as, with the day it was made. */
	fileName: string;
	/** Its contents. */
	csv: string;
};

/**
 * The catalogue spreadsheet, as it is `now`: a row for each Release with an in-stock Copy for rent
 * that isn't Hidden, by sort title, with its Title's number, name and year made, its Format and
 * running time, and its Title's certificate, main Language and Countries.
 */
export async function catalogueSpreadsheet(
	db: ShopStaffDatabase,
	now: Date,
): Promise<CatalogueSpreadsheet> {
	const releases = await db
		.selectFrom("release")
		.innerJoin("title", "title.title_number", "release.title_number")
		.innerJoin("format", "format.code", "release.format_code")
		.leftJoin("certification", "certification.code", "title.certification_code")
		.leftJoin("title_language", (join) =>
			join
				.onRef("title_language.title_number", "=", "title.title_number")
				.on("title_language.is_main", "=", true),
		)
		.leftJoin("language", "language.code", "title_language.language_code")
		.select((eb) => [
			"title.title_number",
			"title.name",
			"title.year_made",
			"format.code as format_code",
			"format.description as format_description",
			"release.running_time_minutes",
			"certification.code as certification_code",
			"certification.description as certification_description",
			"language.code as language_code",
			"language.description as language_description",
			// As a Title's page lists them.
			jsonArrayFrom(
				eb
					.selectFrom("title_country")
					.innerJoin("country", "country.code", "title_country.country_code")
					.select(["country.code", "country.description"])
					.whereRef("title_country.title_number", "=", "title.title_number")
					.orderBy("country.description")
					.orderBy("country.code"),
			).as("countries"),
		])
		// With a Copy anyone can rent: in stock and not Hidden, as the public catalogue counts a
		// Title's, and for rent too, which the public catalogue doesn't ask.
		.where(({ exists, selectFrom }) =>
			exists(
				selectFrom("copy")
					.select("copy.id")
					.whereRef("copy.release_id", "=", "release.id")
					.where("copy.copy_state_code", "=", "in_stock")
					.where("copy.hidden_from_public", "=", false)
					.where("copy.for_rent", "=", true),
			),
		)
		.orderBy(titleSortOrder)
		.orderBy("title.title_number")
		// As a Title's page lists its Releases.
		.orderBy("format.description", (order) => order.asc().nullsLast())
		.orderBy("format.code")
		.execute();
	const lines = [
		[
			"Title number",
			"Name",
			"Year made",
			"Format",
			"Running time (minutes)",
			"Certificate",
			"Main Language",
			"Countries",
		],
		...releases.map((release) => [
			String(release.title_number),
			release.name,
			release.year_made === null ? "" : String(release.year_made),
			spreadsheetValue(release.format_code, release.format_description),
			release.running_time_minutes === null
				? ""
				: String(release.running_time_minutes),
			spreadsheetValue(
				release.certification_code,
				release.certification_description,
			),
			spreadsheetValue(release.language_code, release.language_description),
			release.countries.map(choiceName).join(", "),
		]),
	];
	return {
		fileName: `20th-century-flicks-catalogue-${dayInBristol(now)}.csv`,
		// A byte order mark first, so Excel reads it as UTF-8, not as Windows' own encoding.
		csv: `\uFEFF${lines.map(csvLine).join("")}`,
	};
}

/** A Format, certificate or Language in the spreadsheet, as Staff read it, or blank for none. */
function spreadsheetValue(
	code: string | null,
	description: string | null,
): string {
	return code === null ? "" : choiceName({ code, description });
}

/**
 * A line of CSV, as RFC 4180 has it: its values separated by commas, any with a comma, quote or
 * line break in it quoted, with its quotes doubled, and the line ended with CRLF.
 */
function csvLine(values: string[]): string {
	return `${values
		.map((value) =>
			/[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value,
		)
		.join(",")}\r\n`;
}
