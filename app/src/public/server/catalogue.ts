import { byRole, type RoleCredits } from "#/shared/credits";
import type { CatalogueDatabase } from "./connection";

/** What the public website shows of a Title on its page. */
export type TitlePage = {
	titleNumber: number;
	name: string;
	secondTitle: string | null;
	yearMade: number | null;
	/** The path of its poster on TMDB's image server, or null for none. */
	posterPath: string | null;
	/** Its Certificate, as the shop writes it: U, Uc, PG, 12, 15, 18 or E. */
	certificate: string | null;
	/** 1 to 5 stars. */
	starRating: number | null;
	review: string | null;
	/** The Categories it's in, in order: the first is its main Category. */
	categories: { id: number; name: string }[];
	/** The Languages it's spoken in: its main Language, then the others by name. */
	languages: { code: string; name: string }[];
	/** The Countries it was made in, by name. */
	countries: string[];
	/**
	 * Who's credited on it, by Role, in the order the old system numbered the Roles: each Role
	 * headed as its people are, such as Directed by, or by its name if it has nothing else.
	 */
	credits: RoleCredits[];
	/** How many times it has been rented since the shop's records began. */
	allTimeRentalCount: number;
};

/**
 * What the Title page shows for a Title number: the publicly visible Title with it, or, for a
 * merged Title's, the Title number of the Title it was merged into.
 */
export type TitlePageFound = { title: TitlePage } | { mergedInto: number };

/**
 * The page of the publicly visible Title with this Title number, the Title number it was merged
 * into if a merged Title had it, or null if neither.
 */
export async function titlePage(
	db: CatalogueDatabase,
	titleNumber: number,
): Promise<TitlePageFound | null> {
	const title = await db
		.selectFrom("title")
		.innerJoin(
			"title_visibility",
			"title_visibility.title_number",
			"title.title_number",
		)
		.leftJoin("certification", "certification.code", "title.certification_code")
		.select([
			"title.title_number",
			"title.name",
			"title.second_title",
			"title.year_made",
			"title.tmdb_poster_path",
			"certification.code as certification_code",
			"certification.description as certification_description",
			"title.rating",
			"title.description",
			"title.all_time_rental_count",
		])
		.where("title.title_number", "=", titleNumber)
		.where("title_visibility.publicly_visible", "=", true)
		.executeTakeFirst();
	if (!title) {
		const merge = await db
			.selectFrom("title_merge")
			.select("surviving_title_number")
			.where("old_title_number", "=", titleNumber)
			.executeTakeFirst();
		return merge ? { mergedInto: merge.surviving_title_number } : null;
	}
	return {
		title: {
			titleNumber: title.title_number,
			name: title.name,
			secondTitle: title.second_title,
			yearMade: title.year_made,
			posterPath: title.tmdb_poster_path,
			certificate: title.certification_description ?? title.certification_code,
			starRating: title.rating,
			review: title.description,
			categories: await db
				.selectFrom("title_category")
				.innerJoin("category", "category.id", "title_category.category_id")
				.select(["category.id", "category.description as name"])
				.where("title_category.title_number", "=", titleNumber)
				.orderBy("title_category.position")
				.execute(),
			languages: await db
				.selectFrom("title_language")
				.innerJoin("language", "language.code", "title_language.language_code")
				.select((eb) => [
					"language.code",
					eb.fn.coalesce("language.description", "language.code").as("name"),
				])
				.where("title_language.title_number", "=", titleNumber)
				.orderBy("title_language.is_main", "desc")
				.orderBy("name")
				.orderBy("language.code")
				.execute(),
			countries: (
				await db
					.selectFrom("title_country")
					.innerJoin("country", "country.code", "title_country.country_code")
					.select("country.description")
					.where("title_country.title_number", "=", titleNumber)
					.orderBy("country.description")
					.execute()
			).map((country) => country.description),
			credits: byRole(
				(
					await db
						.selectFrom("credit")
						.innerJoin("person", "person.id", "credit.person_id")
						.innerJoin("role", "role.id", "credit.role_id")
						.select((eb) => [
							"role.id as roleId",
							eb.fn.coalesce("role.person_verb", "role.description").as("role"),
							"person.id as personId",
							"person.forenames",
							"person.surname",
						])
						.where("credit.title_number", "=", titleNumber)
						.orderBy("credit.role_id")
						.orderBy("credit.billing_order")
						.orderBy("person.forenames")
						.orderBy("person.surname")
						.orderBy("person.id")
						.execute()
				).map(({ forenames, surname, ...credit }) => ({
					...credit,
					// Joined here, as Postgres's concat_ws is stable, which Hyperdrive won't cache.
					name: [forenames, surname].filter((part) => part !== null).join(" "),
				})),
			),
			allTimeRentalCount: title.all_time_rental_count,
		},
	};
}
