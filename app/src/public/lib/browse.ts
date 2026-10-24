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

/** How many Titles browse can show to a page: 24, the default, 48 or 96. */
export const pageSizes = [24, 48, 96] as const;

export type PageSize = (typeof pageSizes)[number];

/** What a visitor browses: the publicly visible Titles that match its filters, sorted and paged. */
export type Browse = {
	/** Up to 5 Categories by id, lowest first: a Title must be in all of them. */
	categoryIds: number[];
	/** A Language by code, which must be one of a Title's Languages, or null for any. */
	languageCode: string | null;
	sort: BrowseSort;
	pageSize: PageSize;
	/** From 1. */
	page: number;
};

/** What browse shows with nothing chosen. */
export const defaultBrowse: Browse = {
	categoryIds: [],
	languageCode: null,
	sort: "newest",
	pageSize: 24,
	page: 1,
};

/**
 * What a browse address's query parameters browse, read as nearly as they can be: Categories
 * de-duplicated, the first 5 kept and sorted, and the first of any other parameter that browse
 * knows, the default for none. A Category id or page is a whole number from 1, leading zeros and
 * all. Any other parameter is ignored.
 */
export function browseFrom(params: Record<string, unknown>): Browse {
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
		pageSize:
			valuesOf(params.perPage)
				.map(parsePageSize)
				.find((size) => size !== null) ?? defaultBrowse.pageSize,
		page:
			valuesOf(params.page)
				.map(wholeNumberFrom1)
				.find((page) => page !== null) ?? defaultBrowse.page,
	};
}

/** The sort the text names, as an address or a control gives it, or null if it names none. */
export function parseSort(text: string): BrowseSort | null {
	return browseSorts.find((sort) => sort === text) ?? null;
}

/** The page size the text gives, as an address or a control gives it, or null if it isn't one. */
export function parsePageSize(text: string): PageSize | null {
	return pageSizes.find((size) => String(size) === text) ?? null;
}

/**
 * A browse address's query parameters, in its canonical form: in this order, as the old site named
 * them, and each left out when it's the default.
 */
export type BrowseParams = {
	category?: string[];
	language?: string;
	sort?: BrowseSort;
	perPage?: string;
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
	if (browse.pageSize !== defaultBrowse.pageSize) {
		params.perPage = String(browse.pageSize);
	}
	if (browse.page !== defaultBrowse.page) {
		params.page = String(browse.page);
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
 * Browse as the visitor changed it: back to the first page, unless they changed the page, and read
 * as its address would be, so its Categories stay sorted, once each, and at most 5.
 */
export function changedBrowse(
	browse: Browse,
	changes: Partial<Browse>,
): Browse {
	return browseFrom(
		browseParams({ ...browse, page: defaultBrowse.page, ...changes }),
	);
}

/**
 * The last page of this many matching Titles, browsed so many to a page: the first when none
 * match, as a page that says so.
 */
export function lastPage(browse: Browse, titleCount: number): number {
	return Math.max(1, Math.ceil(titleCount / browse.pageSize));
}

/** The most Categories browse filters by at once. */
export const maxCategories = 5;

/** The largest number a Category id or page can be, as Postgres stores an integer. */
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
