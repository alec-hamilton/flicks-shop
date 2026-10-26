import { describe, expect, test } from "vitest";
import { nameMatch, startsSearch, toggled } from "./multiSelect";

describe("picking a choice", () => {
	test("adds it at the end", () => {
		expect(toggled([3, 1], 2)).toEqual([3, 1, 2]);
	});

	test("removes it when it's picked already", () => {
		expect(toggled([3, 1, 2], 1)).toEqual([3, 2]);
	});

	test("adds nothing when as many as allowed are picked", () => {
		expect(toggled([3, 1], 2, 2)).toEqual([3, 1]);
	});

	test("removes one when as many as allowed are picked", () => {
		expect(toggled([3, 1], 3, 2)).toEqual([1]);
	});

	test("adds one when fewer than allowed are picked", () => {
		expect(toggled([3], 2, 2)).toEqual([3, 2]);
	});
});

describe("a key pressed on the box", () => {
	test.each(["a", "Z", "7", "é", "-"])("starts a search with %j", (key) => {
		expect(
			startsSearch({ key, ctrlKey: false, metaKey: false, altKey: false }),
		).toBe(true);
	});

	test.each([
		" ",
		"Enter",
		"ArrowDown",
		"Backspace",
		"Tab",
		"Escape",
	])("doesn't start a search with %j", (key) => {
		expect(
			startsSearch({ key, ctrlKey: false, metaKey: false, altKey: false }),
		).toBe(false);
	});

	test.each([
		{ ctrlKey: true, metaKey: false, altKey: false },
		{ ctrlKey: false, metaKey: true, altKey: false },
		{ ctrlKey: false, metaKey: false, altKey: true },
	])("doesn't start a search held with %j", (modifiers) => {
		expect(startsSearch({ key: "a", ...modifiers })).toBe(false);
	});
});

describe("how well a choice's name matches what's typed", () => {
	test.each([
		["Horror", "hor", 1],
		["Film Noir", "noir", 0.75],
		["Science Fiction", "fic", 0.75],
		["Horror", "rro", 0.5],
		["Horror", "comedy", 0],
		["Père Ubu", "pere", 1],
		["Horror", "  HOR ", 1],
		["Horror", "", 1],
	])("%j matches %j at %d", (name, search, match) => {
		expect(nameMatch(name, search, [name])).toBe(match);
	});
});
