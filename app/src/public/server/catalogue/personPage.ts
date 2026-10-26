import type { CatalogueDatabase } from "../connection";
import { bySortTitle, personName } from "./names";

/** What the public website shows of a Person on their page. */
export type PersonPage = {
	name: string;
	/**
	 * The publicly visible Titles they're credited on: the newest year first, then by sort title,
	 * or name if it has none, whatever the case, then by Title number, and those with no year last.
	 */
	titles: CreditedTitle[];
};

/** A Title a Person is credited on, as their page lists it. */
export type CreditedTitle = {
	titleNumber: number;
	name: string;
	yearMade: number | null;
	/** The path of its poster on TMDB's image server, or null for none. */
	posterPath: string | null;
	/** 1 to 5 stars. */
	starRating: number | null;
	/**
	 * The Roles they had on it, by name, in the order the old system numbered the Roles. A Role
	 * with no name, as some placeholder Roles have, isn't among them.
	 */
	roles: string[];
};

/** The page of the Person with this id, or null if they're credited on no publicly visible Title. */
export async function personPage(
	db: CatalogueDatabase,
	personId: number,
): Promise<PersonPage | null> {
	const credits = await db
		.selectFrom("credit")
		.innerJoin("person", "person.id", "credit.person_id")
		.innerJoin("title", "title.title_number", "credit.title_number")
		.innerJoin(
			"title_visibility",
			"title_visibility.title_number",
			"title.title_number",
		)
		.innerJoin("role", "role.id", "credit.role_id")
		.select([
			"person.forenames",
			"person.surname",
			"title.title_number",
			"title.name",
			"title.year_made",
			"title.tmdb_poster_path",
			"title.rating",
			"role.description as role",
		])
		.where("credit.person_id", "=", personId)
		.where("title_visibility.publicly_visible", "=", true)
		.orderBy("title.year_made", (order) => order.desc().nullsLast())
		.orderBy(bySortTitle)
		// Which also keeps each Title's credits together.
		.orderBy("title.title_number")
		.orderBy("credit.role_id")
		.execute();
	const first = credits[0];
	if (!first) {
		return null;
	}
	const titles: CreditedTitle[] = [];
	for (const credit of credits) {
		let title = titles.at(-1);
		if (title?.titleNumber !== credit.title_number) {
			title = {
				titleNumber: credit.title_number,
				name: credit.name,
				yearMade: credit.year_made,
				posterPath: credit.tmdb_poster_path,
				starRating: credit.rating,
				roles: [],
			};
			titles.push(title);
		}
		if (credit.role !== null) {
			title.roles.push(credit.role);
		}
	}
	return { name: personName(first.forenames, first.surname), titles };
}
