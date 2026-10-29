import { parseSearch, stringifySearch } from "./search";

/**
 * The ways browse can sort Titles: newest to rent, the default, by the latest bought date of the
 * Copies that make a Title visible; by year, Star rating or running time, either way; and Most
 * rented, by the all-time rental count. The old site's sorts keep their old names.
 */
export const browseSorts = [
	"newest",
	"year_desc",
	"year_asc",
	"rating_desc",
	"rating_asc",
	"most_rented",
	"runtime_asc",
	"runtime_desc",
] as const;

export type BrowseSort = (typeof browseSorts)[number];

/** How many Titles browse shows at first, and how many more Load more adds. */
export const batchSize = 48;

/**
 * What a visitor browses: the publicly visible Titles that match its filters, sorted, from the
 * first through the end of the batches shown.
 */
export type Browse = {
	/** Up to 5 Categories by id, lowest first: a Title must be in all of them. */
	categoryIds: number[];
	/** A Language by code, which must be one of a Title's Languages, or null for any. */
	languageCode: string | null;
	sort: BrowseSort;
	/** How many batches are shown, from 1: the address calls it `page`. */
	batches: number;
};

/** What browse shows with nothing chosen. */
export const defaultBrowse: Browse = {
	categoryIds: [],
	languageCode: null,
	sort: "newest",
	batches: 1,
};

/**
 * What a browse address's query parameters browse, read as nearly as they can be: Categories
 * de-duplicated, the first 5 kept and sorted, and the first of any other parameter that browse
 * knows, the default for none. A Category id, page or page size is a whole number from 1, leading
 * zeros and all. Any other parameter is ignored. The old site's page size, `perPage`, is read only
 * to turn its page into the batches that reach the old page's first Title, so an old link never
 * gives not found where its page had Titles.
 */
export function browseFrom(params: Record<string, unknown>): Browse {
	const page =
		valuesOf(params.page)
			.map(wholeNumberFrom1)
			.find((page) => page !== null) ?? defaultBrowse.batches;
	const oldPageSize = valuesOf(params.perPage)
		.map(wholeNumberFrom1)
		.find((size) => size !== null);
	return {
		categoryIds: [
			...new Set(
				valuesOf(params.category)
					.map(wholeNumberFrom1)
					.filter((id) => id !== null),
			),
		]
			.slice(0, maxCategories)
			.sort((one, other) => one - other),
		languageCode:
			valuesOf(params.language).find((code) => code !== "") ??
			defaultBrowse.languageCode,
		sort:
			valuesOf(params.sort)
				.map(parseSort)
				.find((sort) => sort !== null) ?? defaultBrowse.sort,
		batches:
			oldPageSize === undefined
				? page
				: Math.min(
						largestInteger,
						Math.ceil(((page - 1) * oldPageSize + 1) / batchSize),
					),
	};
}

/** The sort the text names, as an address or a control gives it, or null if it names none. */
export function parseSort(text: string): BrowseSort | null {
	return browseSorts.find((sort) => sort === text) ?? null;
}

/**
 * A browse address's query parameters, in its canonical form: in this order, as the old site named
 * them, and each left out when it's the default.
 */
export type BrowseParams = {
	category?: string[];
	language?: string;
	sort?: BrowseSort;
	/** How many batches are shown. */
	page?: string;
};

/** The query parameters of the browse's canonical address. */
export function browseParams(browse: Browse): BrowseParams {
	const params: BrowseParams = {};
	if (browse.categoryIds.length > 0) {
		params.category = browse.categoryIds.map(String);
	}
	if (browse.languageCode !== null) {
		params.language = browse.languageCode;
	}
	if (browse.sort !== defaultBrowse.sort) {
		params.sort = browse.sort;
	}
	if (browse.batches !== defaultBrowse.batches) {
		params.page = String(browse.batches);
	}
	return params;
}

/**
 * The query string of the canonical address a browse address redirects to for good, or null if it
 * is canonical: what it browses, read as nearly as it can be, in the canonical form.
 */
export function browseRedirect(searchStr: string): string | null {
	const canonical = stringifySearch(
		browseParams(browseFrom(parseSearch(searchStr))),
	);
	return canonical === searchStr ? null : canonical;
}

/**
 * Browse as the visitor changed its filters or sort: back to the first batch, and read as its
 * address would be, so its Categories stay sorted, once each, and at most 5.
 */
export function changedBrowse(
	browse: Browse,
	changes: Partial<Omit<Browse, "batches">>,
): Browse {
	return browseFrom(
		browseParams({ ...browse, ...changes, batches: defaultBrowse.batches }),
	);
}

/** Browse with Load more pressed: the next batch shown too. */
export function loadMore(browse: Browse): Browse {
	return { ...browse, batches: browse.batches + 1 };
}

/**
 * The last batch of this many matching Titles, the one that holds the last of them: the first when
 * none match, as browse then says so.
 */
export function lastBatch(titleCount: number): number {
	return Math.max(1, Math.ceil(titleCount / batchSize));
}

/** The most Categories browse filters by at once. */
export const maxCategories = 5;

/** The largest number a Category id, page or page size can be, as Postgres stores an integer. */
const largestInteger = 2_147_483_647;

/** A parameter's values, as the public router reads them: none, one, or several. */
function valuesOf(param: unknown): string[] {
	return (Array.isArray(param) ? param : [param]).filter(
		(value) => typeof value === "string",
	);
}

/** The whole number from 1 the text is, leading zeros and all, or null if it isn't one. */
function wholeNumberFrom1(text: string): number | null {
	const number = Number(text);
	return /^\d+$/.test(text) && number >= 1 && number <= largestInteger
		? number
		: null;
}
