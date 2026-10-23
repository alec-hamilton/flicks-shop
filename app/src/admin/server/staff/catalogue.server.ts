import {
	type Expression,
	type ExpressionBuilder,
	type SqlBool,
	sql,
} from "kysely";
import { parseTitleNumber } from "#/shared/titleNumber";
import type { DB } from "../database.gen";
import type { ShopStaffDatabase } from "./connection.server";
import { contains, searchWords } from "./search";

export type { CategoryChoice, Choice } from "./catalogue/choices.server";
export {
	addTitle,
	type SuggestedTitleNumbers,
	suggestedTitleNumbers,
	type TitleAdded,
	type TitleFormChoices,
	type TitleUpdated,
	titleFormChoices,
	updateTitle,
} from "./catalogue/titleForm.server";
export {
	type RoleCredits,
	type TitlePage,
	titlePage,
} from "./catalogue/titlePage.server";

/** What a search for Titles found. */
export type TitleSearch =
	| { found: "one"; titleNumber: number }
	/** As lists sort them. */
	| { found: "several"; titles: TitleMatch[] }
	/** More than Staff can pick from: they narrow the search instead. */
	| { found: "tooMany" }
	| { found: "none" };

/** The most Titles a search lists. */
const mostListed = 50;

/** A Title a search found, with enough to tell it from others it found. */
export type TitleMatch = {
	titleNumber: number;
	name: string;
	yearMade: number | null;
};

/** Finds the Titles a search names, as `titlesSearched` matches them. */
export async function findTitle(
	db: ShopStaffDatabase,
	query: string,
): Promise<TitleSearch> {
	return searchFound(
		await titlesSearched(query, (matching) =>
			listedTitles(db).where(matching).execute(),
		),
	);
}

/** Which Titles a search keeps, for a query on `title`. */
type TitleMatching = (
	eb: ExpressionBuilder<DB, "title">,
) => Expression<SqlBool>;

/**
 * The Titles a search names, as `listTitles` lists those a matching keeps. A Title number matches
 * exactly, and so does a name that is just that number, since some films are named one, as 1984
 * is, that another Title has. Otherwise every word typed must match part of the Title's name,
 * whatever the case and accents.
 */
export async function titlesSearched<Row>(
	query: string,
	listTitles: (matching: TitleMatching) => Promise<Row[]>,
): Promise<Row[]> {
	const titleNumber = parseTitleNumber(query);
	if (titleNumber !== null) {
		const numbered = await listTitles((eb) =>
			eb.or([
				eb("title.title_number", "=", titleNumber),
				eb(sql<string>`btrim(title.name)`, "=", String(titleNumber)),
			]),
		);
		if (numbered.length > 0) {
			return numbered;
		}
	}
	const words = searchWords(query);
	if (words.length === 0) {
		return [];
	}
	const name = sql<string>`shop.searchable(title.name)`;
	return listTitles((eb) => eb.and(words.map((word) => contains(name, word))));
}

/**
 * A Title as lists sort Titles, for a query on `title`: by its sort title, or its name if it has
 * none, whatever the case and accents. Lists then order Titles that sort alike by Title number.
 */
export const titleSortOrder = sql`shop.searchable(coalesce(title.sort_title, title.name))`;

/** Titles as a search lists them, as lists sort them: one more than it lists, to tell too many. */
function listedTitles(db: ShopStaffDatabase) {
	return db
		.selectFrom("title")
		.select(["title_number", "name", "year_made"])
		.orderBy(titleSortOrder)
		.orderBy("title_number")
		.limit(mostListed + 1);
}

/** What a search found, from the Titles it matched, as lists sort them. */
function searchFound(
	titles: { title_number: number; name: string; year_made: number | null }[],
): TitleSearch {
	const [title] = titles;
	if (!title) {
		return { found: "none" };
	}
	if (titles.length === 1) {
		return { found: "one", titleNumber: title.title_number };
	}
	if (titles.length > mostListed) {
		return { found: "tooMany" };
	}
	return {
		found: "several",
		titles: titles.map((match) => ({
			titleNumber: match.title_number,
			name: match.name,
			yearMade: match.year_made,
		})),
	};
}
