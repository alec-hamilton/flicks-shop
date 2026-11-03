import { parsePersonId } from "#/shared/personId";

/**
 * What Staff search the catalogue for on the Titles page, which its address holds, so a reload, a
 * bookmark and Back from a Title's page bring back the same results.
 */
export type CatalogueSearch = {
	/** Whether Staff search for Titles or for People. */
	by: SearchMode;
	/**
	 * A Title number, or words of a Title's name or keywords, or of a Person's names when searching
	 * by Person, as typed but trimmed: "" for none.
	 */
	words: string;
	/**
	 * The Person whose Titles are listed, by id, or null for none. Only a search by Person lists a
	 * Person's Titles, and then with no words, which don't narrow them.
	 */
	personId: number | null;
};

/** The ways Staff search the catalogue: for Titles, the default, or for People. */
export const searchModes = ["title", "person"] as const;

export type SearchMode = (typeof searchModes)[number];

/** What the Titles page searches for with nothing chosen: nothing, by Title. */
export const defaultCatalogueSearch: CatalogueSearch = {
	by: "title",
	words: "",
	personId: null,
};

/** What a search asks the catalogue for: Titles by words, a Person's Titles, or People by words. */
export type CatalogueQuery =
	| { searching: "titles"; words: string }
	| { searching: "personTitles"; personId: number }
	| { searching: "people"; words: string };

/** What the search asks the catalogue for, or null for nothing, with nothing typed and no Person. */
export function catalogueQuery(search: CatalogueSearch): CatalogueQuery | null {
	if (search.personId !== null) {
		return { searching: "personTitles", personId: search.personId };
	}
	if (search.words === "") {
		return null;
	}
	return search.by === "person"
		? { searching: "people", words: search.words }
		: { searching: "titles", words: search.words };
}

/** The search that lists the Titles the Person with this id is credited on. */
export function personTitlesSearch(personId: number): CatalogueSearch {
	return { ...defaultCatalogueSearch, by: "person", personId };
}

/**
 * What a Titles page address's query parameters search for, read as nearly as they can be: the
 * first of any parameter that the search knows, the default for none. A Person is read only when
 * searching by Person, and then the words aren't. Any other parameter is ignored.
 */
export function catalogueSearchFrom(
	params: Record<string, unknown>,
): CatalogueSearch {
	const by =
		valuesOf(params.by)
			.map(parseSearchMode)
			.find((by) => by !== null) ?? defaultCatalogueSearch.by;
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
	};
}

/** The way of searching the text names, as an address or a control gives it, or null if it names none. */
export function parseSearchMode(text: string): SearchMode | null {
	return searchModes.find((mode) => mode === text) ?? null;
}

/**
 * The Titles page address's query parameters, in its canonical form: each left out when it's the
 * default.
 */
export type CatalogueSearchParams = {
	/** The way of searching. */
	by?: SearchMode;
	/** The words. */
	q?: string;
	/** The Person's id, as a number, so the router writes it unquoted. */
	person?: number;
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
