import { describe, expect, test } from "vitest";
import { alternativeSpellingsOnOneLine, parseYearMade } from "./titleDetails";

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

describe("alternative spellings on the Title form's one line", () => {
	test.each([
		[
			"one to a line",
			"latalante\nlatalant\natalant",
			"latalante, latalant, atalant",
		],
		[
			"Windows line breaks",
			"babette cole's\r\nprince sinders",
			"babette cole's, prince sinders",
		],
		[
			"blank lines and spaces around the breaks",
			"some dark side \n\n  darkside\n",
			"some dark side, darkside",
		],
		["a comma already at a break", "something, guy,\nfg", "something, guy, fg"],
	])("put %s on one line, a comma between", (_, imported, oneLine) => {
		expect(alternativeSpellingsOnOneLine(imported)).toBe(oneLine);
	});

	test("leave spellings already on one line as they are", () => {
		expect(alternativeSpellingsOnOneLine("13th, thirteenth flr")).toBe(
			"13th, thirteenth flr",
		);
	});
});
