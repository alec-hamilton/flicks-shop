import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import { takings } from "./takings";

/** A payment's Balance entry fields, taken at a moment given as an ISO 8601 string. */
const paidAt = (at: string) =>
	({ kind: "payment", occurred_at: new Date(at) }) as const;

describe("a day's Takings", () => {
	test("lists each payment taken that day, newest first, with its time in Bristol, Member, amount and note, and totals them, a refund taking away", async () => {
		const shop = await testShop();
		const member = await shop.member({
			member_number: 4411,
			forenames: "Alex",
			surname: "Madeupson",
		});
		const someoneElse = await shop.member({
			member_number: 4410,
			forenames: null,
			surname: null,
		});
		await shop.balanceEntry(member, 2_000, paidAt("2026-10-14T10:15:00+01:00"));
		await shop.balanceEntry(someoneElse, 500, {
			...paidAt("2026-10-14T16:40:00+01:00"),
			note: "Online top-up",
		});
		await shop.balanceEntry(member, -300, paidAt("2026-10-14T17:05:00+01:00"));

		const day = await shop.call(() =>
			takings({ data: { period: "2026-10-14" } }),
		);

		expect(day).toMatchObject({
			kind: "day",
			period: "2026-10-14",
			totalPence: 2_200,
			payments: [
				{
					time: "17:05",
					member: {
						memberNumber: 4411,
						forenames: "Alex",
						surname: "Madeupson",
					},
					amountPence: -300,
					note: null,
				},
				{
					time: "16:40",
					member: { memberNumber: 4410, forenames: null, surname: null },
					amountPence: 500,
					note: "Online top-up",
				},
				{
					time: "10:15",
					member: {
						memberNumber: 4411,
						forenames: "Alex",
						surname: "Madeupson",
					},
					amountPence: 2_000,
					note: null,
				},
			],
		});
	});

	test("counts only payments: charges, adjustments and opening entries change Balances but take no money", async () => {
		const shop = await testShop();
		const member = await shop.member();
		const rental = await shop.rental(member, await shop.copy());
		const thatDay = { occurred_at: new Date("2026-10-14T12:00:00+01:00") };
		await shop.balanceEntry(member, -1_500, { ...thatDay, kind: "opening" });
		await shop.balanceEntry(member, -300, {
			...thatDay,
			kind: "charge",
			rental_id: rental.id,
		});
		await shop.balanceEntry(member, 500, {
			...thatDay,
			kind: "adjustment",
			note: "Goodwill credit",
		});
		await shop.balanceEntry(member, 1_000, { ...thatDay, kind: "payment" });

		const day = await shop.call(() =>
			takings({ data: { period: "2026-10-14" } }),
		);

		expect(day).toMatchObject({
			totalPence: 1_000,
			payments: [{ amountPence: 1_000 }],
		});
	});

	test("is a day in Bristol, so a payment just after midnight there counts on that day, though it's the day before in UTC", async () => {
		const shop = await testShop();
		const member = await shop.member();
		await shop.balanceEntry(
			member,
			700,
			// Ten past midnight on 14 October in Bristol, on summer time.
			paidAt("2026-10-13T23:10:00Z"),
		);
		await shop.balanceEntry(
			member,
			900,
			// Ten to midnight on 14 October in Bristol.
			paidAt("2026-10-14T22:50:00Z"),
		);

		const day = await shop.call(() =>
			takings({ data: { period: "2026-10-14" } }),
		);

		expect(day).toMatchObject({
			totalPence: 1_600,
			payments: [{ time: "23:50" }, { time: "00:10" }],
		});
	});
});

describe("Takings with no period given", () => {
	test("are today's", async () => {
		const shop = await testShop();
		const member = await shop.member();
		await shop.balanceEntry(member, 800, paidAt("2026-10-15T11:00:00+01:00"));

		// Today is Thursday 15 October.
		const today = await shop.call(() => takings({ data: { period: null } }));

		expect(today).toMatchObject({
			kind: "day",
			period: "2026-10-15",
			totalPence: 800,
		});
	});
});

describe("Takings in the future", () => {
	test("aren't there, for a day, a month or a year after today", async () => {
		const shop = await testShop();

		// Today is Thursday 15 October 2026.
		for (const period of ["2026-10-16", "2026-11", "2027"]) {
			expect(
				await shop.call(() => takings({ data: { period } })),
				period,
			).toBeNull();
		}
	});
});

describe("a period that isn't one", () => {
	test("is refused, as a day that doesn't exist or anything but a year, a month or a day", async () => {
		const shop = await testShop();

		for (const period of ["2026-02-30", "2026-13", "26", "yesterday"]) {
			await expect(
				shop.call(() => takings({ data: { period } })),
				period,
			).rejects.toThrow();
		}
	});
});

describe("moving between periods", () => {
	test("goes on to the next day, month or year, as far as the one holding today", async () => {
		const shop = await testShop();
		const next = async (period: string) =>
			(await shop.call(() => takings({ data: { period } })))?.next;

		// Today is Thursday 15 October 2026.
		expect(await next("2026-10-14")).toBe("2026-10-15");
		expect(await next("2026-10-15")).toBeNull();
		expect(await next("2026-09")).toBe("2026-10");
		expect(await next("2026-10")).toBeNull();
		expect(await next("2025")).toBe("2026");
		expect(await next("2026")).toBeNull();
	});

	test("goes back to the day, month or year before, as far as the start of the year holding the first payment, whatever Balance entries came before it", async () => {
		const shop = await testShop();
		const member = await shop.member();
		await shop.balanceEntry(member, -1_000, {
			kind: "opening",
			occurred_at: new Date("2024-06-01T12:00:00Z"),
		});
		await shop.balanceEntry(member, 500, paidAt("2025-11-20T12:00:00Z"));
		const previous = async (period: string) =>
			(await shop.call(() => takings({ data: { period } })))?.previous;

		// Its days and months before the first payment show £0, as a month or a year lists them.
		expect(await previous("2025-11-20")).toBe("2025-11-19");
		expect(await previous("2025-01-02")).toBe("2025-01-01");
		expect(await previous("2025-01-01")).toBeNull();
		expect(await previous("2025-11")).toBe("2025-10");
		expect(await previous("2025-01")).toBeNull();
		expect(await previous("2026")).toBe("2025");
		expect(await previous("2025")).toBeNull();
	});

	test("goes back as far as the start of this year until a payment is taken", async () => {
		const shop = await testShop();
		const previous = async (period: string | null) =>
			(await shop.call(() => takings({ data: { period } })))?.previous;

		// Today is Thursday 15 October 2026.
		expect(await previous(null)).toBe("2026-10-14");
		expect(await previous("2026-01-01")).toBeNull();
		expect(await previous("2026-10")).toBe("2026-09");
		expect(await previous("2026-01")).toBeNull();
		expect(await previous("2026")).toBeNull();
	});
});

describe("a month's Takings", () => {
	test("lists each day of a past month, in order, with what was taken on it, £0 for a day with nothing, and totals the month", async () => {
		const shop = await testShop();
		const member = await shop.member();
		await shop.balanceEntry(member, 1_000, paidAt("2026-09-01T10:00:00+01:00"));
		await shop.balanceEntry(member, 250, paidAt("2026-09-01T15:00:00+01:00"));
		await shop.balanceEntry(member, -250, paidAt("2026-09-03T11:00:00+01:00"));
		await shop.balanceEntry(member, 4_000, paidAt("2026-09-30T17:30:00+01:00"));
		// Either side of September.
		await shop.balanceEntry(member, 9_900, paidAt("2026-08-31T17:30:00+01:00"));
		await shop.balanceEntry(member, 9_900, paidAt("2026-10-01T10:00:00+01:00"));

		const month = await shop.call(() =>
			takings({ data: { period: "2026-09" } }),
		);

		expect(month).toMatchObject({
			kind: "month",
			period: "2026-09",
			totalPence: 5_000,
			periods: [
				{ period: "2026-09-01", totalPence: 1_250 },
				{ period: "2026-09-02", totalPence: 0 },
				{ period: "2026-09-03", totalPence: -250 },
				...Array.from({ length: 26 }, (_, index) => ({
					period: `2026-09-${String(index + 4).padStart(2, "0")}`,
					totalPence: 0,
				})),
				{ period: "2026-09-30", totalPence: 4_000 },
			],
		});
	});

	test("lists this month's days only up to today, though payments are dated later", async () => {
		const shop = await testShop();
		const member = await shop.member();
		await shop.balanceEntry(member, 600, paidAt("2026-10-15T09:00:00+01:00"));
		await shop.balanceEntry(member, 9_900, paidAt("2026-10-16T09:00:00+01:00"));

		// Today is Thursday 15 October.
		const month = await shop.call(() =>
			takings({ data: { period: "2026-10" } }),
		);

		expect(month).toMatchObject({
			totalPence: 600,
			periods: [
				...Array.from({ length: 14 }, (_, index) => ({
					period: `2026-10-${String(index + 1).padStart(2, "0")}`,
					totalPence: 0,
				})),
				{ period: "2026-10-15", totalPence: 600 },
			],
		});
	});
});

describe("a year's Takings", () => {
	test("lists each month of a past year, in order, with what was taken in it, £0 for a month with nothing, and totals the year", async () => {
		const shop = await testShop();
		const member = await shop.member();
		await shop.balanceEntry(member, 1_000, paidAt("2025-01-01T10:00:00Z"));
		await shop.balanceEntry(member, 500, paidAt("2025-01-31T17:00:00Z"));
		await shop.balanceEntry(member, -200, paidAt("2025-03-15T12:00:00Z"));
		await shop.balanceEntry(member, 3_000, paidAt("2025-12-31T17:00:00Z"));
		// Either side of 2025.
		await shop.balanceEntry(member, 9_900, paidAt("2024-12-31T17:00:00Z"));
		await shop.balanceEntry(member, 9_900, paidAt("2026-01-01T10:00:00Z"));

		const year = await shop.call(() => takings({ data: { period: "2025" } }));

		expect(year).toMatchObject({
			kind: "year",
			period: "2025",
			totalPence: 4_300,
			periods: [
				{ period: "2025-01", totalPence: 1_500 },
				{ period: "2025-02", totalPence: 0 },
				{ period: "2025-03", totalPence: -200 },
				{ period: "2025-04", totalPence: 0 },
				{ period: "2025-05", totalPence: 0 },
				{ period: "2025-06", totalPence: 0 },
				{ period: "2025-07", totalPence: 0 },
				{ period: "2025-08", totalPence: 0 },
				{ period: "2025-09", totalPence: 0 },
				{ period: "2025-10", totalPence: 0 },
				{ period: "2025-11", totalPence: 0 },
				{ period: "2025-12", totalPence: 3_000 },
			],
		});
	});

	test("lists this year's months only up to this one", async () => {
		const shop = await testShop();

		// Today is 15 October 2026.
		const year = await shop.call(() => takings({ data: { period: "2026" } }));

		expect(year).toMatchObject({
			periods: [
				{ period: "2026-01" },
				{ period: "2026-02" },
				{ period: "2026-03" },
				{ period: "2026-04" },
				{ period: "2026-05" },
				{ period: "2026-06" },
				{ period: "2026-07" },
				{ period: "2026-08" },
				{ period: "2026-09" },
				{ period: "2026-10" },
			],
		});
	});
});
