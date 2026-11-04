import {
	type Expression,
	expressionBuilder,
	type SelectQueryBuilder,
	type SqlBool,
	sql,
} from "kysely";
import { likeLiteral } from "#/shared/like";
import { searchQuery } from "../../lib/searchQuery";
import type { CatalogueDatabase } from "../connection";
import type { DB } from "../database.gen";
import { personName, titleColumns } from "./names";

/** What a search of the catalogue found. */
export type CatalogueSearch = {
	titles: FoundTitle[];
	people: FoundPerson[];
};

/** A Title a search found. */
export type FoundTitle = {
	titleNumber: number;
	name: string;
	alternativeTitle: string | null;
	yearMade: number | null;
};

/** A Person a search found. */
export type FoundPerson = { personId: number; name: string };

/** The most Titles, and the most People, a search lists. */
const mostFound = 5;

/** How alike a name and a search must be, by trigram similarity, for it to find the name. */
const leastSimilarity = 0.3;

/**
 * What a search finds a Title by, its name, alternative title and alternative spellings, as the
 * search compares them and as their indexes have them. The functions below call each a name.
 */
const titleTexts = [
	titleColumns.fn<string>("lower", ["title.name"]),
	titleColumns.fn<string | null>("lower", ["title.alternative_title"]),
	titleColumns.fn<string | null>("lower", ["title.alternative_spellings"]),
];

/**
 * A Person's name as the search compares it, and as its index has it: as the website writes it,
 * forenames then surname, lower-cased. Written out, as a parameter for the space or the empty
 * names would keep the query from matching the index.
 */
const personSearchName = sql<string>`lower(coalesce(${sql.ref("person.forenames")}, '') || ' ' || coalesce(${sql.ref("person.surname")}, ''))`;

/**
 * The publicly visible Titles that a search finds by their name, alternative title or alternative
 * spellings, and the People credited on them that it finds by their name: those alike enough to
 * it, by trigram similarity, so a small misspelling still finds them, and those with it in them.
 * Those with it in them first, then the rest, the most alike first in each, as many of each as a
 * search lists. A Title found comes with its name and alternative title, never its alternative
 * spellings, which include misspellings.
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
			"title.alternative_title",
			"title.year_made",
		])
		.where(
			"title.title_number",
			"in",
			titleTexts
				.map((text) => nearest(db, visibleTitles, text, query))
				.reduce((walks, walk) => walks.union(walk)),
		)
		.where((eb) => eb.or(titleTexts.map((text) => searchFinds(text, query))))
		// Those with the search in them first, by how alike it is to the most alike of the three it's
		// in. Then the rest, by the most alike of the three the search finds.
		.orderBy(
			(eb) =>
				eb.fn(
					"greatest",
					titleTexts.map((text) => containingSimilarity(text, query)),
				),
			(order) => order.desc().nullsLast(),
		)
		.orderBy(
			(eb) =>
				eb.fn(
					"greatest",
					titleTexts.map((text) => foundSimilarity(text, query)),
				),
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
			alternativeTitle: title.alternative_title,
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
