import { describe, expect, test } from "vitest";
import { copyLabelTyped } from "./copyLabel";

describe("a Copy label typed", () => {
	test.each([
		["1234-XA", "1234-XA"],
		["1234-xa", "1234-XA"],
		["1234xa", "1234-XA"],
		[" 1234XA ", "1234-XA"],
		["3597xxa", "3597-XXA"],
		["1866b", "1866-B"],
	])("reads %j as %s", (typed, label) => {
		expect(copyLabelTyped(typed)).toBe(label);
	});

	test.each([
		["xa", "XA"],
		["1234", "1234"],
		["1234-", "1234-"],
	])("adds no hyphen to %j, which has no letters after a Title number", (typed, label) => {
		expect(copyLabelTyped(typed)).toBe(label);
	});
});
