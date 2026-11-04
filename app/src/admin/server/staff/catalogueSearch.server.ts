import { type RawBuilder, sql } from "kysely";
import { jsonArrayFrom } from "kysely/helpers/postgres";
import {
	hasFilters,
	type SearchFilters,
	type SearchSort,
	type SortColumn,
} from "#/admin/lib/catalogueSearch";
import { choiceName } from "#/admin/lib/format";
import {
	formatFamilies,
	formatsInFamily,
	inAFormatFamily,
} from "#/admin/lib/formatFamilies";
import {
	type CategoryChoice,
	type Choice,
	type TitleMatching,
	titleFormChoices,
	titleSortOrder,
	titlesSearched,
} from "./catalogue.server";
import type { ShopStaffDatabase } from "./connection.server";
import { dayInBristolOf } from "./days";
import { contains, searchWords } from "./search";
import { personName } from "./tmdbLookup.server";

/** What a Title search searches for, narrowed by the filters, and how its rows are sorted. */
export type TitleSearch =
	/**
	 * A Title number, or words of a Title's name, alternative title or alternative spellings, or
	 * none, for the filters alone.
	 */
	(
		| { words: string }
		/** A Person's Titles: those they're credited on. */
		| { personId: number }
	) & { filters: SearchFilters; sort: SearchSort };

/** What a Title search found. */
export type TitlesFound =
	/** Only ever by words: a Person's Titles, and the filters alone, always list. */
	| { found: "one"; titleNumber: number }
	| {
			found: "rows";
			/**
			 * As sorted, those that sort alike in Title order, then by Title number, then by Format:
			 * the first 500.
			 */
			rows: TitleRow[];
			/** How many rows match in all, more than are listed when over 500 do. */
			rowCount: number;
	  }
	| {
			found: "personTitles";
			/** The Person whose Titles they are. */
			person: { personId: number; name: string };
			/** As a search by words lists them, each with the Person's Roles on its Title. */
			rows: PersonTitleRow[];
			rowCount: number;
	  }
	/** No Title matches the words and the filters, or no Person has the id. */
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

/** A row of a Person's Titles. */
export type PersonTitleRow = TitleRow & {
	/**
	 * The Roles the Person is credited in on its Title, by name, in the order the old system
	 * numbered the Roles: null for a Role with no name.
	 */
	roles: (string | null)[];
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
 * Finds the Titles a search names, as `titlesSearched` matches them, by alternative title and
 * alternative spellings too, or that a Person is credited on, or with no words but a filter every
 * Title, and lists a row for each of their Releases the filters keep, or for a Title with none,
 * unless words found just one Title. With no words and no filter, it finds none.
 */
export async function searchTitles(
	db: ShopStaffDatabase,
	search: TitleSearch,
): Promise<TitlesFound> {
	if ("personId" in search) {
		return await personTitles(db, search.personId, search);
	}
	if (search.words.trim() === "" && hasFilters(search.filters)) {
		const matched = await matchingRows(db, everyTitle, search);
		return matched.length === 0
			? { found: "none" }
			: { found: "rows", ...(await titleRows(db, matched)) };
	}
	const matched = await titlesSearched(
		search.words,
		(matching) => matchingRows(db, matching, search),
		{ alternativeTitleAndSpellings: true },
	);
	const [first] = matched;
	if (!first) {
		return { found: "none" };
	}
	// Every row it matched is listed, and all are one Title's.
	if (
		Number(first.row_count) === matched.length &&
		matched.every((row) => row.title_number === first.title_number)
	) {
		return { found: "one", titleNumber: first.title_number };
	}
	return { found: "rows", ...(await titleRows(db, matched)) };
}

/** Keeps every Title, for the filters alone to narrow. */
const everyTitle: TitleMatching = (eb) => eb.and([]);

/**
 * The rows of the Titles the Person with this id is credited on, narrowed by the filters and
 * sorted, or none if no Person has it.
 */
async function personTitles(
	db: ShopStaffDatabase,
	personId: number,
	search: Pick<TitleSearch, "filters" | "sort">,
): Promise<TitlesFound> {
	const person = await db
		.selectFrom("person")
		.select(["person.id", personName.as("name")])
		.where("person.id", "=", personId)
		.executeTakeFirst();
	if (!person) {
		return { found: "none" };
	}
	const matched = await matchingRows(
		db,
		(eb) =>
			eb.exists(
				eb
					.selectFrom("credit")
					.select("credit.person_id")
					.whereRef("credit.title_number", "=", "title.title_number")
					.where("credit.person_id", "=", personId),
			),
		search,
	);
	const { rows, rowCount } = await titleRows(db, matched);
	const roles = await creditedRoles(db, personId);
	return {
		found: "personTitles",
		person: { personId: person.id, name: person.name },
		rows: rows.map((row) => ({
			...row,
			roles: roles.get(row.titleNumber) ?? [],
		})),
		rowCount,
	};
}

/**
 * The first 500 rows a matching and the filters keep, a Release or a Title with none each, as
 * sorted, those that sort alike in Title order, then by Title number, then by Format, each with
 * how many match in all.
 */
function matchingRows(
	db: ShopStaffDatabase,
	matching: TitleMatching,
	{
		filters: { categoryIds, countryCode, languageCode, formatFamily, stock },
		sort,
	}: Pick<TitleSearch, "filters" | "sort">,
) {
	return db
		.selectFrom("title")
		.leftJoin("certification", "certification.code", "title.certification_code")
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
		.where((eb) => {
			const kept = categoryIds.map((categoryId) =>
				eb.exists(
					eb
						.selectFrom("title_category")
						.select("title_category.category_id")
						.whereRef("title_category.title_number", "=", "title.title_number")
						.where("title_category.category_id", "=", categoryId),
				),
			);
			if (countryCode !== null) {
				kept.push(
					eb.exists(
						eb
							.selectFrom("title_country")
							.select("title_country.country_code")
							.whereRef("title_country.title_number", "=", "title.title_number")
							.where("title_country.country_code", "=", countryCode),
					),
				);
			}
			if (languageCode !== null) {
				kept.push(
					eb.exists(
						eb
							.selectFrom("title_language")
							.select("title_language.language_code")
							.whereRef(
								"title_language.title_number",
								"=",
								"title.title_number",
							)
							.where("title_language.language_code", "=", languageCode),
					),
				);
			}
			if (formatFamily !== null) {
				// None for a Title with no Release.
				const formats = formatsInFamily(formatFamily);
				kept.push(
					formats.length > 0
						? eb("release.format_code", "in", formats)
						: eb.lit(false),
				);
			}
			if (stock !== "any") {
				// A Copy in stock, kept only while not Out for On the shelf now. None for a Title with
				// no Release.
				const inStock = eb.exists(
					eb
						.selectFrom("copy")
						.select("copy.id")
						.whereRef("copy.release_id", "=", "release.id")
						.where("copy.copy_state_code", "=", "in_stock")
						.$if(stock === "onTheShelf", (copies) =>
							copies.where(({ not, exists, selectFrom }) =>
								not(
									exists(
										selectFrom("shop.rental as out")
											.select("out.id")
											.whereRef("out.copy_id", "=", "copy.id")
											.where("out.ending", "is", null),
									),
								),
							),
						),
				);
				kept.push(stock === "noneInStock" ? eb.not(inStock) : inStock);
			}
			return eb.and(kept);
		})
		.$call((query) =>
			sortedBy[sort.column].reduce(
				(sorted, value) =>
					sorted.orderBy(value, (order) =>
						(sort.order === "asc" ? order.asc() : order.desc()).nullsLast(),
					),
				query,
			),
		)
		.orderBy(titleSortOrder)
		.orderBy("title.title_number")
		.orderBy("format.description", (order) => order.asc().nullsLast())
		.orderBy("format.code")
		.limit(mostListed)
		.execute();
}

/** The Certificates' codes, in the glossary's order. */
const certificateOrder = ["U", "UC", "PG", "12", "15", "18", "E"];

/**
 * What each column sorts rows by, in turn, for a query on `title` and its Release's `format`. A
 * row with none of a value sorts last, whichever way: a Title with no Release by Format, with no
 * known year by Year, with no Certificate, or one not in the glossary, by Certificate, and with
 * no Star rating by Stars.
 */
const sortedBy: Record<SortColumn, RawBuilder<unknown>[]> = {
	// As lists sort Titles, whatever the case and accents.
	title: [titleSortOrder],
	titleNumber: [sql.ref("title.title_number")],
	// The Format family's place in the filter's order, a Format none holds after them, as a family
	// of its own, then the Format by name, as the filter lists those.
	format: [
		sql`case ${sql.join(
			formatFamilies.map(
				(family, place) =>
					sql`when format.code in (${sql.join(family.formats)}) then ${sql.lit(place)}`,
			),
			sql` `,
		)} when format.code is not null then ${sql.lit(formatFamilies.length)} end`,
		sql`coalesce(format.description, format.code)`,
		sql.ref("format.code"),
	],
	year: [sql.ref("title.year_made")],
	certificate: [
		sql`array_position(array[${sql.join(certificateOrder)}]::text[], title.certification_code)`,
	],
	stars: [sql.ref("title.rating")],
	rentals: [sql.ref("title.all_time_rental_count")],
};

/** The rows matched, as a search lists them, with how many match in all. */
async function titleRows(
	db: ShopStaffDatabase,
	matched: Awaited<ReturnType<typeof matchingRows>>,
): Promise<{ rows: TitleRow[]; rowCount: number }> {
	const copies = await releaseCopies(
		db,
		matched.flatMap((row) => (row.release_id === null ? [] : [row.release_id])),
	);
	return {
		rows: matched.map((row) => ({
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
		rowCount: Number(matched[0]?.row_count ?? 0),
	};
}

/**
 * The Roles the Person with this id is credited in, by Title number, each Title's by name, in the
 * order the old system numbered the Roles: null for a Role with no name.
 */
async function creditedRoles(
	db: ShopStaffDatabase,
	personId: number,
): Promise<Map<number, (string | null)[]>> {
	const credits = await db
		.selectFrom("credit")
		.innerJoin("role", "role.id", "credit.role_id")
		.select(["credit.title_number", "role.description as role"])
		.where("credit.person_id", "=", personId)
		.orderBy("credit.role_id")
		.execute();
	const byTitle = new Map<number, (string | null)[]>();
	for (const credit of credits) {
		const ofTitle = byTitle.get(credit.title_number) ?? [];
		ofTitle.push(credit.role);
		byTitle.set(credit.title_number, ofTitle);
	}
	return byTitle;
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

/** What Staff filter a search by, each in the order its filter lists them. */
export type SearchFilterChoices = {
	/** By name. */
	categories: CategoryChoice[];
	/** By name, then those with none, by code. */
	countries: Choice[];
	/** By name, then those with none, by code. */
	languages: Choice[];
	/** The Format families, then each Format none of them holds, as a family of its own, by name. */
	formatFamilies: FormatFamilyChoice[];
};

/** A Format family, by the key a search holds it by, with its name as Staff read it. */
export type FormatFamilyChoice = { key: string; name: string };

/**
 * The Categories, Countries and Languages to filter a search by, as the Title form has them, and
 * the Format families, with each Format in the catalogue that none of them holds as a family of its
 * own, under its own name.
 */
export async function searchFilterChoices(
	db: ShopStaffDatabase,
): Promise<SearchFilterChoices> {
	const { categories, countries, languages } = await titleFormChoices(db);
	const formats = await db
		.selectFrom("format")
		.select(["code", "description"])
		.orderBy(sql`coalesce(description, code)`)
		.orderBy("code")
		.execute();
	return {
		categories,
		countries,
		languages,
		formatFamilies: [
			...formatFamilies.map(({ key, name }) => ({ key, name })),
			...formats
				.filter((format) => !inAFormatFamily(format.code))
				.map((format) => ({ key: format.code, name: choiceName(format) })),
		],
	};
}

/** What a Person search found. */
export type PeopleFound =
	| { found: "one"; personId: number }
	| {
			found: "people";
			/**
			 * Those credited on the most Titles first, then by name, whatever the case and accents:
			 * the first 500.
			 */
			people: PersonFound[];
			/** How many match in all, more than are listed when over 500 do. */
			peopleCount: number;
	  }
	| { found: "none" };

/** A Person a search found, with enough to tell them from others with the same name. */
export type PersonFound = {
	personId: number;
	/** Their forenames and surname, whichever they have. */
	name: string;
	/**
	 * The Roles they're credited in, by name, in the order the old system numbered the Roles: null
	 * for a Role with no name.
	 */
	roles: (string | null)[];
	/** How many Titles they're credited on. */
	titleCount: number;
};

/**
 * Finds the People credited on Titles who have every word typed in their forenames and surname
 * together, or in their pseudonyms instead, whatever the case and accents, unless it found just
 * one.
 */
export async function searchPeople(
	db: ShopStaffDatabase,
	words: string,
): Promise<PeopleFound> {
	const searched = searchWords(words);
	if (searched.length === 0) {
		return { found: "none" };
	}
	const name = sql<string>`shop.searchable(${personName})`;
	const pseudonyms = sql<string>`shop.searchable(person.pseudonyms)`;
	const people = await db
		.selectFrom("person")
		.innerJoin("credit", "credit.person_id", "person.id")
		.select((eb) => [
			"person.id",
			personName.as("name"),
			eb.fn.count<string>("credit.title_number").distinct().as("title_count"),
			jsonArrayFrom(
				eb
					.selectFrom("role")
					.select("role.description as name")
					.where(
						"role.id",
						"in",
						eb
							.selectFrom("credit as role_credit")
							.select("role_credit.role_id")
							.whereRef("role_credit.person_id", "=", "person.id"),
					)
					.orderBy("role.id"),
			).as("roles"),
			// Before the limit, so every Person the search matches.
			eb.fn.countAll<string>().over().as("people_count"),
		])
		.where((eb) =>
			eb.and(
				searched.map((word) =>
					eb.or([contains(name, word), contains(pseudonyms, word)]),
				),
			),
		)
		.groupBy("person.id")
		.orderBy("title_count", (order) => order.desc())
		.orderBy(name)
		.orderBy("person.id")
		.limit(mostListed)
		.execute();
	const [first] = people;
	if (!first) {
		return { found: "none" };
	}
	if (people.length === 1) {
		return { found: "one", personId: first.id };
	}
	return {
		found: "people",
		people: people.map((person) => ({
			personId: person.id,
			name: person.name,
			roles: person.roles.map((role) => role.name),
			titleCount: Number(person.title_count),
		})),
		peopleCount: Number(first.people_count),
	};
}
