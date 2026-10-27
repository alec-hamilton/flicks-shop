import {
	type Browse,
	type BrowseSort,
	batchSize,
	lastBatch,
} from "../../lib/browse";
import type { CatalogueDatabase } from "../connection";
import { bySortTitle, titleColumns } from "./names";

/** Browse's results, as far as the batches shown, and what a visitor can filter them by. */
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
	/** How many publicly visible Titles match the filters, shown or not. */
	titleCount: number;
	/** The matching Titles, as sorted, from the first through the end of the batches shown. */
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
 * A Title's shortest running time of its Releases a visitor can rent, or null when none has one,
 * for queries that select from `title`.
 */
const runningTimeMinutes = titleColumns
	.selectFrom("release_stock")
	.innerJoin("release", "release.id", "release_stock.release_id")
	.select((eb) => eb.fn.min("release.running_time_minutes").as("minutes"))
	// On a column of the view's grouping, so it reads only this Title's Copies.
	.whereRef("release_stock.title_number", "=", "title.title_number")
	.as("running_time_minutes");

/** What lists of Titles select for each, for queries that select from `title`. */
export const browsedTitleColumns = [
	"title.title_number",
	"title.name",
	"title.year_made",
	"title.tmdb_poster_path",
	"title.rating",
	runningTimeMinutes,
] as const;

/** A Title as browse lists it, from what `browsedTitleColumns` selects. */
export function browsedTitle(title: {
	title_number: number;
	name: string;
	year_made: number | null;
	tmdb_poster_path: string | null;
	rating: number | null;
	running_time_minutes: number | null;
}): BrowsedTitle {
	return {
		titleNumber: title.title_number,
		name: title.name,
		yearMade: title.year_made,
		posterPath: title.tmdb_poster_path,
		starRating: title.rating,
		runningTimeMinutes: title.running_time_minutes,
	};
}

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

/**
 * The publicly visible Titles that match the filters, as browse lists them, in the order of the
 * sort: as many as `limit`, after skipping `offset` of them.
 */
export async function browsedTitles(
	db: CatalogueDatabase,
	browse: Pick<Browse, "categoryIds" | "languageCode" | "sort">,
	{ limit, offset }: { limit: number; offset: number },
): Promise<BrowsedTitle[]> {
	const titles = await titlesMatching(db, browse)
		.select(browsedTitleColumns)
		.orderBy(sortedBy[browse.sort][0], (order) =>
			order[sortedBy[browse.sort][1]]().nullsLast(),
		)
		.orderBy(bySortTitle)
		.orderBy("title.title_number")
		.limit(limit)
		.offset(offset)
		.execute();
	return titles.map(browsedTitle);
}

/**
 * The publicly visible Titles that the visitor browses, from the first through the end of the
 * batches shown, in one call, so that Back, a reload or a shared link rebuilds the whole list: none
 * past the last batch, though still counted.
 */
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
	const titles =
		browse.page > lastBatch(titleCount)
			? []
			: await browsedTitles(db, browse, {
					limit: browse.page * batchSize,
					offset: 0,
				});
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
		titles,
	};
}
