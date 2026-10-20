import { describe, expect, test } from "vitest";
import {
	addCopiesButtonText,
	copiesInListOrder,
	copyStateCodeNamed,
	termsKind,
} from "./titleReleases";

describe("which usual terms a Release rents on", () => {
	test("£4 for 3 days, then £2 a day, are new-Title terms", () => {
		expect(
			termsKind({
				rentalPricePence: 400,
				loanPeriodDays: 3,
				overdueRatePence: 200,
			}),
		).toBe("newTitle");
	});

	test("£3 for 7 days, then £1 a day, are back-catalogue terms", () => {
		expect(
			termsKind({
				rentalPricePence: 300,
				loanPeriodDays: 7,
				overdueRatePence: 100,
			}),
		).toBe("backCatalogue");
	});

	test.each([
		[{ rentalPricePence: 350, loanPeriodDays: 7, overdueRatePence: 100 }],
		[{ rentalPricePence: 300, loanPeriodDays: 3, overdueRatePence: 100 }],
		[{ rentalPricePence: 400, loanPeriodDays: 3, overdueRatePence: 100 }],
	])("terms of its own, such as %j, are neither", (terms) => {
		expect(termsKind(terms)).toBeNull();
	});
});

describe("the code of a Copy state as Staff read it", () => {
	test.each([
		["In stock", "in_stock"],
		["Damaged", "damaged"],
		["Missing", "missing"],
		["Stolen", "stolen"],
		["Retired", "retired"],
	])("is %j's", (description, code) => {
		expect(copyStateCodeNamed(description)).toBe(code);
	});

	test.each(["Lent out", "retired", ""])("is none for %j", (description) => {
		expect(copyStateCodeNamed(description)).toBeNull();
	});
});

describe("a Release's Copies as its Title's page lists them", () => {
	test("keep their order, with Retired ones last", () => {
		const copies = [
			{ copyLabel: "1532-A", copyState: "Retired" },
			{ copyLabel: "1532-B", copyState: "In stock" },
			{ copyLabel: "1532-C", copyState: "Retired" },
			{ copyLabel: "1532-D", copyState: "Missing" },
		];
		expect(copiesInListOrder(copies).map((copy) => copy.copyLabel)).toEqual([
			"1532-B",
			"1532-D",
			"1532-A",
			"1532-C",
		]);
	});
});

describe("the button adding Copies", () => {
	test.each([
		["3", "Add 3 Copies"],
		[" 12 ", "Add 12 Copies"],
		["1", "Add 1 Copy"],
		["", "Add Copies"],
		["two", "Add Copies"],
		["2.5", "Add Copies"],
	])("for %j says %j", (typed, text) => {
		expect(addCopiesButtonText(typed)).toBe(text);
	});
});
