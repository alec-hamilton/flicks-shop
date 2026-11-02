import { describe, expect, test } from "vitest";
import {
	catalogueSearchFrom,
	catalogueSearchParams,
	defaultCatalogueSearch,
} from "./catalogueSearch";

describe("reading the Titles page's address", () => {
	test("with no parameters, searches for nothing", () => {
		expect(catalogueSearchFrom({})).toEqual({ words: "" });
	});

	test("reads the words typed", () => {
		expect(catalogueSearchFrom({ q: "third man" })).toEqual({
			words: "third man",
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
		expect(catalogueSearchFrom(params)).toEqual({ words });
	});

	test("ignores parameters it doesn't know", () => {
		expect(catalogueSearchFrom({ query: "third man", page: "2" })).toEqual(
			defaultCatalogueSearch,
		);
	});
});

describe("writing a search back to the address", () => {
	test("writes the words typed", () => {
		expect(catalogueSearchParams({ words: "third man" })).toEqual({
			q: "third man",
		});
	});

	test("leaves out what is the default", () => {
		expect(catalogueSearchParams(defaultCatalogueSearch)).toEqual({});
	});

	test("writes what reading it gives back", () => {
		const search = { words: "1984" };
		expect(catalogueSearchFrom(catalogueSearchParams(search))).toEqual(search);
	});
});
