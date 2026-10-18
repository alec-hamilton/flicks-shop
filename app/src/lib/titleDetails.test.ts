import { describe, expect, test } from "vitest";
import { movedCategory, parseYearMade } from "./titleDetails";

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

describe("moving a Category on the Title form", () => {
	/** Film noir (12), Thriller (7) and British (30), in that order. */
	const categoryIds = [12, 7, 30];

	test.each([
		["up", 7, -1, [7, 12, 30]],
		["down", 12, 1, [7, 12, 30]],
		["up from last", 30, -1, [12, 30, 7]],
	] as const)("%s swaps it with the one next to it", (_, id, by, moved) => {
		expect(movedCategory(categoryIds, id, by)).toEqual(moved);
	});

	test.each([
		["the first up", 12, -1],
		["the last down", 30, 1],
	] as const)("leaves %s where it is", (_, id, by) => {
		expect(movedCategory(categoryIds, id, by)).toEqual([12, 7, 30]);
	});
});
