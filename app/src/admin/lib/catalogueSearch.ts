import { categoryIdsFrom } from "#/shared/categoryIds";
import { parsePersonId } from "#/shared/personId";

export { maxCategories } from "#/shared/categoryIds";

/**
 * What Staff search the catalogue for on the Titles page, which its address holds, so a reload, a
 * bookmark and Back from a Title's page bring back the same results.
 */
export type CatalogueSearch = {
	/** Whether Staff search for Titles or for People. */
	by: SearchMode;
	/**
	 * A Title number, or words of a Title's name, alternative title or alternative spellings, or of a
	 * Person's names when searching by Person, as typed but trimmed: "" for none.
	 */
	words: string;
	/**
	 * The Person whose Titles are listed, by id, or null for none. Only a search by Person lists a
	 * Person's Titles, and then with no words, which don't narrow them.
	 */
	personId: number | null;
	/** What narrows the Titles found, or lists Titles with nothing typed. */
	filters: SearchFilters;
	/** How the Titles found are sorted. */
	sort: SearchSort;
};

/**
 * What narrows a search's Titles, whether by words or a Person's, and what Staff browse by with
 * nothing typed: a Title must match every filter chosen.
 */
export type SearchFilters = {
	/** Up to 5 Categories by id, lowest first: a Title must be in all of them. */
	categoryIds: number[];
	/** A Country by ISO code, which must be one a Title was made in, or null for any. */
	countryCode: string | null;
	/** A Language by code, which must be one of a Title's Languages, or null for any. */
	languageCode: string | null;
	/** A Format family by key, which a Release's Format must be in, or null for any. */
	formatFamily: string | null;
	/** Which Releases the Stock keeps. */
	stock: Stock;
};

/**
 * The Stock a search keeps: Any, the default; In stock, a Release with a Copy in stock, On the
 * shelf or Out; On the shelf now, one with a Copy in stock that isn't Out; or None in stock, one
 * with no Copy in stock, and a Title with no Release.
 */
export const stocks = ["any", "inStock", "onTheShelf", "noneInStock"] as const;

export type Stock = (typeof stocks)[number];

/** The filters with nothing chosen, keeping every Title. */
export const noFilters: SearchFilters = {
	categoryIds: [],
	countryCode: null,
	languageCode: null,
	formatFamily: null,
	stock: "any",
};

/**
 * The columns Staff sort a search's rows by, clicking its header, in the order the results show
 * them: Title number, Title, the default, Format, Year, Certificate, Stars and Rentals.
 */
export const sortColumns = [
	"titleNumber",
	"title",
	"format",
	"year",
	"certificate",
	"stars",
	"rentals",
] as const;

export type SortColumn = (typeof sortColumns)[number];

/** The ways a column sorts: A to Z or lowest first, or Z to A or highest first. */
export const sortOrders = ["asc", "desc"] as const;

export type SortOrder = (typeof sortOrders)[number];

/** How a search's rows are sorted: by a column, either way. */
export type SearchSort = { column: SortColumn; order: SortOrder };

/** The rows in Title order, A to Z, until Staff choose another. */
export const defaultSort: SearchSort = { column: "title", order: "asc" };

/**
 * The way a column sorts when Staff first click its header: highest first for Year, Stars and
 * Rentals, so newest, best and most rented are each one click away, and A to Z or lowest first
 * for the rest.
 */
function firstClickOrder(column: SortColumn): SortOrder {
	return column === "year" || column === "stars" || column === "rentals"
		? "desc"
		: "asc";
}

/**
 * The sort after Staff click this column's header, as in Windows 95's Explorer: the column already
 * sorted reversed, or another sorted the way its first click sorts it.
 */
export function sortAfterClicking(
	sort: SearchSort,
	column: SortColumn,
): SearchSort {
	if (column === sort.column) {
		return { column, order: sort.order === "asc" ? "desc" : "asc" };
	}
	return { column, order: firstClickOrder(column) };
}

/** The ways Staff search the catalogue: for Titles, the default, or for People. */
export const searchModes = ["title", "person"] as const;

export type SearchMode = (typeof searchModes)[number];

/** What the Titles page searches for with nothing chosen: nothing, by Title. */
export const defaultCatalogueSearch: CatalogueSearch = {
	by: "title",
	words: "",
	personId: null,
	filters: noFilters,
	sort: defaultSort,
};

/**
 * What a search asks the catalogue for: Titles by words, or by the filters alone with words "", a
 * Person's Titles, each narrowed by the filters and sorted, or People by words.
 */
export type CatalogueQuery =
	| {
			searching: "titles";
			words: string;
			filters: SearchFilters;
			sort: SearchSort;
	  }
	| {
			searching: "personTitles";
			personId: number;
			filters: SearchFilters;
			sort: SearchSort;
	  }
	| { searching: "people"; words: string };

/**
 * What the search asks the catalogue for, or null for nothing, with nothing typed, no Person and no
 * filter chosen. With nothing typed, the filters list Titles, however Staff search.
 */
export function catalogueQuery(search: CatalogueSearch): CatalogueQuery | null {
	const { filters, sort } = search;
	if (search.personId !== null) {
		return {
			searching: "personTitles",
			personId: search.personId,
			filters,
			sort,
		};
	}
	if (search.words === "") {
		return hasFilters(filters)
			? { searching: "titles", words: "", filters, sort }
			: null;
	}
	return search.by === "person"
		? { searching: "people", words: search.words }
		: { searching: "titles", words: search.words, filters, sort };
}

/** Whether any filter is chosen. */
export function hasFilters(filters: SearchFilters): boolean {
	return (
		filters.categoryIds.length > 0 ||
		filters.countryCode !== null ||
		filters.languageCode !== null ||
		filters.formatFamily !== null ||
		filters.stock !== noFilters.stock
	);
}

/**
 * The search that lists the Titles the Person with this id is credited on, keeping the filters and
 * the sort of the search they were picked from, if any.
 */
export function personTitlesSearch(
	personId: number,
	{ filters, sort }: CatalogueSearch = defaultCatalogueSearch,
): CatalogueSearch {
	return { ...defaultCatalogueSearch, by: "person", personId, filters, sort };
}

/** The search that lists the Titles these filters keep, with nothing typed. */
export function filteredSearch(
	filters: Partial<SearchFilters>,
): CatalogueSearch {
	return {
		...defaultCatalogueSearch,
		filters: { ...noFilters, ...filters },
	};
}

/**
 * What a Titles page address's query parameters search for, read as nearly as they can be: the
 * first of any parameter that the search knows, the default for none, but Categories as the public
 * Browse page reads them, each once, the first 5, lowest first. A Person is read only when
 * searching by Person, and then the words aren't. With no order, a column sorts the way its first
 * click does. Any other parameter is ignored.
 */
export function catalogueSearchFrom(
	params: Record<string, unknown>,
): CatalogueSearch {
	const by =
		valuesOf(params.by)
			.map(parseSearchMode)
			.find((by) => by !== null) ?? defaultCatalogueSearch.by;
	const column =
		valuesOf(params.sort)
			.map(parseSortColumn)
			.find((column) => column !== null) ?? defaultSort.column;
	const personId =
		by === "person"
			? (valuesOf(params.person)
					.map(parsePersonId)
					.find((personId) => personId !== null) ??
				defaultCatalogueSearch.personId)
			: defaultCatalogueSearch.personId;
	return {
		by,
		words:
			personId === null
				? (valuesOf(params.q)
						.map((words) => words.trim())
						.find((words) => words !== "") ?? defaultCatalogueSearch.words)
				: defaultCatalogueSearch.words,
		personId,
		filters: {
			categoryIds: categoryIdsFrom(valuesOf(params.category)),
			countryCode: firstCodeOf(params.country),
			languageCode: firstCodeOf(params.language),
			formatFamily: firstCodeOf(params.format),
			stock:
				valuesOf(params.stock)
					.map(parseStock)
					.find((stock) => stock !== null) ?? noFilters.stock,
		},
		sort: {
			column,
			order:
				valuesOf(params.order)
					.map(parseSortOrder)
					.find((order) => order !== null) ?? firstClickOrder(column),
		},
	};
}

/** The way of searching the text names, as an address or a control gives it, or null if it names none. */
export function parseSearchMode(text: string): SearchMode | null {
	return searchModes.find((mode) => mode === text) ?? null;
}

/** The Stock the text names, as an address or a control gives it, or null if it names none. */
export function parseStock(text: string): Stock | null {
	return stocks.find((stock) => stock === text) ?? null;
}

/** The column the text names, as an address gives it, or null if it names none. */
function parseSortColumn(text: string): SortColumn | null {
	return sortColumns.find((column) => column === text) ?? null;
}

/** The way of sorting the text names, as an address gives it, or null if it names none. */
function parseSortOrder(text: string): SortOrder | null {
	return sortOrders.find((order) => order === text) ?? null;
}

/** The first of a parameter's values that isn't blank, as a code, or null for none. */
function firstCodeOf(param: unknown): string | null {
	return valuesOf(param).find((code) => code !== "") ?? null;
}

/**
 * The Titles page address's query parameters, in its canonical form: each left out when it's the
 * default, the sort's order when it's the way its column's first click sorts it.
 */
export type CatalogueSearchParams = {
	/** The way of searching. */
	by?: SearchMode;
	/** The words. */
	q?: string;
	/** The Person's id, as a number, so the router writes it unquoted. */
	person?: number;
	/** The Categories' ids, lowest first. */
	category?: number[];
	/** The Country's ISO code. */
	country?: string;
	/** The Language's code. */
	language?: string;
	/** The Format family's key. */
	format?: string;
	/** The Stock kept. */
	stock?: Stock;
	/** The column sorted by. */
	sort?: SortColumn;
	/** The way it's sorted, left out when it's the way its first click sorts it. */
	order?: SortOrder;
};

/** The query parameters of the search's canonical address. */
export function catalogueSearchParams(
	search: CatalogueSearch,
): CatalogueSearchParams {
	const params: CatalogueSearchParams = {};
	if (search.by !== defaultCatalogueSearch.by) {
		params.by = search.by;
	}
	if (search.words !== defaultCatalogueSearch.words) {
		params.q = search.words;
	}
	if (search.personId !== null) {
		params.person = search.personId;
	}
	const { filters } = search;
	if (filters.categoryIds.length > 0) {
		params.category = filters.categoryIds;
	}
	if (filters.countryCode !== null) {
		params.country = filters.countryCode;
	}
	if (filters.languageCode !== null) {
		params.language = filters.languageCode;
	}
	if (filters.formatFamily !== null) {
		params.format = filters.formatFamily;
	}
	if (filters.stock !== noFilters.stock) {
		params.stock = filters.stock;
	}
	const { sort } = search;
	if (sort.column !== defaultSort.column) {
		params.sort = sort.column;
	}
	if (sort.order !== firstClickOrder(sort.column)) {
		params.order = sort.order;
	}
	return params;
}

/**
 * A parameter's values as text: none, one, or several. The router reads each value as JSON when
 * it is some, so a Title number typed into the address arrives as a number, and its own addresses
 * quote text that would otherwise read as other JSON.
 */
function valuesOf(param: unknown): string[] {
	return (Array.isArray(param) ? param : [param]).flatMap((value) =>
		typeof value === "string"
			? [value]
			: typeof value === "number"
				? [String(value)]
				: [],
	);
}
