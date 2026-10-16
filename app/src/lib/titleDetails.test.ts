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
	test.each([
		["up", "THR", -1, ["THR", "NOIR", "BRIT"]],
		["down", "NOIR", 1, ["THR", "NOIR", "BRIT"]],
		["up from last", "BRIT", -1, ["NOIR", "BRIT", "THR"]],
	] as const)("%s swaps it with the one next to it", (_, code, by, moved) => {
		expect(movedCategory(["NOIR", "THR", "BRIT"], code, by)).toEqual(moved);
	});

	test.each([
		["the first up", "NOIR", -1],
		["the last down", "BRIT", 1],
	] as const)("leaves %s where it is", (_, code, by) => {
		expect(movedCategory(["NOIR", "THR", "BRIT"], code, by)).toEqual([
			"NOIR",
			"THR",
			"BRIT",
		]);
	});
});
