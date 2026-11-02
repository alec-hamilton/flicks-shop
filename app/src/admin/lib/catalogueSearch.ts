/**
 * What Staff search the catalogue for on the Titles page, which its address holds, so a reload, a
 * bookmark and Back from a Title's page bring back the same results.
 */
export type CatalogueSearch = {
	/** A Title number, or words of a Title's name or keywords, as typed but trimmed: "" for none. */
	words: string;
};

/** What the Titles page searches for with nothing chosen: nothing. */
export const defaultCatalogueSearch: CatalogueSearch = { words: "" };

/**
 * What a Titles page address's query parameters search for, read as nearly as they can be: the
 * first of any parameter that the search knows, the default for none. Any other parameter is
 * ignored.
 */
export function catalogueSearchFrom(
	params: Record<string, unknown>,
): CatalogueSearch {
	return {
		words:
			valuesOf(params.q)
				.map((words) => words.trim())
				.find((words) => words !== "") ?? defaultCatalogueSearch.words,
	};
}

/**
 * The Titles page address's query parameters, in its canonical form: each left out when it's the
 * default.
 */
export type CatalogueSearchParams = {
	/** The words. */
	q?: string;
};

/** The query parameters of the search's canonical address. */
export function catalogueSearchParams(
	search: CatalogueSearch,
): CatalogueSearchParams {
	const params: CatalogueSearchParams = {};
	if (search.words !== defaultCatalogueSearch.words) {
		params.q = search.words;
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
