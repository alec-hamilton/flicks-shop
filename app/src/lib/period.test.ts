import { describe, expect, test } from "vitest";
import {
	addressOf,
	periodAfter,
	periodBefore,
	periodFromAddress,
	periodsAbove,
	periodsIn,
} from "./period";

describe("the periods in a period", () => {
	test("are a year's months, in order", () => {
		expect(periodsIn("2026")).toEqual([
			"2026-01",
			"2026-02",
			"2026-03",
			"2026-04",
			"2026-05",
			"2026-06",
			"2026-07",
			"2026-08",
			"2026-09",
			"2026-10",
			"2026-11",
			"2026-12",
		]);
	});

	test("are a month's days, in order, to the 30th or 31st", () => {
		expect(periodsIn("2026-09")).toHaveLength(30);
		expect(periodsIn("2026-10").slice(-2)).toEqual([
			"2026-10-30",
			"2026-10-31",
		]);
	});

	test("are February's 28 days, or 29 in a leap year", () => {
		expect(periodsIn("2026-02").at(-1)).toBe("2026-02-28");
		expect(periodsIn("2028-02").at(-1)).toBe("2028-02-29");
		// Divisible by 100 but not 400: not a leap year.
		expect(periodsIn("2100-02").at(-1)).toBe("2100-02-28");
		expect(periodsIn("2000-02").at(-1)).toBe("2000-02-29");
	});

	test("are none for a day", () => {
		expect(periodsIn("2026-10-23")).toEqual([]);
	});
});

describe("the period before or after a period", () => {
	test("is the day before or after, across the end of a month or a year", () => {
		expect(periodBefore("2026-10-23")).toBe("2026-10-22");
		expect(periodAfter("2026-10-31")).toBe("2026-11-01");
		expect(periodBefore("2027-01-01")).toBe("2026-12-31");
		expect(periodAfter("2026-12-31")).toBe("2027-01-01");
	});

	test("is the 29th of February before 1 March in a leap year, and the 28th otherwise", () => {
		expect(periodBefore("2028-03-01")).toBe("2028-02-29");
		expect(periodBefore("2026-03-01")).toBe("2026-02-28");
	});

	test("is the month before or after, across the end of a year", () => {
		expect(periodBefore("2026-10")).toBe("2026-09");
		expect(periodAfter("2026-10")).toBe("2026-11");
		expect(periodBefore("2026-01")).toBe("2025-12");
		expect(periodAfter("2026-12")).toBe("2027-01");
	});

	test("is the year before or after", () => {
		expect(periodBefore("2026")).toBe("2025");
		expect(periodAfter("2026")).toBe("2027");
	});
});

describe("a period in a page's address", () => {
	test("is a year, a month or a day, read from its parts", () => {
		expect(periodFromAddress({ year: "2026" })).toBe("2026");
		expect(periodFromAddress({ year: "2026", month: "10" })).toBe("2026-10");
		expect(periodFromAddress({ year: "2026", month: "10", day: "23" })).toBe(
			"2026-10-23",
		);
	});

	test("is the 29th of February only in a leap year", () => {
		expect(periodFromAddress({ year: "2028", month: "02", day: "29" })).toBe(
			"2028-02-29",
		);
		expect(
			periodFromAddress({ year: "2026", month: "02", day: "29" }),
		).toBeNull();
	});

	test("isn't one for a month or a day that doesn't exist", () => {
		expect(periodFromAddress({ year: "2026", month: "13" })).toBeNull();
		expect(periodFromAddress({ year: "2026", month: "00" })).toBeNull();
		expect(
			periodFromAddress({ year: "2026", month: "09", day: "31" }),
		).toBeNull();
		expect(
			periodFromAddress({ year: "2026", month: "10", day: "00" }),
		).toBeNull();
	});

	test("isn't one unless the year has four digits and the month and day two", () => {
		expect(periodFromAddress({ year: "26" })).toBeNull();
		expect(periodFromAddress({ year: "0999" })).toBeNull();
		expect(periodFromAddress({ year: "2026", month: "1" })).toBeNull();
		expect(
			periodFromAddress({ year: "2026", month: "10", day: "3" }),
		).toBeNull();
		expect(periodFromAddress({ year: "today" })).toBeNull();
		expect(periodFromAddress({ year: "2026", month: "10x" })).toBeNull();
	});

	test("isn't one with a day but no month", () => {
		expect(periodFromAddress({ year: "2026", day: "23" })).toBeNull();
	});

	test("is written as its year, month and day, which read back as the period", () => {
		expect(addressOf("2026")).toEqual({ year: "2026" });
		expect(addressOf("2026-10")).toEqual({ year: "2026", month: "10" });
		expect(addressOf("2026-10-23")).toEqual({
			year: "2026",
			month: "10",
			day: "23",
		});
		for (const period of ["2026", "2026-10", "2026-10-23"]) {
			expect(periodFromAddress(addressOf(period))).toBe(period);
		}
	});
});

describe("the periods above a period", () => {
	test("are a day's year and month, a month's year, and none for a year, biggest first", () => {
		expect(periodsAbove("2026-10-23")).toEqual(["2026", "2026-10"]);
		expect(periodsAbove("2026-10")).toEqual(["2026"]);
		expect(periodsAbove("2026")).toEqual([]);
	});
});
