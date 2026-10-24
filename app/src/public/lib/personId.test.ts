import { describe, expect, test } from "vitest";
import { parsePersonId } from "./personId";

describe("a Person's id in a page's address", () => {
	test.each([
		["1", 1],
		["4321", 4321],
		["2147483647", 2_147_483_647],
	])("reads %j as %i", (text, personId) => {
		expect(parsePersonId(text)).toBe(personId);
	});

	test.each([
		"",
		"abc",
		"12abc",
		"0",
		"0123",
		"-12",
		"1.5",
		"1e3",
		"2147483648",
	])("can't read %j as one", (text) => {
		expect(parsePersonId(text)).toBeNull();
	});
});
