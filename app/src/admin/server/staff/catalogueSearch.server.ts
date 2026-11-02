import type { CatalogueSearch } from "#/admin/lib/catalogueSearch";
import {
	type Choice,
	titleSortOrder,
	titlesSearched,
} from "./catalogue.server";
import type { ShopStaffDatabase } from "./connection.server";
import { dayInBristolOf } from "./days";

/** What a Title search found. */
export type TitlesFound =
	| { found: "one"; titleNumber: number }
	| {
			found: "rows";
			/** In Title order, then by Title number, then by Format: the first 500. */
			rows: TitleRow[];
			/** How many rows match in all, more than are listed when over 500 do. */
			rowCount: number;
	  }
	| { found: "none" };

/** One of a Title's Releases a search found, or the Title, if it has none. */
export type TitleRow = {
	titleNumber: number;
	name: string;
	yearMade: number | null;
	certificate: Choice | null;
	/** 1 to 5, or null if it has none. */
	starRating: number | null;
	/** The Title's, the same on each of its Releases. */
	allTimeRentalCount: number;
	/** The Release, or null for a Title with no Release. */
	release: {
		format: Choice;
		/** Every one but Retired ones, by Copy label. */
		copies: RowCopy[];
	} | null;
};

/** One of a Release's Copies, as a row lists it. */
export type RowCopy =
	| { copyLabel: string; is: "onTheShelf" }
	/** Its Due date in Bristol, as YYYY-MM-DD: imported Rentals may have none. */
	| { copyLabel: string; is: "out"; dueDate: string | null }
	/** Not in stock, so damaged, missing or stolen: its Copy state, as Staff read it. */
	| { copyLabel: string; is: "notInStock"; copyState: string };

/** The most rows a search lists. */
const mostListed = 500;

/**
 * Finds the Titles a search names, as `titlesSearched` matches them, keywords and all, and lists a
 * row for each of their Releases, or for a Title with none, unless it found just one Title.
 */
export async function searchTitles(
	db: ShopStaffDatabase,
	search: CatalogueSearch,
): Promise<TitlesFound> {
	const rows = await titlesSearched(
		search.words,
		(matching) =>
			db
				.selectFrom("title")
				.leftJoin(
					"certification",
					"certification.code",
					"title.certification_code",
				)
				.leftJoin("release", "release.title_number", "title.title_number")
				.leftJoin("format", "format.code", "release.format_code")
				.select((eb) => [
					"title.title_number",
					"title.name",
					"title.year_made",
					"title.certification_code",
					"certification.description as certification_description",
					"title.rating",
					"title.all_time_rental_count",
					"release.id as release_id",
					"format.code as format_code",
					"format.description as format_description",
					// Before the limit, so every row the search matches.
					eb.fn.countAll<string>().over().as("row_count"),
				])
				.where(matching)
				.orderBy(titleSortOrder)
				.orderBy("title.title_number")
				.orderBy("format.description", (order) => order.asc().nullsLast())
				.orderBy("format.code")
				.limit(mostListed)
				.execute(),
		{ keywords: true },
	);
	const [first] = rows;
	if (!first) {
		return { found: "none" };
	}
	const rowCount = Number(first.row_count);
	// Every row it matched is listed, and all are one Title's.
	if (
		rowCount === rows.length &&
		rows.every((row) => row.title_number === first.title_number)
	) {
		return { found: "one", titleNumber: first.title_number };
	}
	const copies = await releaseCopies(
		db,
		rows.flatMap((row) => (row.release_id === null ? [] : [row.release_id])),
	);
	return {
		found: "rows",
		rows: rows.map((row) => ({
			titleNumber: row.title_number,
			name: row.name,
			yearMade: row.year_made,
			certificate: row.certification_code
				? {
						code: row.certification_code,
						description: row.certification_description,
					}
				: null,
			starRating: row.rating,
			allTimeRentalCount: row.all_time_rental_count,
			release:
				row.release_id !== null && row.format_code !== null
					? {
							format: {
								code: row.format_code,
								description: row.format_description,
							},
							copies: copies.get(row.release_id) ?? [],
						}
					: null,
		})),
		rowCount,
	};
}

/**
 * The Copies of these Releases but Retired ones, by Release, each Release's by Copy label. A
 * Release with none has no entry.
 */
async function releaseCopies(
	db: ShopStaffDatabase,
	releaseIds: number[],
): Promise<Map<number, RowCopy[]>> {
	if (releaseIds.length === 0) {
		return new Map();
	}
	const copies = await db
		.selectFrom("copy")
		.innerJoin("copy_state", "copy_state.code", "copy.copy_state_code")
		.leftJoin("shop.rental as out", (join) =>
			join.onRef("out.copy_id", "=", "copy.id").on("out.ending", "is", null),
		)
		.select([
			"copy.release_id",
			"copy.label",
			"copy.copy_state_code",
			"copy_state.description as copy_state",
			"out.id as out_id",
			// Due dates are days in Bristol, whatever time of day the Rental is due.
			dayInBristolOf("out.due_at").as("out_due_date"),
		])
		.where("copy.release_id", "in", releaseIds)
		.where("copy.copy_state_code", "<>", "retired")
		.orderBy("copy.label")
		.execute();
	const byRelease = new Map<number, RowCopy[]>();
	for (const copy of copies) {
		const ofRelease = byRelease.get(copy.release_id) ?? [];
		ofRelease.push(
			copy.out_id !== null
				? { copyLabel: copy.label, is: "out", dueDate: copy.out_due_date }
				: copy.copy_state_code === "in_stock"
					? { copyLabel: copy.label, is: "onTheShelf" }
					: {
							copyLabel: copy.label,
							is: "notInStock",
							copyState: copy.copy_state,
						},
		);
		byRelease.set(copy.release_id, ofRelease);
	}
	return byRelease;
}
