import { describe, expect, test } from "vitest";
import { chosenFrom, heldAs } from "./filterDropdown";

describe("what a filter's drop-down holds", () => {
	test("reads back Any as no choice", () => {
		expect(chosenFrom(heldAs(null))).toBeNull();
	});

	test.each([
		["a key", "IR"],
		["a key that is what Any is held as", "any"],
		["a key that looks held already", "key:IR"],
		["an empty key", ""],
	])("reads back %s as itself", (_, key) => {
		expect(chosenFrom(heldAs(key))).toBe(key);
	});

	test("holds no choice as Any, whatever its key", () => {
		expect(heldAs("any")).not.toBe(heldAs(null));
	});

	test('holds nothing as "", which Radix takes for nothing picked', () => {
		expect(heldAs(null)).not.toBe("");
		expect(heldAs("")).not.toBe("");
	});
});
