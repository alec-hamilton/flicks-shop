import { describe, expect, test } from "vitest";
import {
	type CatalogueSearch,
	type CatalogueSearchParams,
	catalogueQuery,
	catalogueSearchFrom,
	catalogueSearchParams,
	defaultCatalogueSearch,
	defaultSort,
	filteredSearch,
	noFilters,
	personTitlesSearch,
	type SearchFilters,
	type SearchSort,
	type SortColumn,
	type SortOrder,
	type Stock,
	sortAfterClicking,
} from "./catalogueSearch";

describe("reading the Titles page's address", () => {
	test("with no parameters, searches by Title for nothing", () => {
		expect(catalogueSearchFrom({})).toEqual({
			by: "title",
			words: "",
			personId: null,
			filters: noFilters,
			sort: defaultSort,
		});
	});

	test("reads the words typed", () => {
		expect(catalogueSearchFrom({ q: "third man" })).toEqual({
			...defaultCatalogueSearch,
			words: "third man",
		});
	});

	test("reads a search by Person for the words typed", () => {
		expect(catalogueSearchFrom({ by: "person", q: "jason" })).toEqual({
			by: "person",
			words: "jason",
			personId: null,
			filters: noFilters,
			sort: defaultSort,
		});
	});

	test.each<[string, Record<string, unknown>, string]>([
		["without the spaces around them", { q: "  third man " }, "third man"],
		["the first of several", { q: ["third man", "vertigo"] }, "third man"],
		["the first that isn't blank", { q: [" ", "vertigo"] }, "vertigo"],
		["of a Title number typed in, read as a number", { q: 21237 }, "21237"],
		["none for spaces", { q: "   " }, ""],
		["none for something that isn't words", { q: { words: "x" } }, ""],
	])("reads the words %s", (_, params, words) => {
		expect(catalogueSearchFrom(params)).toEqual({
			...defaultCatalogueSearch,
			words,
		});
	});

	test.each<[string, Record<string, unknown>]>([
		["a way of searching that isn't one", { by: "director", q: "jason" }],
		["one in capitals", { by: "PERSON", q: "jason" }],
		["something that isn't words", { by: { mode: "person" }, q: "jason" }],
	])("reads a search by Title for %s", (_, params) => {
		expect(catalogueSearchFrom(params)).toEqual({
			...defaultCatalogueSearch,
			words: "jason",
		});
	});

	test("reads the Person whose Titles a search by Person lists", () => {
		expect(catalogueSearchFrom({ by: "person", person: 4321 })).toEqual({
			by: "person",
			words: "",
			personId: 4321,
			filters: noFilters,
			sort: defaultSort,
		});
	});

	test("reads a Person's Titles without the words, as they don't narrow them", () => {
		expect(
			catalogueSearchFrom({ by: "person", q: "jason", person: 4321 }),
		).toEqual({
			by: "person",
			words: "",
			personId: 4321,
			filters: noFilters,
			sort: defaultSort,
		});
	});

	test("reads no Person when searching by Title", () => {
		expect(catalogueSearchFrom({ q: "jason", person: 4321 })).toEqual({
			...defaultCatalogueSearch,
			words: "jason",
		});
	});

	test.each<[string, Record<string, unknown>, number | null]>([
		["the first of several", { person: [4321, 1234] }, 4321],
		["the first that is one", { person: ["jason", 1234] }, 1234],
		["typed into the address as text", { person: "4321" }, 4321],
		["none for a number that isn't an id", { person: 0 }, null],
		["none for a fraction", { person: 1.5 }, null],
		["none for something that isn't one", { person: "jason" }, null],
	])("reads the Person %s", (_, params, personId) => {
		expect(catalogueSearchFrom({ by: "person", ...params })).toEqual({
			by: "person",
			words: "",
			personId,
			filters: noFilters,
			sort: defaultSort,
		});
	});

	test("reads the first way of searching that is one", () => {
		expect(catalogueSearchFrom({ by: ["director", "person"] })).toMatchObject({
			by: "person",
		});
	});

	test("ignores parameters it doesn't know", () => {
		expect(catalogueSearchFrom({ query: "third man", page: "2" })).toEqual(
			defaultCatalogueSearch,
		);
	});
});

describe("reading the filters from the Titles page's address", () => {
	test("with none, filters by nothing, keeping Titles in any Stock", () => {
		expect(catalogueSearchFrom({}).filters).toEqual({
			categoryIds: [],
			countryCode: null,
			languageCode: null,
			formatFamily: null,
			stock: "any",
		});
	});

	test("reads each filter", () => {
		expect(
			catalogueSearchFrom({
				category: [12, 7],
				country: "IR",
				language: "FAR",
				format: "vhs",
				stock: "onTheShelf",
			}).filters,
		).toEqual({
			categoryIds: [7, 12],
			countryCode: "IR",
			languageCode: "FAR",
			formatFamily: "vhs",
			stock: "onTheShelf",
		});
	});

	test("reads the filters with the words typed and the Person whose Titles are listed", () => {
		expect(catalogueSearchFrom({ q: "jason", country: "GB" })).toEqual({
			...defaultCatalogueSearch,
			words: "jason",
			filters: { ...noFilters, countryCode: "GB" },
		});
		expect(
			catalogueSearchFrom({ by: "person", person: 4321, format: "blu-ray" }),
		).toEqual({
			by: "person",
			words: "",
			personId: 4321,
			filters: { ...noFilters, formatFamily: "blu-ray" },
			sort: defaultSort,
		});
	});

	test.each<[string, Record<string, unknown>, number[]]>([
		["one typed into the address, read as a number", { category: 12 }, [12]],
		["one typed in as text", { category: "12" }, [12]],
		["one with leading zeros", { category: "012" }, [12]],
		["each once", { category: [12, 7, 12] }, [7, 12]],
		[
			"the first 5, lowest first",
			{ category: [9, 8, 7, 6, 5, 4, 3] },
			[5, 6, 7, 8, 9],
		],
		["those that are ids", { category: ["horror", 0, 1.5, -3, 12] }, [12]],
		["none for something that isn't one", { category: { id: 12 } }, []],
	])("reads the Categories: %s", (_, params, categoryIds) => {
		expect(catalogueSearchFrom(params).filters.categoryIds).toEqual(
			categoryIds,
		);
	});

	test.each<[string, Record<string, unknown>, string | null]>([
		["the first of several", { country: ["IR", "FR"] }, "IR"],
		["the first that isn't blank", { country: ["", "FR"] }, "FR"],
		["none for something that isn't one", { country: { code: "IR" } }, null],
	])("reads the Country: %s", (_, params, countryCode) => {
		expect(catalogueSearchFrom(params).filters.countryCode).toBe(countryCode);
	});

	test.each<[string, Record<string, unknown>, string | null]>([
		["the first of several", { language: ["FAR", "FRE"] }, "FAR"],
		["the first that isn't blank", { language: ["", "FRE"] }, "FRE"],
		["one typed in as a number", { language: 12 }, "12"],
	])("reads the Language: %s", (_, params, languageCode) => {
		expect(catalogueSearchFrom(params).filters.languageCode).toBe(languageCode);
	});

	test.each<[string, Record<string, unknown>, string | null]>([
		["the first of several", { format: ["vhs", "dvd"] }, "vhs"],
		["the first that isn't blank", { format: ["", "dvd"] }, "dvd"],
		["one typed in as a number", { format: 3 }, "3"],
	])("reads the Format family: %s", (_, params, formatFamily) => {
		expect(catalogueSearchFrom(params).filters.formatFamily).toBe(formatFamily);
	});

	test.each<[string, Record<string, unknown>, Stock]>([
		["In stock", { stock: "inStock" }, "inStock"],
		["On the shelf now", { stock: "onTheShelf" }, "onTheShelf"],
		["None in stock", { stock: "noneInStock" }, "noneInStock"],
		["Any", { stock: "any" }, "any"],
		["the first that is a choice", { stock: ["all", "inStock"] }, "inStock"],
		["Any for a choice that isn't one", { stock: "available" }, "any"],
		["Any for one in capitals", { stock: "INSTOCK" }, "any"],
		["Any for something that isn't one", { stock: { in: true } }, "any"],
	])("reads the Stock: %s", (_, params, stock) => {
		expect(catalogueSearchFrom(params).filters.stock).toBe(stock);
	});
});

describe("reading the sort from the Titles page's address", () => {
	test("with none, sorts by Title, A to Z", () => {
		expect(catalogueSearchFrom({}).sort).toEqual({
			column: "title",
			order: "asc",
		});
	});

	test.each<[string, SearchSort]>([
		["title", { column: "title", order: "asc" }],
		["titleNumber", { column: "titleNumber", order: "asc" }],
		["format", { column: "format", order: "asc" }],
		["year", { column: "year", order: "desc" }],
		["certificate", { column: "certificate", order: "asc" }],
		["stars", { column: "stars", order: "desc" }],
		["rentals", { column: "rentals", order: "desc" }],
	])("reads the column %s, sorted the way its first click sorts it", (column, sort) => {
		expect(catalogueSearchFrom({ sort: column }).sort).toEqual(sort);
	});

	test.each<[string, Record<string, unknown>, SearchSort]>([
		[
			"a column reversed",
			{ sort: "year", order: "asc" },
			{ column: "year", order: "asc" },
		],
		[
			"a column in the way its first click sorts it",
			{ sort: "stars", order: "desc" },
			{ column: "stars", order: "desc" },
		],
		["Title, Z to A", { order: "desc" }, { column: "title", order: "desc" }],
		[
			"the first column that is one",
			{ sort: ["popularity", "rentals"] },
			{ column: "rentals", order: "desc" },
		],
		[
			"the first order that is one",
			{ sort: "format", order: ["down", "desc"] },
			{ column: "format", order: "desc" },
		],
	])("reads %s", (_, params, sort) => {
		expect(catalogueSearchFrom(params).sort).toEqual(sort);
	});

	test.each<[string, Record<string, unknown>]>([
		["a column that isn't one", { sort: "popularity" }],
		["one in capitals", { sort: "YEAR" }],
		["something that isn't one", { sort: { column: "year" } }],
	])("sorts by Title, A to Z, for %s", (_, params) => {
		expect(catalogueSearchFrom(params).sort).toEqual(defaultSort);
	});

	test.each<[string, Record<string, unknown>]>([
		["an order that isn't one", { sort: "year", order: "up" }],
		["one in capitals", { sort: "year", order: "ASC" }],
		["something that isn't one", { sort: "year", order: { asc: true } }],
	])("sorts a column the way its first click does for %s", (_, params) => {
		expect(catalogueSearchFrom(params).sort).toEqual({
			column: "year",
			order: "desc",
		});
	});

	test("reads the sort with the words typed, the filters and the Person whose Titles are listed", () => {
		expect(
			catalogueSearchFrom({ q: "jason", country: "GB", sort: "stars" }),
		).toEqual({
			...defaultCatalogueSearch,
			words: "jason",
			filters: { ...noFilters, countryCode: "GB" },
			sort: { column: "stars", order: "desc" },
		});
		expect(
			catalogueSearchFrom({
				by: "person",
				person: 4321,
				sort: "year",
				order: "asc",
			}),
		).toEqual({
			...defaultCatalogueSearch,
			by: "person",
			personId: 4321,
			sort: { column: "year", order: "asc" },
		});
	});
});

describe("writing a search back to the address", () => {
	test("writes the words typed", () => {
		expect(
			catalogueSearchParams({ ...defaultCatalogueSearch, words: "third man" }),
		).toEqual({ q: "third man" });
	});

	test("writes a search by Person for the words typed", () => {
		expect(
			catalogueSearchParams({
				by: "person",
				words: "jason",
				personId: null,
				filters: noFilters,
				sort: defaultSort,
			}),
		).toEqual({ by: "person", q: "jason" });
	});

	test("leaves out what is the default", () => {
		expect(catalogueSearchParams(defaultCatalogueSearch)).toEqual({});
	});

	test("writes a Person's Titles", () => {
		expect(
			catalogueSearchParams({
				by: "person",
				words: "",
				personId: 4321,
				filters: noFilters,
				sort: defaultSort,
			}),
		).toEqual({ by: "person", person: 4321 });
	});

	test("writes each filter", () => {
		expect(
			catalogueSearchParams({
				...defaultCatalogueSearch,
				filters: {
					categoryIds: [7, 12],
					countryCode: "IR",
					languageCode: "FAR",
					formatFamily: "vhs",
					stock: "noneInStock",
				},
			}),
		).toEqual({
			category: [7, 12],
			country: "IR",
			language: "FAR",
			format: "vhs",
			stock: "noneInStock",
		});
	});

	test("leaves out each filter at its default", () => {
		expect(
			catalogueSearchParams({
				...defaultCatalogueSearch,
				words: "jason",
				filters: { ...noFilters, formatFamily: "blu-ray" },
			}),
		).toEqual({ q: "jason", format: "blu-ray" });
	});

	test.each<[string, SearchSort, CatalogueSearchParams]>([
		[
			"a column, sorted the way its first click sorts it",
			{ column: "year", order: "desc" },
			{ sort: "year" },
		],
		[
			"a column, reversed",
			{ column: "year", order: "asc" },
			{ sort: "year", order: "asc" },
		],
		[
			"another column, reversed",
			{ column: "format", order: "desc" },
			{ sort: "format", order: "desc" },
		],
		["Title, Z to A", { column: "title", order: "desc" }, { order: "desc" }],
		["nothing for Title, A to Z", defaultSort, {}],
	])("writes the sort: %s", (_, sort, params) => {
		expect(
			catalogueSearchParams({ ...defaultCatalogueSearch, words: "x", sort }),
		).toEqual({ q: "x", ...params });
	});

	test.each<[string, CatalogueSearch]>([
		["by Title", { ...defaultCatalogueSearch, words: "1984" }],
		[
			"by Title, filtered",
			{
				...defaultCatalogueSearch,
				words: "1984",
				filters: {
					categoryIds: [3, 12],
					countryCode: "GB",
					languageCode: "ENG",
					formatFamily: "dvd",
					stock: "inStock",
				},
			},
		],
		[
			"by filters alone",
			{
				...defaultCatalogueSearch,
				filters: { ...noFilters, countryCode: "IR", stock: "onTheShelf" },
			},
		],
		[
			"a Person's Titles, filtered",
			{
				by: "person",
				words: "",
				personId: 4321,
				filters: { ...noFilters, formatFamily: "blu-ray", stock: "onTheShelf" },
				sort: defaultSort,
			},
		],
		[
			"by Person",
			{
				by: "person",
				words: "jason",
				personId: null,
				filters: noFilters,
				sort: defaultSort,
			},
		],
		[
			"a Person's Titles",
			{
				by: "person",
				words: "",
				personId: 4321,
				filters: noFilters,
				sort: defaultSort,
			},
		],
		[
			"by Title, sorted",
			{
				...defaultCatalogueSearch,
				words: "1984",
				sort: { column: "certificate", order: "asc" },
			},
		],
		[
			"by Title, sorted in reverse",
			{
				...defaultCatalogueSearch,
				words: "1984",
				sort: { column: "rentals", order: "asc" },
			},
		],
		[
			"by Title, Z to A",
			{
				...defaultCatalogueSearch,
				words: "1984",
				sort: { column: "title", order: "desc" },
			},
		],
		[
			"a Person's Titles, filtered and sorted",
			{
				...defaultCatalogueSearch,
				by: "person",
				personId: 4321,
				filters: { ...noFilters, stock: "inStock" },
				sort: { column: "titleNumber", order: "desc" },
			},
		],
	])("writes what reading it gives back, searching %s", (_, search) => {
		expect(catalogueSearchFrom(catalogueSearchParams(search))).toEqual(search);
	});
});

describe("what a search asks the catalogue for", () => {
	const iranOnTheShelf: SearchFilters = {
		...noFilters,
		countryCode: "IR",
		stock: "onTheShelf",
	};
	const starsFirst: SearchSort = { column: "stars", order: "desc" };

	test.each<[string, CatalogueSearch, ReturnType<typeof catalogueQuery>]>([
		[
			"Titles, by the words typed",
			{ ...defaultCatalogueSearch, words: "third man" },
			{
				searching: "titles",
				words: "third man",
				filters: noFilters,
				sort: defaultSort,
			},
		],
		[
			"Titles, by the words typed and the filters",
			{
				...defaultCatalogueSearch,
				words: "third man",
				filters: iranOnTheShelf,
			},
			{
				searching: "titles",
				words: "third man",
				filters: iranOnTheShelf,
				sort: defaultSort,
			},
		],
		[
			"Titles, by the filters alone, with nothing typed",
			{ ...defaultCatalogueSearch, filters: iranOnTheShelf },
			{
				searching: "titles",
				words: "",
				filters: iranOnTheShelf,
				sort: defaultSort,
			},
		],
		[
			"Titles, by a filter of Stock alone",
			{
				...defaultCatalogueSearch,
				filters: { ...noFilters, stock: "noneInStock" },
			},
			{
				searching: "titles",
				words: "",
				filters: { ...noFilters, stock: "noneInStock" },
				sort: defaultSort,
			},
		],
		[
			"Titles, by the filters alone, with nothing typed when searching by Person",
			{
				by: "person",
				words: "",
				personId: null,
				filters: iranOnTheShelf,
				sort: defaultSort,
			},
			{
				searching: "titles",
				words: "",
				filters: iranOnTheShelf,
				sort: defaultSort,
			},
		],
		[
			"People, by the words typed when searching by Person",
			{
				by: "person",
				words: "jason",
				personId: null,
				filters: noFilters,
				sort: defaultSort,
			},
			{ searching: "people", words: "jason" },
		],
		[
			"People, by the words typed when searching by Person, whatever the filters",
			{
				by: "person",
				words: "jason",
				personId: null,
				filters: iranOnTheShelf,
				sort: defaultSort,
			},
			{ searching: "people", words: "jason" },
		],
		[
			"a Person's Titles",
			{
				by: "person",
				words: "",
				personId: 4321,
				filters: noFilters,
				sort: defaultSort,
			},
			{
				searching: "personTitles",
				personId: 4321,
				filters: noFilters,
				sort: defaultSort,
			},
		],
		[
			"a Person's Titles, by the filters",
			{
				by: "person",
				words: "",
				personId: 4321,
				filters: iranOnTheShelf,
				sort: defaultSort,
			},
			{
				searching: "personTitles",
				personId: 4321,
				filters: iranOnTheShelf,
				sort: defaultSort,
			},
		],
		[
			"Titles, by the words typed, sorted",
			{ ...defaultCatalogueSearch, words: "third man", sort: starsFirst },
			{
				searching: "titles",
				words: "third man",
				filters: noFilters,
				sort: starsFirst,
			},
		],
		[
			"Titles, by the filters alone, sorted",
			{
				...defaultCatalogueSearch,
				filters: iranOnTheShelf,
				sort: starsFirst,
			},
			{
				searching: "titles",
				words: "",
				filters: iranOnTheShelf,
				sort: starsFirst,
			},
		],
		[
			"a Person's Titles, sorted",
			{
				...defaultCatalogueSearch,
				by: "person",
				personId: 4321,
				sort: starsFirst,
			},
			{
				searching: "personTitles",
				personId: 4321,
				filters: noFilters,
				sort: starsFirst,
			},
		],
		["nothing, with nothing typed", defaultCatalogueSearch, null],
		[
			"nothing, with nothing typed when searching by Person",
			{
				by: "person",
				words: "",
				personId: null,
				filters: noFilters,
				sort: defaultSort,
			},
			null,
		],
	])("is %s", (_, search, query) => {
		expect(catalogueQuery(search)).toEqual(query);
	});
});

describe("the search a Person's Titles link to", () => {
	test("lists their Titles, unfiltered, in Title order", () => {
		expect(personTitlesSearch(4321)).toEqual({
			by: "person",
			words: "",
			personId: 4321,
			filters: noFilters,
			sort: defaultSort,
		});
	});

	test("keeps the filters and the sort of the search it was picked from", () => {
		expect(
			personTitlesSearch(4321, {
				...defaultCatalogueSearch,
				by: "person",
				words: "jason",
				filters: { ...noFilters, formatFamily: "blu-ray" },
				sort: { column: "year", order: "desc" },
			}),
		).toEqual({
			by: "person",
			words: "",
			personId: 4321,
			filters: { ...noFilters, formatFamily: "blu-ray" },
			sort: { column: "year", order: "desc" },
		});
	});
});

describe("the search a Category, Country or Language links to", () => {
	test("is filtered by it alone, with nothing typed", () => {
		expect(filteredSearch({ categoryIds: [12] })).toEqual({
			...defaultCatalogueSearch,
			filters: { ...noFilters, categoryIds: [12] },
		});
		expect(filteredSearch({ countryCode: "IR" })).toEqual({
			...defaultCatalogueSearch,
			filters: { ...noFilters, countryCode: "IR" },
		});
	});
});

describe("clicking a column header", () => {
	test.each<[string, SearchSort, SearchSort]>([
		[
			"Title, A to Z",
			{ column: "title", order: "asc" },
			{ column: "title", order: "desc" },
		],
		[
			"Title, Z to A",
			{ column: "title", order: "desc" },
			{ column: "title", order: "asc" },
		],
		[
			"Year, highest first",
			{ column: "year", order: "desc" },
			{ column: "year", order: "asc" },
		],
		[
			"Year, lowest first",
			{ column: "year", order: "asc" },
			{ column: "year", order: "desc" },
		],
	])("reverses the column already sorted: %s", (_, sort, clicked) => {
		expect(sortAfterClicking(sort, sort.column)).toEqual(clicked);
	});

	test.each<[SortColumn, SortOrder]>([
		["year", "desc"],
		["stars", "desc"],
		["rentals", "desc"],
		["titleNumber", "asc"],
		["format", "asc"],
		["certificate", "asc"],
	])("sorts by another column, %s, highest first for Year, Stars and Rentals and A to Z or lowest first for the rest", (column, order) => {
		expect(sortAfterClicking(defaultSort, column)).toEqual({ column, order });
		expect(
			sortAfterClicking({ column: "title", order: "desc" }, column),
		).toEqual({ column, order });
	});

	test("sorts by Title, A to Z, from another column, whichever way that one sorts", () => {
		expect(
			sortAfterClicking({ column: "stars", order: "desc" }, "title"),
		).toEqual({ column: "title", order: "asc" });
		expect(
			sortAfterClicking({ column: "stars", order: "asc" }, "title"),
		).toEqual({ column: "title", order: "asc" });
	});
});
