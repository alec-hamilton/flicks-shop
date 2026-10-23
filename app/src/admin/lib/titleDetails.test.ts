import { describe, expect, test } from "vitest";
import { parseYearMade } from "./titleDetails";

describe("the year made typed on the Title form", () => {
	test.each([
		["1949", 1949],
		[" 1949 ", 1949],
		["1880", 1880],
		["2100", 2100],
	])("%s is that year", (typed, year) => {
		expect(parseYearMade(typed)).toBe(year);
	});

	test.each([[""], ["  "]])("left blank (%j) is none", (typed) => {
		expect(parseYearMade(typed)).toBeNull();
	});

	test.each([
		["49"],
		["1879"],
		["2101"],
		["1949.5"],
		["c. 1949"],
		["19 49"],
	])("%s isn't a year a Title was made", (typed) => {
		expect(parseYearMade(typed)).toBeUndefined();
	});
});
