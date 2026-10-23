import { describe, expect, test } from "vitest";
import { parseCopyCount, parseScreenRatio } from "./copyDetails";

describe("the number of Copies typed", () => {
	test.each([
		["3", 3],
		[" 12 ", 12],
		["0", 0],
	])("reads %j as %i", (typed, count) => {
		expect(parseCopyCount(typed)).toBe(count);
	});

	test.each([
		"",
		"two",
		"2.5",
		"-1",
	])("isn't a number of Copies in %j", (typed) => {
		expect(parseCopyCount(typed)).toBeNull();
	});
});

describe("the screen ratio typed", () => {
	test("is the ratio, without spaces at either end", () => {
		expect(parseScreenRatio(" 1.85 ")).toBe("1.85");
	});

	test.each(["", "   "])("is none in %j", (typed) => {
		expect(parseScreenRatio(typed)).toBeNull();
	});
});
