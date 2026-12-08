import { describe, expect, test } from "vitest";
import { type TestShop, testShop } from "#/admin/testing/shop";
import { confirmVisit } from "../counter";
import { memberPage } from "../members";

/** Member 4411's page, as Staff open it. */
function pageOf(shop: TestShop) {
	return shop.call(() => memberPage({ data: { memberNumber: 4411 } }));
}

describe("moving a Copy Out's Due date", () => {
	test("moves it to the day Staff agreed, charging nothing, so it's due back then", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.rental(member, await shop.copy({ label: "1234-XA" }), {
			out_at: new Date("2026-10-10T17:00:00+01:00"),
			due_at: new Date("2026-10-17T17:00:00+01:00"),
		});

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					dueDateMoves: [{ copyLabel: "1234-XA", dueDate: "2026-10-24" }],
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: true,
			balance: { state: "clear", pence: 0 },
		});
		expect(await pageOf(shop)).toMatchObject({
			copiesOut: [
				{ copyLabel: "1234-XA", dueDate: "2026-10-24", overdue: null },
			],
			rentalHistory: [{ copyLabel: "1234-XA", dueDate: "2026-10-24" }],
			balanceEntries: [],
		});
	});

	test("of an Overdue Rental to today, or of one with no Due date, means it isn't Overdue", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.rental(member, await shop.copy({ label: "1234-XA" }), {
			out_at: new Date("2026-09-01T17:00:00+01:00"),
			due_at: new Date("2026-09-08T17:00:00+01:00"),
			overdue_rate_pence: 100,
		});
		await shop.rental(member, await shop.copy({ label: "1234-XB" }), {
			out_at: new Date("2026-09-01T17:00:00+01:00"),
			due_at: null,
		});

		await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					dueDateMoves: [
						{ copyLabel: "1234-XA", dueDate: "2026-10-15" },
						{ copyLabel: "1234-XB", dueDate: "2026-10-22" },
					],
				},
			}),
		);

		expect((await pageOf(shop))?.copiesOut).toMatchObject([
			{ copyLabel: "1234-XA", dueDate: "2026-10-15", overdue: null },
			{ copyLabel: "1234-XB", dueDate: "2026-10-22", overdue: null },
		]);
	});

	test.each([
		["before today", "2026-10-14", "dueBeforeToday"],
		["more than a year from today", "2027-10-16", "dueOverAYearAhead"],
	])("to a day %s is refused, and records nothing", async (_, dueDate, refused) => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.rental(member, await shop.copy({ label: "1234-XA" }), {
			due_at: new Date("2026-10-17T17:00:00+01:00"),
		});

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					dueDateMoves: [{ copyLabel: "1234-XA", dueDate }],
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: false,
			refusals: {
				returns: [],
				neverReturned: [],
				rentals: [],
				dueDateMoves: [{ copyLabel: "1234-XA", refusal: { refused } }],
				noteChanges: [],
			},
		});
		expect((await pageOf(shop))?.copiesOut).toMatchObject([
			{ copyLabel: "1234-XA", dueDate: "2026-10-17" },
		]);
	});

	test.each([
		[
			"isn't Out",
			async (shop: TestShop) => {
				await shop.copy({ label: "1234-XC" });
			},
		],
		[
			"is Out to another Member",
			async (shop: TestShop) => {
				await shop.rental(
					await shop.member({ member_number: 4412 }),
					await shop.copy({ label: "1234-XC" }),
				);
			},
		],
		["no Copy has", async () => {}],
	])("of a Copy that %s is refused, as not Out to the Member, and records nothing", async (_, setUp) => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.rental(member, await shop.copy({ label: "1234-XA" }), {
			due_at: new Date("2026-10-17T17:00:00+01:00"),
		});
		await setUp(shop);

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					dueDateMoves: [
						{ copyLabel: "1234-XA", dueDate: "2026-10-24" },
						{ copyLabel: "1234-XC", dueDate: "2026-10-24" },
					],
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: false,
			refusals: {
				returns: [],
				neverReturned: [],
				rentals: [],
				dueDateMoves: [
					{ copyLabel: "1234-XC", refusal: { refused: "notOut" } },
				],
				noteChanges: [],
			},
		});
		expect((await pageOf(shop))?.copiesOut).toMatchObject([
			{ copyLabel: "1234-XA", dueDate: "2026-10-17" },
		]);
	});
});

describe("a Copy Out, as the Member's page lists it", () => {
	test("has its Release's loan period as it is now, by which Staff usually move its Due date", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		const copy = await shop.copy({
			label: "1234-XA",
			terms: { loan_period_days: 3 },
		});
		await shop.rental(member, copy);
		await shop.releaseTerms(copy, { loan_period_days: 7 });

		expect((await pageOf(shop))?.copiesOut).toMatchObject([
			{ copyLabel: "1234-XA", loanPeriodDays: 7 },
		]);
	});
});

describe("a visit with a due date move", () => {
	test("with a Rental refused records none of it: the Due date stays as it was", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.rental(member, await shop.copy({ label: "1234-XA" }), {
			due_at: new Date("2026-10-17T17:00:00+01:00"),
		});

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					dueDateMoves: [{ copyLabel: "1234-XA", dueDate: "2026-10-24" }],
					rentals: [
						{
							copyLabel: "1234-XQ",
							rentalPricePence: 300,
							dueDate: "2026-10-22",
						},
					],
				},
			}),
		);

		expect(confirmed).toMatchObject({ confirmed: false });
		expect((await pageOf(shop))?.copiesOut).toMatchObject([
			{ copyLabel: "1234-XA", dueDate: "2026-10-17" },
		]);
	});
});
