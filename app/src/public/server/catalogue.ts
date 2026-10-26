import {
	type Expression,
	expressionBuilder,
	type NotNull,
	type SelectQueryBuilder,
	type SqlBool,
	sql,
} from "kysely";
import { byRole, type RoleCredits } from "#/shared/credits";
import { dayInBristol } from "#/shared/days";
import { likeLiteral } from "#/shared/like";
import type { Browse, BrowseSort } from "../lib/browse";
import { searchQuery } from "../lib/searchQuery";
import type { CatalogueDatabase } from "./connection";
import type { DB } from "./database.gen";

/** Expressions on a Title's columns, for queries that select from `title`. */
const titleColumns = expressionBuilder<DB, "title">();

/**
 * How lists order Titles by name: by sort title, or name if it has none, whatever the case, as the
 * admin's lists sort Titles, but not whatever the accents too: unaccent is stable, which Hyperdrive
 * won't cache, though lower() is immutable.
 */
const bySortTitle = titleColumns.fn("lower", [
	titleColumns.fn.coalesce("title.sort_title", "title.name"),
]);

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
	/**
	 * How long it runs, by its Releases a visitor can rent, shortest first: one running time when
	 * they agree, or each with the Formats that run that long. None when no Release has one.
	 */
	runningTimes: RunningTime[];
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
	/** The Releases a visitor can rent, by Format. */
	releases: ReleaseOnPage[];
};

/** A running time, and the Formats of the Releases that run that long, in the Releases' order. */
export type RunningTime = { minutes: number; formats: string[] };

/** A Release a visitor can rent: one with a Copy in stock and not hidden, On the shelf or Out. */
export type ReleaseOnPage = {
	/** Its Format's code, unique among its Title's Releases. */
	formatCode: string;
	/** Its Format, as visitors read it: DVD, VHS, Blu-Ray and so on. */
	format: string;
	rentalPricePence: number | null;
	loanPeriodDays: number;
	stock: Stock;
};

/**
 * What a visitor is told of a Release's Copies: how many of them are On the shelf or, when none
 * are, the earliest Due date of an Out one that hasn't passed, or, when none has one still to come,
 * that they're all out: every one is Overdue, or has no Due date, as some imported Rentals have.
 */
export type Stock =
	| { state: "onTheShelf"; onTheShelf: number; copies: number }
	| { state: "dueBack"; dueDate: string }
	| { state: "allOut" };

/**
 * What the Title page shows for a Title number: the publicly visible Title with it, or, for a
 * merged Title's, the Title number of the Title it was merged into.
 */
export type TitlePageFound = { title: TitlePage } | { mergedInto: number };

/**
 * The page of the publicly visible Title with this Title number, at `now`, the Title number it was
 * merged into if a merged Title had it, or null if neither.
 */
export async function titlePage(
	db: CatalogueDatabase,
	titleNumber: number,
	now: Date,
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
	// Fetched first, as its running times come from them too.
	const releases = (
		await db
			.selectFrom("release_stock")
			.innerJoin("release", "release.id", "release_stock.release_id")
			.innerJoin("format", "format.code", "release.format_code")
			.select((eb) => [
				"format.code as format_code",
				eb.fn.coalesce("format.description", "format.code").as("format"),
				"release.rental_price_pence",
				"release.loan_period_days",
				"release.running_time_minutes",
				"release_stock.copies",
				"release_stock.on_the_shelf",
				"release_stock.due_dates",
			])
			// A view's columns are never typed as not null.
			.$narrowType<{
				copies: NotNull;
				on_the_shelf: NotNull;
				due_dates: NotNull;
			}>()
			.where("release_stock.title_number", "=", titleNumber)
			.orderBy("format.description", (order) => order.asc().nullsLast())
			.orderBy("format.code")
			.execute()
	).map((release) => ({ ...release, format: formatName(release.format) }));
	return {
		title: {
			titleNumber: title.title_number,
			name: title.name,
			secondTitle: title.second_title,
			yearMade: title.year_made,
			posterPath: title.tmdb_poster_path,
			certificate: title.certification_description ?? title.certification_code,
			runningTimes: runningTimesOf(releases),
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
					name: personName(forenames, surname),
				})),
			),
			allTimeRentalCount: title.all_time_rental_count,
			releases: releases.map((release) => ({
				formatCode: release.format_code,
				format: release.format,
				rentalPricePence: release.rental_price_pence,
				loanPeriodDays: release.loan_period_days,
				// Worked out here from the request's time, as a query that called now() wouldn't
				// be cached.
				stock: stockAt(release, now),
			})),
		},
	};
}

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

/** A page of browse's results, and what a visitor can filter them by. */
export type BrowsePage = {
	/**
	 * The Categories of the publicly visible Titles, by name, each with how many of the matching
	 * Titles it has: as many as would match with it chosen too.
	 */
	categories: { id: number; name: string; titleCount: number }[];
	/**
	 * The Languages the publicly visible Titles are spoken in, main or not, by name, each with how
	 * many Titles would match were it the one chosen.
	 */
	languages: { code: string; name: string; titleCount: number }[];
	/** How many publicly visible Titles match the filters, on every page. */
	titleCount: number;
	/** The page's Titles, as sorted. */
	titles: BrowsedTitle[];
};

/** A Title as browse lists it. */
export type BrowsedTitle = {
	titleNumber: number;
	name: string;
	yearMade: number | null;
	/** The path of its poster on TMDB's image server, or null for none. */
	posterPath: string | null;
	/** 1 to 5 stars. */
	starRating: number | null;
	/**
	 * How long it runs: the shortest running time of its Releases a visitor can rent, or null when
	 * none has one.
	 */
	runningTimeMinutes: number | null;
};

/**
 * What each of browse's sorts orders Titles by first, and which way: those with nothing to order by
 * go last, either way.
 */
const sortedBy = {
	newest: ["title_visibility.latest_bought_date", "desc"],
	year_desc: ["title.year_made", "desc"],
	year_asc: ["title.year_made", "asc"],
	rating_desc: ["title.rating", "desc"],
	rating_asc: ["title.rating", "asc"],
	most_rented: ["title.all_time_rental_count", "desc"],
	runtime_asc: ["running_time_minutes", "asc"],
	runtime_desc: ["running_time_minutes", "desc"],
} as const satisfies Record<BrowseSort, [string, "asc" | "desc"]>;

/**
 * The publicly visible Titles in every Category chosen, and spoken in the Language chosen, if any.
 */
function titlesMatching(
	db: CatalogueDatabase,
	browse: Pick<Browse, "categoryIds" | "languageCode">,
) {
	return db
		.selectFrom("title")
		.innerJoin(
			"title_visibility",
			"title_visibility.title_number",
			"title.title_number",
		)
		.where("title_visibility.publicly_visible", "=", true)
		.where((eb) =>
			eb.and([
				// In every Category chosen.
				...browse.categoryIds.map((categoryId) =>
					eb.exists(
						eb
							.selectFrom("title_category")
							.select("title_category.title_number")
							.whereRef(
								"title_category.title_number",
								"=",
								"title.title_number",
							)
							.where("title_category.category_id", "=", categoryId),
					),
				),
				// Spoken in the Language chosen, as its main Language or another.
				...(browse.languageCode === null
					? []
					: [
							eb.exists(
								eb
									.selectFrom("title_language")
									.select("title_language.title_number")
									.whereRef(
										"title_language.title_number",
										"=",
										"title.title_number",
									)
									.where(
										"title_language.language_code",
										"=",
										browse.languageCode,
									),
							),
						]),
			]),
		);
}

/** The page of publicly visible Titles that the visitor browses. */
export async function browsePage(
	db: CatalogueDatabase,
	browse: Browse,
): Promise<BrowsePage> {
	const matching = titlesMatching(db, browse);
	const { titleCount } = await matching
		.select((eb) =>
			eb.cast<number>(eb.fn.countAll(), "integer").as("titleCount"),
		)
		.executeTakeFirstOrThrow();
	const titles = await matching
		.select((eb) => [
			"title.title_number",
			"title.name",
			"title.year_made",
			"title.tmdb_poster_path",
			"title.rating",
			eb
				.selectFrom("release_stock")
				.innerJoin("release", "release.id", "release_stock.release_id")
				.select((eb) => eb.fn.min("release.running_time_minutes").as("minutes"))
				// On a column of the view's grouping, so it reads only this Title's Copies.
				.whereRef("release_stock.title_number", "=", "title.title_number")
				.as("running_time_minutes"),
		])
		.orderBy(sortedBy[browse.sort][0], (order) =>
			order[sortedBy[browse.sort][1]]().nullsLast(),
		)
		.orderBy(bySortTitle)
		.orderBy("title.title_number")
		.limit(browse.pageSize)
		.offset((browse.page - 1) * browse.pageSize)
		.execute();
	const visibleTitleNumbers = db
		.selectFrom("title_visibility")
		.select("title_visibility.title_number")
		.where("title_visibility.publicly_visible", "=", true);
	const categories = await db
		.selectFrom("category")
		.select(["category.id", "category.description as name"])
		.where("category.id", "in", (eb) =>
			eb
				.selectFrom("title_category")
				.select("title_category.category_id")
				.where("title_category.title_number", "in", visibleTitleNumbers),
		)
		.orderBy("name")
		.execute();
	const languages = await db
		.selectFrom("language")
		.select((eb) => [
			"language.code",
			eb.fn.coalesce("language.description", "language.code").as("name"),
		])
		.where("language.code", "in", (eb) =>
			eb
				.selectFrom("title_language")
				.select("title_language.language_code")
				.where("title_language.title_number", "in", visibleTitleNumbers),
		)
		.orderBy("name")
		.orderBy("language.code")
		.execute();
	// A Category is counted among the matching Titles, as choosing it narrows them, and a Language
	// among those in the Categories chosen, as choosing it replaces the Language chosen.
	const categoryCounts = new Map(
		(
			await db
				.selectFrom("title_category")
				.select((eb) => [
					"title_category.category_id",
					eb.cast<number>(eb.fn.countAll(), "integer").as("titleCount"),
				])
				.where(
					"title_category.title_number",
					"in",
					matching.select("title.title_number"),
				)
				.groupBy("title_category.category_id")
				.execute()
		).map((row) => [row.category_id, row.titleCount]),
	);
	const languageCounts = new Map(
		(
			await db
				.selectFrom("title_language")
				.select((eb) => [
					"title_language.language_code",
					eb.cast<number>(eb.fn.countAll(), "integer").as("titleCount"),
				])
				.where(
					"title_language.title_number",
					"in",
					titlesMatching(db, { ...browse, languageCode: null }).select(
						"title.title_number",
					),
				)
				.groupBy("title_language.language_code")
				.execute()
		).map((row) => [row.language_code, row.titleCount]),
	);
	return {
		categories: categories.map((category) => ({
			...category,
			titleCount: categoryCounts.get(category.id) ?? 0,
		})),
		languages: languages.map((language) => ({
			...language,
			titleCount: languageCounts.get(language.code) ?? 0,
		})),
		titleCount,
		titles: titles.map((title) => ({
			titleNumber: title.title_number,
			name: title.name,
			yearMade: title.year_made,
			posterPath: title.tmdb_poster_path,
			starRating: title.rating,
			runningTimeMinutes: title.running_time_minutes,
		})),
	};
}

/** What a search of the catalogue found. */
export type CatalogueSearch = {
	titles: FoundTitle[];
	people: FoundPerson[];
};

/** A Title a search found. */
export type FoundTitle = {
	titleNumber: number;
	name: string;
	secondTitle: string | null;
	yearMade: number | null;
};

/** A Person a search found. */
export type FoundPerson = { personId: number; name: string };

/** The most Titles, and the most People, a search lists. */
const mostFound = 5;

/** How alike a name and a search must be, by trigram similarity, for it to find the name. */
const leastSimilarity = 0.3;

/** A Title's name and second title as the search compares them, and as their indexes have them. */
const titleName = titleColumns.fn<string>("lower", ["title.name"]);
const titleSecondTitle = titleColumns.fn<string | null>("lower", [
	"title.second_title",
]);

/**
 * A Person's name as the search compares it, and as its index has it: as the website writes it,
 * forenames then surname, lower-cased. Written out, as a parameter for the space or the empty
 * names would keep the query from matching the index.
 */
const personSearchName = sql<string>`lower(coalesce(${sql.ref("person.forenames")}, '') || ' ' || coalesce(${sql.ref("person.surname")}, ''))`;

/**
 * The publicly visible Titles that a search finds by their name or second title, and the People
 * credited on them that it finds by their name: those alike enough to it, by trigram similarity, so
 * a small misspelling still finds them, and those with it in them. Those with it in them first,
 * then the rest, the most alike first in each, as many of each as a search lists.
 *
 * Each is found among a few nearest the search rather than by comparing it with every name, read
 * from the names' trigram indexes in order of trigram distance, so each walk stops at the last it
 * needs: for each name, as many as a search lists of all of them, and of those with the search in
 * them. Between them they hold every one a search lists.
 */
export async function searchCatalogue(
	db: CatalogueDatabase,
	typed: string,
): Promise<CatalogueSearch> {
	const query = searchQuery(typed);
	if (query === null) {
		return { titles: [], people: [] };
	}
	const visibleTitles = db
		.selectFrom("title")
		.select("title.title_number")
		.where((eb) => publiclyVisible(eb.ref("title.title_number")));
	const creditedPeople = db
		.selectFrom("person")
		.select("person.id")
		.where((eb) =>
			eb.exists(
				eb
					.selectFrom("credit")
					.whereRef("credit.person_id", "=", "person.id")
					.where((eb) => publiclyVisible(eb.ref("credit.title_number"))),
			),
		);
	const titles = await db
		.selectFrom("title")
		.select([
			"title.title_number",
			"title.name",
			"title.second_title",
			"title.year_made",
		])
		.where(
			"title.title_number",
			"in",
			nearest(db, visibleTitles, titleName, query).union(
				nearest(db, visibleTitles, titleSecondTitle, query),
			),
		)
		.where((eb) =>
			eb.or([
				searchFinds(titleName, query),
				searchFinds(titleSecondTitle, query),
			]),
		)
		// Those with the search in them first, by how alike it is to the name or second title it's in,
		// the more alike if both. Then the rest, by the more alike of the two the search finds.
		.orderBy(
			(eb) =>
				eb.fn("greatest", [
					containingSimilarity(titleName, query),
					containingSimilarity(titleSecondTitle, query),
				]),
			(order) => order.desc().nullsLast(),
		)
		.orderBy(
			(eb) =>
				eb.fn("greatest", [
					foundSimilarity(titleName, query),
					foundSimilarity(titleSecondTitle, query),
				]),
			"desc",
		)
		.orderBy("title.title_number")
		.limit(mostFound)
		.execute();
	const people = await db
		.selectFrom("person")
		.select(["person.id", "person.forenames", "person.surname"])
		.where(
			"person.id",
			"in",
			nearest(db, creditedPeople, personSearchName, query),
		)
		.where(searchFinds(personSearchName, query))
		.orderBy(contains(personSearchName, query), "desc")
		.orderBy(trigramSimilarity(personSearchName, query), "desc")
		.orderBy("person.id")
		.limit(mostFound)
		.execute();
	return {
		titles: titles.map((title) => ({
			titleNumber: title.title_number,
			name: title.name,
			secondTitle: title.second_title,
			yearMade: title.year_made,
		})),
		people: people.map((person) => ({
			personId: person.id,
			name: personName(person.forenames, person.surname),
		})),
	};
}

/**
 * The rows nearest a search by `name`, read from its trigram index in order of trigram distance,
 * so each walk stops at the last it needs: as many as a search lists of all `rows` with a name,
 * and of those with the search in it.
 */
function nearest<TB extends keyof DB, O>(
	db: CatalogueDatabase,
	rows: SelectQueryBuilder<DB, TB, O>,
	name: Expression<string | null>,
	query: string,
) {
	// Each walk its own derived table, as Kysely writes a union without brackets, which would leave
	// one walk's order and limit to the whole union.
	const walk = (rows: SelectQueryBuilder<DB, TB, O>) =>
		db
			.selectFrom(
				rows
					.orderBy(trigramDistance(name, query))
					.limit(mostFound)
					.as("nearest"),
			)
			.selectAll();
	const named = rows.where(name, "is not", null);
	return walk(named).union(walk(named.where(contains(name, query))));
}

/**
 * Whether the Title with this Title number is publicly visible, looked up for that Title alone, as
 * a search reads Titles from an index: joined, every Title's visibility would be worked out first.
 */
function publiclyVisible(titleNumber: Expression<number>): Expression<SqlBool> {
	const eb = expressionBuilder<DB, never>();
	return eb(
		eb
			.selectFrom("title_visibility")
			.select("title_visibility.publicly_visible")
			.where("title_visibility.title_number", "=", titleNumber),
		"=",
		true,
	);
}

/** Whether a search finds a name, lower-cased: they're alike enough, or it has the search in it. */
function searchFinds(
	name: Expression<string | null>,
	query: string,
): Expression<SqlBool> {
	const eb = expressionBuilder();
	return eb.or([
		eb(trigramSimilarity(name, query), ">=", leastSimilarity),
		contains(name, query),
	]);
}

/** How alike a name, lower-cased, is to a search when it has the search in it, or null when not. */
function containingSimilarity(
	name: Expression<string | null>,
	query: string,
): Expression<number | null> {
	return expressionBuilder()
		.case()
		.when(contains(name, query))
		.then(trigramSimilarity(name, query))
		.end();
}

/** How alike a name, lower-cased, is to a search when the search finds it, or null when it doesn't. */
function foundSimilarity(
	name: Expression<string | null>,
	query: string,
): Expression<number | null> {
	return expressionBuilder()
		.case()
		.when(searchFinds(name, query))
		.then(trigramSimilarity(name, query))
		.end();
}

/** How alike a name, lower-cased, is to a search, by trigram similarity: from 0 to 1. */
function trigramSimilarity(
	name: Expression<string | null>,
	query: string,
): Expression<number> {
	const eb = expressionBuilder();
	return eb.fn<number>("extensions.similarity", [name, eb.val(query)]);
}

/**
 * How far a name, lower-cased, is from a search, by trigram distance, one less its similarity: a
 * trigram index on the name gives names in this order.
 */
function trigramDistance(
	name: Expression<string | null>,
	query: string,
): Expression<number> {
	return sql<number>`${name} operator(extensions.<->) ${query}`;
}

/** Whether a name, lower-cased, has a search in it, taken literally, wildcards and all. */
function contains(
	name: Expression<string | null>,
	query: string,
): Expression<SqlBool> {
	return expressionBuilder()(name, "like", `%${likeLiteral(query)}%`);
}

/**
 * A Person's name: their forenames and surname, whichever they have. Joined here, as Postgres's
 * concat_ws is stable, which Hyperdrive won't cache.
 */
function personName(forenames: string | null, surname: string | null): string {
	return [forenames, surname].filter((part) => part !== null).join(" ");
}

/**
 * A Release's stock as a visitor is told it at `now`: how many of its Copies are On the shelf or,
 * with none, the earliest Due date that hasn't passed. A Copy due today isn't Overdue yet.
 */
function stockAt(
	release: { copies: number; on_the_shelf: number; due_dates: string[] },
	now: Date,
): Stock {
	if (release.on_the_shelf > 0) {
		return {
			state: "onTheShelf",
			onTheShelf: release.on_the_shelf,
			copies: release.copies,
		};
	}
	const today = dayInBristol(now);
	// Earliest first, and as YYYY-MM-DD, which sorts as the days do.
	const dueDate = release.due_dates.find((day) => day >= today);
	return dueDate ? { state: "dueBack", dueDate } : { state: "allOut" };
}

/**
 * A Format's name as visitors read it: as the shop names it, but without the "Only" or "Format"
 * the old system put after some, so DVD Only is DVD, and VHS Format and VHS Only are both VHS.
 */
function formatName(name: string): string {
	return name.replace(/ (Only|Format)$/, "");
}

/** The running times of Releases, shortest first, each with the Formats that run that long. */
function runningTimesOf(
	releases: { format: string; running_time_minutes: number | null }[],
): RunningTime[] {
	const formatsByMinutes = new Map<number, string[]>();
	for (const { format, running_time_minutes: minutes } of releases) {
		if (minutes !== null) {
			formatsByMinutes.set(minutes, [
				...(formatsByMinutes.get(minutes) ?? []),
				format,
			]);
		}
	}
	return [...formatsByMinutes]
		.sort(([one], [other]) => one - other)
		.map(([minutes, formats]) => ({ minutes, formats }));
}
