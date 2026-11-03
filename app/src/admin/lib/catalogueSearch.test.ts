import { describe, expect, test } from "vitest";
import {
	type CatalogueSearch,
	catalogueQuery,
	catalogueSearchFrom,
	catalogueSearchParams,
	defaultCatalogueSearch,
} from "./catalogueSearch";

describe("reading the Titles page's address", () => {
	test("with no parameters, searches by Title for nothing", () => {
		expect(catalogueSearchFrom({})).toEqual({
			by: "title",
			words: "",
			personId: null,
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
		});
	});

	test("reads a Person's Titles without the words, as they don't narrow them", () => {
		expect(
			catalogueSearchFrom({ by: "person", q: "jason", person: 4321 }),
		).toEqual({ by: "person", words: "", personId: 4321 });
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
			}),
		).toEqual({ by: "person", q: "jason" });
	});

	test("leaves out what is the default", () => {
		expect(catalogueSearchParams(defaultCatalogueSearch)).toEqual({});
	});

	test("writes a Person's Titles", () => {
		expect(
			catalogueSearchParams({ by: "person", words: "", personId: 4321 }),
		).toEqual({ by: "person", person: 4321 });
	});

	test.each<[string, CatalogueSearch]>([
		["by Title", { ...defaultCatalogueSearch, words: "1984" }],
		["by Person", { by: "person", words: "jason", personId: null }],
		["a Person's Titles", { by: "person", words: "", personId: 4321 }],
	])("writes what reading it gives back, searching %s", (_, search) => {
		expect(catalogueSearchFrom(catalogueSearchParams(search))).toEqual(search);
	});
});

describe("what a search asks the catalogue for", () => {
	test.each<[string, CatalogueSearch, ReturnType<typeof catalogueQuery>]>([
		[
			"Titles, by the words typed",
			{ ...defaultCatalogueSearch, words: "third man" },
			{ searching: "titles", words: "third man" },
		],
		[
			"People, by the words typed when searching by Person",
			{ by: "person", words: "jason", personId: null },
			{ searching: "people", words: "jason" },
		],
		[
			"a Person's Titles",
			{ by: "person", words: "", personId: 4321 },
			{ searching: "personTitles", personId: 4321 },
		],
		["nothing, with nothing typed", defaultCatalogueSearch, null],
		[
			"nothing, with nothing typed when searching by Person",
			{ by: "person", words: "", personId: null },
			null,
		],
	])("is %s", (_, search, query) => {
		expect(catalogueQuery(search)).toEqual(query);
	});
});
