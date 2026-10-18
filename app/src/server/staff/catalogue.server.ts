import { sql, type Transaction } from "kysely";
import type { TmdbMatch, TmdbMediaType } from "#/lib/titleDetails";
import { newFilmRun, parseTitleNumber } from "#/lib/titleNumber";
import type { DB } from "../database.gen";
import type { TmdbClient } from "../tmdb";
import type { ShopStaffDatabase } from "./connection.server";
import { dayInBristolOf } from "./days";
import { type TitleRelease, titleReleases } from "./releases.server";
import { contains, searchWords } from "./search";
import {
	creditFromTmdb,
	personName,
	type TmdbMatchDetails,
	tmdbMatchDetails,
} from "./tmdbLookup.server";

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

/**
 * Finds the Titles a search names. A Title number matches exactly, and so does a name that is
 * just that number, since some films are named one, as 1984 is, that another Title has. Otherwise
 * every word typed must match part of the Title's name, whatever the case and accents.
 */
export async function findTitle(
	db: ShopStaffDatabase,
	query: string,
): Promise<TitleSearch> {
	const titleNumber = parseTitleNumber(query);
	if (titleNumber !== null) {
		const numbered = await listedTitles(db)
			.where((eb) =>
				eb.or([
					eb("title_number", "=", titleNumber),
					eb(sql<string>`btrim(title.name)`, "=", String(titleNumber)),
				]),
			)
			.execute();
		if (numbered.length > 0) {
			return searchFound(numbered);
		}
	}
	const words = searchWords(query);
	if (words.length === 0) {
		return { found: "none" };
	}
	const name = sql<string>`shop.searchable(title.name)`;
	return searchFound(
		await listedTitles(db)
			.where((eb) => eb.and(words.map((word) => contains(name, word))))
			.execute(),
	);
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

/** A Certification, Language, Country or Format, as Staff pick it and read it. */
export type Choice = {
	code: string;
	description: string | null;
};

/** A Category, as Staff pick it and read it: by its name. */
export type CategoryChoice = {
	id: number;
	name: string;
};

/** What Staff see about a Title. */
export type TitlePage = {
	titleNumber: number;
	name: string;
	/** Its name as lists sort it. */
	sortTitle: string | null;
	secondTitle: string | null;
	yearMade: number | null;
	certification: Choice | null;
	/** Its star rating, 1 to 5, or null if it has none. */
	rating: number | null;
	/** The shop's review of it. */
	review: string | null;
	mainLanguage: Choice | null;
	/** The other Languages it's spoken in, by description. */
	otherLanguages: Choice[];
	/** The Categories it's in, in order. */
	categories: CategoryChoice[];
	/** The Countries it was made in, by description. */
	countries: Choice[];
	keywords: string | null;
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
};

/** Those credited on a Title in one Role. */
export type RoleCredits = {
	/** The Role's description, such as Director or Star, or null for a Role with none. */
	role: string | null;
	/** In billing order. */
	people: { personId: number; name: string }[];
};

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
			"title.second_title",
			"title.year_made",
			"title.certification_code",
			"certification.description as certification_description",
			"title.rating",
			"title.description",
			"title.keywords",
			dayInBristolOf("title.added_at").as("added_date"),
			"title.tmdb_media_type",
			"title.tmdb_id",
			"title.tmdb_poster_path",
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
		secondTitle: title.second_title,
		yearMade: title.year_made,
		certification: title.certification_code
			? {
					code: title.certification_code,
					description: title.certification_description,
				}
			: null,
		rating: title.rating,
		review: title.description,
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
		keywords: title.keywords,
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
	};
}

/** A Title's credits, in order, gathered by Role. */
function byRole(
	credits: {
		roleId: number;
		role: string | null;
		personId: number;
		name: string;
	}[],
): RoleCredits[] {
	const roles: (RoleCredits & { roleId: number })[] = [];
	for (const { roleId, role, personId, name } of credits) {
		const last = roles.at(-1);
		if (last?.roleId === roleId) {
			last.people.push({ personId, name });
		} else {
			roles.push({ roleId, role, people: [{ personId, name }] });
		}
	}
	return roles.map(({ role, people }) => ({ role, people }));
}

/** A choice as Staff read it, from its row. */
function choiceFrom(row: { code: string; description: string | null }): Choice {
	return { code: row.code, description: row.description };
}

/**
 * The Title number to suggest for a new Title: one more than the Title number of the newest
 * Title in the new-film run, skipping numbers in use. Newest is the Title added in the admin
 * most recently, or, before any have been, the one whose first Copy was bought most recently.
 * Not one more than the highest Title number in the run, since old "tc" records sit far above
 * the newest films. The run's first number, 20000, while it has no Titles; and past its last,
 * 29999, once the run is full.
 */
export async function suggestedTitleNumber(
	db: ShopStaffDatabase,
): Promise<number> {
	// The last number in the run of numbers in use that starts at the newest Title's.
	const endOfRun = await db
		.with("in_use", (db) =>
			db
				.selectFrom("title")
				.select("title_number as number")
				.union(
					db.selectFrom("title_merge").select("old_title_number as number"),
				),
		)
		.with("first_bought", (db) =>
			db
				.selectFrom("copy")
				.innerJoin("release", "release.id", "copy.release_id")
				.select((eb) => [
					"release.title_number",
					eb.fn.min("copy.bought_date").as("bought_date"),
				])
				.groupBy("release.title_number"),
		)
		.with("newest", (db) =>
			db
				.selectFrom("title")
				.leftJoin(
					"first_bought",
					"first_bought.title_number",
					"title.title_number",
				)
				.select("title.title_number")
				.where((eb) =>
					eb.between("title.title_number", newFilmRun.first, newFilmRun.last),
				)
				// Imported Titles have no added-at time, and some no Copies.
				.orderBy("title.added_at", sql`desc nulls last`)
				.orderBy("first_bought.bought_date", sql`desc nulls last`)
				.orderBy("title.title_number", "desc")
				.limit(1),
		)
		.selectFrom("in_use")
		.innerJoin("newest", (join) =>
			join.onRef("in_use.number", ">=", "newest.title_number"),
		)
		.select("in_use.number")
		.where(({ eb, not, exists, selectFrom }) =>
			not(
				exists(
					selectFrom("in_use as next")
						.select("next.number")
						.where("next.number", "=", eb("in_use.number", "+", 1)),
				),
			),
		)
		.orderBy("in_use.number")
		.limit(1)
		.executeTakeFirst();
	return endOfRun ? endOfRun.number + 1 : newFilmRun.first;
}

/** What Staff pick from on the Title form. */
export type TitleFormChoices = {
	certifications: Choice[];
	languages: Choice[];
	/** By name. */
	categories: CategoryChoice[];
	/** By ISO code. */
	countries: Choice[];
};

/**
 * Every Certification, Language and Country, as the catalogue was imported with them, each by
 * description, then those with none, and every Category, by name.
 */
export async function titleFormChoices(
	db: ShopStaffDatabase,
): Promise<TitleFormChoices> {
	const choices = (table: "certification" | "language" | "country") =>
		db
			.selectFrom(table)
			.select(["code", "description"])
			.orderBy("description", sql`asc nulls last`)
			.orderBy("code")
			.execute();
	return {
		certifications: (await choices("certification")).map(choiceFrom),
		languages: (await choices("language")).map(choiceFrom),
		categories: await db
			.selectFrom("category")
			.select(["id", "description as name"])
			.orderBy("description")
			.orderBy("id")
			.execute(),
		countries: (await choices("country")).map(choiceFrom),
	};
}

/** A Title's details as Staff type them on the Title form. */
export type TitleDetails = {
	name: string;
	yearMade: number | null;
	certificationCode: string | null;
	/** Its star rating, 1 to 5, or null for none. */
	rating: number | null;
	review: string;
	mainLanguageCode: string | null;
	/** The Categories it's in, by number, in order. */
	categoryIds: number[];
	/** The Countries it was made in, by ISO code: at least one. */
	countryCodes: string[];
	/** The film or series Staff picked on TMDB as the Title, or null for none. */
	tmdbMatch: TmdbMatch | null;
};

/** What adding a Title did. */
export type TitleAdded =
	| { added: true; titleNumber: number }
	/** The Title number is in use, so nothing was saved. */
	| { added: false; reason: "titleNumberInUse" }
	/** TMDB didn't answer for the Title's TMDB match, so nothing was saved. */
	| { added: false; reason: "tmdbDidNotAnswer" };

/**
 * Adds a Title with this Title number, added at `now`, unless the number is in use: another
 * Title has it, or a Title merged into another had it, as old Copy labels and links still carry.
 * With a TMDB match, it takes its poster and credits from TMDB, so adds nothing if TMDB doesn't
 * answer.
 */
export async function addTitle(
	db: ShopStaffDatabase,
	tmdb: TmdbClient,
	{
		titleNumber,
		tmdbMatch,
		...details
	}: TitleDetails & { titleNumber: number },
	now: Date,
): Promise<TitleAdded> {
	const matchDetails = tmdbMatch
		? await tmdbMatchDetails(tmdb, tmdbMatch)
		: null;
	if (matchDetails?.answered === false) {
		return { added: false, reason: "tmdbDidNotAnswer" };
	}
	return await db.transaction().execute(async (trx) => {
		const merged = await trx
			.selectFrom("title_merge")
			.select("old_title_number")
			.where("old_title_number", "=", titleNumber)
			.executeTakeFirst();
		if (merged) {
			return { added: false, reason: "titleNumberInUse" };
		}
		const title = await trx
			.insertInto("title")
			.values({
				title_number: titleNumber,
				...detailColumns(details),
				...tmdbColumns(tmdbMatch, matchDetails),
				added_at: now,
			})
			.onConflict((conflict) => conflict.column("title_number").doNothing())
			.returning("title_number")
			.executeTakeFirst();
		if (!title) {
			return { added: false, reason: "titleNumberInUse" };
		}
		await setMainLanguage(trx, titleNumber, details.mainLanguageCode);
		await setCategories(trx, titleNumber, details.categoryIds);
		await setCountries(trx, titleNumber, details.countryCodes);
		await creditFromTmdb(trx, titleNumber, matchDetails);
		return { added: true, titleNumber };
	});
}

/** A Title's TMDB match as its columns hold it, with the poster it takes from TMDB. */
function tmdbColumns(
	tmdbMatch: TmdbMatch | null,
	matchDetails: (TmdbMatchDetails & { answered: true }) | null,
) {
	return {
		tmdb_media_type: tmdbMatch?.mediaType ?? null,
		tmdb_id: tmdbMatch?.tmdbId ?? null,
		tmdb_poster_path: matchDetails?.posterPath ?? null,
	};
}

/** A Title's details as its columns hold them: as typed, without spaces at either end. */
function detailColumns(details: Omit<TitleDetails, "tmdbMatch">) {
	const name = details.name.trim();
	return {
		name,
		sort_title: sortTitle(name),
		year_made: details.yearMade,
		certification_code: details.certificationCode,
		rating: details.rating,
		description: typed(details.review),
	};
}

/**
 * A name's leading article, as the old admin moved it: the, a, an, la, le, les, das, der, el, il,
 * un or une, followed by a space, or l' with either apostrophe, then the rest of the name.
 */
const leadingArticle =
	/^(?<article>(?:the|an?|la|les?|das|der|el|il|une?)(?=\s)|l['’])\s*(?<rest>\S.*)$/isu;

/**
 * A name as lists sort it: with its leading article, if it has one, moved to the end as typed,
 * so "The Third Man" sorts as "Third Man, The" and "L'Avventura" as "Avventura, L'".
 */
function sortTitle(name: string): string {
	const match = leadingArticle.exec(name);
	return match?.groups ? `${match.groups.rest}, ${match.groups.article}` : name;
}

/** What updating a Title did. */
export type TitleUpdated =
	| { updated: true }
	/** No Title has the Title number. */
	| { updated: false; reason: "noSuchTitle" }
	/** It's spoken in other Languages, so needs a main one: nothing was saved. */
	| { updated: false; reason: "needsMainLanguage" }
	/** TMDB didn't answer for the Title's new TMDB match, so nothing was saved. */
	| { updated: false; reason: "tmdbDidNotAnswer" };

/**
 * Changes the Title with this Title number as the Title form has it: everything but its Title
 * number, which never changes. Its sort title follows its name. Its second title, keywords and
 * other Languages, which aren't on the form, stay as they were. Refused, changing nothing, if it
 * would leave a Title spoken in other Languages without a main one.
 *
 * A new TMDB match gives it TMDB's poster, and TMDB's credits in place of the old match's, so
 * nothing changes if TMDB doesn't answer. With no match it has neither. A match that doesn't
 * change leaves its poster and credits as they are, without asking TMDB.
 */
export async function updateTitle(
	db: ShopStaffDatabase,
	tmdb: TmdbClient,
	{
		titleNumber,
		tmdbMatch,
		...details
	}: TitleDetails & { titleNumber: number },
): Promise<TitleUpdated> {
	const title = await db
		.selectFrom("title")
		.select(["tmdb_media_type", "tmdb_id"])
		.where("title_number", "=", titleNumber)
		.executeTakeFirst();
	if (!title) {
		return { updated: false, reason: "noSuchTitle" };
	}
	const matchChanged =
		title.tmdb_media_type !== (tmdbMatch?.mediaType ?? null) ||
		title.tmdb_id !== (tmdbMatch?.tmdbId ?? null);
	// Asked before the transaction, so it holds no connection while TMDB answers.
	const matchDetails =
		matchChanged && tmdbMatch ? await tmdbMatchDetails(tmdb, tmdbMatch) : null;
	if (matchDetails?.answered === false) {
		return { updated: false, reason: "tmdbDidNotAnswer" };
	}
	return await db.transaction().execute(async (trx) => {
		if (details.mainLanguageCode === null) {
			const otherLanguage = await trx
				.selectFrom("title_language")
				.select("language_code")
				.where("title_number", "=", titleNumber)
				.where("is_main", "=", false)
				.executeTakeFirst();
			if (otherLanguage) {
				return { updated: false, reason: "needsMainLanguage" };
			}
		}
		await trx
			.updateTable("title")
			.set({
				...detailColumns(details),
				...(matchChanged ? tmdbColumns(tmdbMatch, matchDetails) : {}),
			})
			.where("title_number", "=", titleNumber)
			.execute();
		await setMainLanguage(trx, titleNumber, details.mainLanguageCode);
		await setCategories(trx, titleNumber, details.categoryIds);
		await setCountries(trx, titleNumber, details.countryCodes);
		if (matchChanged) {
			await creditFromTmdb(trx, titleNumber, matchDetails);
		}
		return { updated: true };
	});
}

/**
 * Makes a Language a Title's main Language in place of the one it had, or leaves it with none,
 * keeping its other Languages. One of those made its main Language is no longer one of them. A
 * main Language that doesn't change is left as it is, so one TMDB gave still says so.
 */
async function setMainLanguage(
	trx: Transaction<DB>,
	titleNumber: number,
	languageCode: string | null,
): Promise<void> {
	const main = await trx
		.selectFrom("title_language")
		.select("language_code")
		.where("title_number", "=", titleNumber)
		.where("is_main", "=", true)
		.executeTakeFirst();
	if ((main?.language_code ?? null) === languageCode) {
		return;
	}
	await trx
		.deleteFrom("title_language")
		.where("title_number", "=", titleNumber)
		.where("is_main", "=", true)
		.execute();
	if (languageCode !== null) {
		await trx
			.insertInto("title_language")
			.values({
				title_number: titleNumber,
				language_code: languageCode,
				is_main: true,
			})
			.onConflict((conflict) =>
				conflict
					.columns(["title_number", "language_code"])
					.doUpdateSet({ is_main: true }),
			)
			.execute();
	}
}

/** Puts a Title in these Categories, by number, in this order, and no others. */
async function setCategories(
	trx: Transaction<DB>,
	titleNumber: number,
	categoryIds: number[],
): Promise<void> {
	await trx
		.deleteFrom("title_category")
		.where("title_number", "=", titleNumber)
		.execute();
	if (categoryIds.length > 0) {
		await trx
			.insertInto("title_category")
			.values(
				categoryIds.map((id, index) => ({
					title_number: titleNumber,
					category_id: id,
					position: index + 1,
				})),
			)
			.execute();
	}
}

/**
 * Makes these the Countries a Title was made in, and no others. The database refuses to commit a
 * Title made in none.
 */
async function setCountries(
	trx: Transaction<DB>,
	titleNumber: number,
	countryCodes: string[],
): Promise<void> {
	await trx
		.deleteFrom("title_country")
		.where("title_number", "=", titleNumber)
		.execute();
	await trx
		.insertInto("title_country")
		.values(
			countryCodes.map((code) => ({
				title_number: titleNumber,
				country_code: code,
			})),
		)
		.execute();
}

/** Text as typed, without spaces at either end, or null if nothing was. */
function typed(text: string): string | null {
	const trimmed = text.trim();
	return trimmed === "" ? null : trimmed;
}
