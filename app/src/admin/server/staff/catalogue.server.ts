import {
	type Expression,
	type ExpressionBuilder,
	type SqlBool,
	sql,
} from "kysely";
import { parseTitleNumber } from "#/shared/titleNumber";
import type { DB } from "../database.gen";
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

/** Which Titles a search keeps, for a query on `title`. */
export type TitleMatching = (
	eb: ExpressionBuilder<DB, "title">,
) => Expression<SqlBool>;

/**
 * The Titles a search names, as `listTitles` lists those a matching keeps. A Title number matches
 * exactly, and so does a name that is just that number, since some films are named one, as 1984
 * is, that another Title has. Otherwise every word typed must match part of the Title's name, or
 * of its keywords instead when searching them too, whatever the case and accents.
 */
export async function titlesSearched<Row>(
	query: string,
	listTitles: (matching: TitleMatching) => Promise<Row[]>,
	{ keywords = false }: { keywords?: boolean } = {},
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
	const titleKeywords = sql<string>`shop.searchable(title.keywords)`;
	return listTitles((eb) =>
		eb.and(
			words.map((word) =>
				keywords
					? eb.or([contains(name, word), contains(titleKeywords, word)])
					: contains(name, word),
			),
		),
	);
}

/**
 * A Title as lists sort Titles, for a query on `title`: by its sort title, or its name if it has
 * none, whatever the case and accents. Lists then order Titles that sort alike by Title number.
 */
export const titleSortOrder = sql`shop.searchable(coalesce(title.sort_title, title.name))`;
