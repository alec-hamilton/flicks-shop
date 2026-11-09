import type { TmdbMatch, TmdbMediaType } from "#/admin/lib/titleDetails";
import { byRole, type RoleCredits } from "#/shared/credits";
import type { ShopStaffDatabase } from "../connection.server";
import { dayInBristolOf } from "../days";
import { type TitleRelease, titleReleases } from "../releases.server";
import { personName } from "../tmdbLookup.server";
import { type CategoryChoice, type Choice, choiceFrom } from "./choices.server";

/** What Staff see about a Title. */
export type TitlePage = {
	titleNumber: number;
	name: string;
	/** Its name as lists sort it. */
	sortTitle: string | null;
	/** Another name it's known by, or null for none. */
	alternativeTitle: string | null;
	yearMade: number | null;
	certification: Choice | null;
	/** Its star rating, 1 to 5, or null if it has none. */
	rating: number | null;
	/** The shop's review of it. */
	review: string | null;
	/** How long it runs, in minutes, or null if it has no running time. */
	runningTimeMinutes: number | null;
	mainLanguage: Choice | null;
	/** The other Languages it's spoken in, by description. */
	otherLanguages: Choice[];
	/** The Categories it's in, in order. */
	categories: CategoryChoice[];
	/** The Countries it was made in, by description. */
	countries: Choice[];
	/**
	 * Other ways of writing its name that searches find it by, or null for none. Only the Title form
	 * shows them, since they include misspellings.
	 */
	alternativeSpellings: string | null;
	/** The day Staff added it in Bristol, as YYYY-MM-DD, or null for an imported Title. */
	addedDate: string | null;
	/** The film or series it is on TMDB, or null if it has no TMDB match. */
	tmdbMatch: TmdbMatch | null;
	/**
	 * The path of its poster on TMDB's image server, or null for none. Some imported Titles have
	 * one with no TMDB match, from the website.
	 */
	posterPath: string | null;
	/** Who's credited on it, by Role, in the order the old system numbered the Roles. */
	credits: RoleCredits[];
	/** Its Releases, by their Formats' descriptions, each with its Copies. */
	releases: TitleRelease[];
	/** Whether it's one of the Featured Titles the home page shows while it's publicly visible. */
	featured: boolean;
};

export type { RoleCredits } from "#/shared/credits";

/**
 * The page of the Title with this Title number, or null if no Title has it. New Copies added from
 * it `now` start bought today.
 */
export async function titlePage(
	db: ShopStaffDatabase,
	titleNumber: number,
	now: Date,
): Promise<TitlePage | null> {
	const title = await db
		.selectFrom("title")
		.leftJoin("certification", "certification.code", "title.certification_code")
		.select([
			"title.title_number",
			"title.name",
			"title.sort_title",
			"title.alternative_title",
			"title.year_made",
			"title.certification_code",
			"certification.description as certification_description",
			"title.rating",
			"title.description",
			"title.running_time_minutes",
			"title.alternative_spellings",
			dayInBristolOf("title.added_at").as("added_date"),
			"title.tmdb_media_type",
			"title.tmdb_id",
			"title.tmdb_poster_path",
			(eb) =>
				eb
					.exists(
						eb
							.selectFrom("featured_title")
							.select("featured_title.title_number")
							.whereRef(
								"featured_title.title_number",
								"=",
								"title.title_number",
							),
					)
					.as("featured"),
		])
		.where("title.title_number", "=", titleNumber)
		.executeTakeFirst();
	if (!title) {
		return null;
	}
	const languages = await db
		.selectFrom("title_language")
		.innerJoin("language", "language.code", "title_language.language_code")
		.select(["language.code", "language.description", "title_language.is_main"])
		.where("title_language.title_number", "=", titleNumber)
		.orderBy("language.description")
		.orderBy("language.code")
		.execute();
	const mainLanguage = languages.find((language) => language.is_main);
	return {
		titleNumber: title.title_number,
		name: title.name,
		sortTitle: title.sort_title,
		alternativeTitle: title.alternative_title,
		yearMade: title.year_made,
		certification: title.certification_code
			? {
					code: title.certification_code,
					description: title.certification_description,
				}
			: null,
		rating: title.rating,
		review: title.description,
		runningTimeMinutes: title.running_time_minutes,
		mainLanguage: mainLanguage ? choiceFrom(mainLanguage) : null,
		otherLanguages: languages
			.filter((language) => !language.is_main)
			.map(choiceFrom),
		categories: await db
			.selectFrom("title_category")
			.innerJoin("category", "category.id", "title_category.category_id")
			.select(["category.id", "category.description as name"])
			.where("title_category.title_number", "=", titleNumber)
			.orderBy("title_category.position")
			.execute(),
		countries: (
			await db
				.selectFrom("title_country")
				.innerJoin("country", "country.code", "title_country.country_code")
				.select(["country.code", "country.description"])
				.where("title_country.title_number", "=", titleNumber)
				.orderBy("country.description")
				.orderBy("country.code")
				.execute()
		).map(choiceFrom),
		alternativeSpellings: title.alternative_spellings,
		addedDate: title.added_date,
		tmdbMatch:
			title.tmdb_media_type !== null && title.tmdb_id !== null
				? {
						mediaType: title.tmdb_media_type as TmdbMediaType,
						tmdbId: title.tmdb_id,
					}
				: null,
		posterPath: title.tmdb_poster_path,
		credits: byRole(
			await db
				.selectFrom("credit")
				.innerJoin("person", "person.id", "credit.person_id")
				.innerJoin("role", "role.id", "credit.role_id")
				.select([
					"role.id as roleId",
					"role.description as role",
					"person.id as personId",
					personName.as("name"),
				])
				.where("credit.title_number", "=", titleNumber)
				.orderBy("credit.role_id")
				.orderBy("credit.billing_order")
				.orderBy("name")
				.orderBy("person.id")
				.execute(),
		),
		releases: await titleReleases(db, titleNumber, now),
		featured: title.featured === true,
	};
}
