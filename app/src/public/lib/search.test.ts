import { describe, expect, test } from "vitest";
import { parseSearch, stringifySearch } from "./search";

describe("reading a query string", () => {
	test("reads each parameter as text, and a repeated one as all its values in order", () => {
		expect(parseSearch("?category=7&category=3&page=2&language=ENG")).toEqual({
			category: ["7", "3"],
			page: "2",
			language: "ENG",
		});
	});
});

describe("writing a query string", () => {
	test("writes each parameter in the order given, a repeated one once for each value, and leaves out one with no value", () => {
		expect(
			stringifySearch({
				category: ["3", "7"],
				language: undefined,
				sort: "year_asc",
				page: "2",
			}),
		).toBe("?category=3&category=7&sort=year_asc&page=2");
	});

	test("writes nothing, not even the ?, for no parameters", () => {
		expect(stringifySearch({ category: [], language: undefined })).toBe("");
	});

	test("gives back what it read", () => {
		const searchStr = "?category=3&category=7&language=ENG&sort=year_asc";

		expect(stringifySearch(parseSearch(searchStr))).toBe(searchStr);
	});
});
