import { titleSortOrder, titlesSearched } from "../catalogue.server";
import type { ShopStaffDatabase } from "../connection.server";
import { type TitleCopy, titleCopies } from "./titleCopies.server";

/** What a search by Title found. */
export type TitleCopiesFound =
	/** As lists sort them. */
	| { found: "titles"; titles: TitleWithCopies[] }
	/** More than Staff can pick from: they narrow the search instead. */
	| { found: "tooMany" }
	| { found: "none" };

/**
 * A Title a search by Title found, with the Copies of it the shop still has, every one but Retired
 * ones, for Staff to pick the one in their hand from.
 */
export type TitleWithCopies = {
	titleNumber: number;
	titleName: string;
	yearMade: number | null;
	/** Those On the shelf first, then by Copy label. */
	copies: TitleCopy[];
};

/** The most Titles a search by Title lists, as many as the Titles search lists. */
const mostListed = 50;

/**
 * Finds the Titles a search by Title names, as the Titles search matches them, leaving out those
 * with no Copy but Retired ones, since none of theirs can go out. Each comes with its Copies but
 * Retired ones.
 */
export async function findTitleCopies(
	db: ShopStaffDatabase,
	query: string,
): Promise<TitleCopiesFound> {
	const titles = await titlesSearched(query, (matching) =>
		db
			.selectFrom("title")
			.select(["title_number", "name", "year_made"])
			.where(matching)
			.where(({ exists, selectFrom }) =>
				exists(
					selectFrom("copy")
						.innerJoin("release", "release.id", "copy.release_id")
						.select("copy.id")
						.whereRef("release.title_number", "=", "title.title_number")
						.where("copy.copy_state_code", "<>", "retired"),
				),
			)
			.orderBy(titleSortOrder)
			.orderBy("title_number")
			// One more than it lists, to tell too many.
			.limit(mostListed + 1)
			.execute(),
	);
	if (titles.length === 0) {
		return { found: "none" };
	}
	if (titles.length > mostListed) {
		return { found: "tooMany" };
	}
	const copies = await titleCopies(
		db,
		titles.map((title) => title.title_number),
	);
	return {
		found: "titles",
		titles: titles.map((title) => ({
			titleNumber: title.title_number,
			titleName: title.name,
			yearMade: title.year_made,
			// Sorting keeps the order by Copy label among those On the shelf, and among the rest.
			copies: [...(copies.get(title.title_number) ?? [])].sort(
				(a, b) => Number(b.is === "onTheShelf") - Number(a.is === "onTheShelf"),
			),
		})),
	};
}
