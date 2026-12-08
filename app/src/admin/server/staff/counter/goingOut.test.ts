import { describe, expect, test } from "vitest";
import { type TestShop, testShop } from "#/admin/testing/shop";
import { changeCopyState } from "../copies";
import { confirmVisit, findCopies } from "../counter";
import { memberPage } from "../members";

describe("confirming a visit", () => {
	test("puts each Copy Out to the Member with its Due date, and charges its price to their Balance", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.balanceEntry(member, 150);
		const title = await shop.title({
			title_number: 21789,
			name: "Imaginary Picture",
		});
		await shop.copy({ title, label: "21789-XA" });
		await shop.copy({ title, label: "21789-A", format: "BR" });

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					rentals: [
						{
							copyLabel: "21789-XA",
							rentalPricePence: 300,
							dueDate: "2026-10-22",
						},
						// A longer loan, while the shop is closed.
						{
							copyLabel: "21789-A",
							rentalPricePence: 400,
							dueDate: "2026-10-29",
						},
					],
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: true,
			balance: { state: "owing", pence: 550 },
		});
		const page = await shop.call(() =>
			memberPage({ data: { memberNumber: 4411 } }),
		);
		expect(page?.copiesOut).toEqual([
			{
				titleNumber: 21789,
				titleName: "Imaginary Picture",
				copyLabel: "21789-XA",
				outDate: "2026-10-15",
				dueDate: "2026-10-22",
				overdueRatePence: 100,
				overdue: null,
				loanPeriodDays: 7,
			},
			{
				titleNumber: 21789,
				titleName: "Imaginary Picture",
				copyLabel: "21789-A",
				outDate: "2026-10-15",
				dueDate: "2026-10-29",
				overdueRatePence: 100,
				overdue: null,
				loanPeriodDays: 7,
			},
		]);
		expect(page?.balance).toEqual({ state: "owing", pence: 550 });
		expect(page?.rentalHistory).toMatchObject([
			{ copyLabel: "21789-A", outDate: "2026-10-15", ending: null },
			{ copyLabel: "21789-XA", outDate: "2026-10-15", ending: null },
		]);
	});

	test("links each charge to its Rental, so the Member's Balance entries say what each was for", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.balanceEntry(member, -200);
		await shop.copy({
			title: await shop.title({
				title_number: 21789,
				name: "Imaginary Picture",
			}),
			label: "21789-XA",
		});
		await shop.copy({
			title: await shop.title({
				title_number: 21790,
				name: "Imaginary Picture II",
			}),
			label: "21790-XA",
		});

		await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					rentals: [
						{
							copyLabel: "21789-XA",
							rentalPricePence: 300,
							dueDate: "2026-10-22",
						},
						{
							copyLabel: "21790-XA",
							rentalPricePence: 400,
							dueDate: "2026-10-18",
						},
					],
				},
			}),
		);

		const page = await shop.call(() =>
			memberPage({ data: { memberNumber: 4411 } }),
		);
		expect(page?.balanceEntries).toEqual([
			{
				kind: "charge",
				amountPence: -400,
				date: "2026-10-15",
				note: null,
				rental: {
					titleNumber: 21790,
					titleName: "Imaginary Picture II",
					copyLabel: "21790-XA",
				},
				balanceAfter: { state: "owing", pence: 900 },
			},
			{
				kind: "charge",
				amountPence: -300,
				date: "2026-10-15",
				note: null,
				rental: {
					titleNumber: 21789,
					titleName: "Imaginary Picture",
					copyLabel: "21789-XA",
				},
				balanceAfter: { state: "owing", pence: 500 },
			},
			{
				kind: "opening",
				amountPence: -200,
				date: "2026-10-01",
				note: null,
				rental: null,
				balanceAfter: { state: "owing", pence: 200 },
			},
		]);
	});

	test("records the overdue rate its Release had then, which a later change to the Release's terms leaves alone, as it does the price charged", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });
		const copy = await shop.copy({
			label: "1234-XA",
			terms: {
				rental_price_pence: 400,
				overdue_rate_pence: 200,
				loan_period_days: 3,
			},
		});
		await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					rentals: [
						{
							copyLabel: "1234-XA",
							rentalPricePence: 400,
							dueDate: "2026-10-18",
						},
					],
				},
			}),
		);

		await shop.releaseTerms(copy, {
			rental_price_pence: 300,
			overdue_rate_pence: 100,
			loan_period_days: 7,
		});

		const page = await shop.call(
			() => memberPage({ data: { memberNumber: 4411 } }),
			// Three days after its Due date.
			{ now: new Date("2026-10-21T12:00:00+01:00") },
		);
		expect(page?.copiesOut).toMatchObject([
			{ copyLabel: "1234-XA", overdue: { days: 3, feePence: 400 } },
		]);
		expect(page?.balanceEntries).toMatchObject([
			{ kind: "charge", amountPence: -400 },
		]);
	});
});

describe("a visit nothing can be recorded for", () => {
	test("for a Member number nobody has records nothing", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });
		await shop.copy({ label: "1234-XA" });

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4412,
					rentals: [
						{
							copyLabel: "1234-XA",
							rentalPricePence: 300,
							dueDate: "2026-10-22",
						},
					],
				},
			}),
		);

		expect(confirmed).toBeNull();
		expect(
			await shop.call(() => findCopies({ data: { labels: "1234-XA" } })),
		).toMatchObject([{ line: { refusal: null } }]);
	});

	test("with a label no Copy has refuses that line", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });
		await shop.copy({ label: "1234-XA" });

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					rentals: ["1234-XA", "1234-XQ"].map((copyLabel) => ({
						copyLabel,
						rentalPricePence: 300,
						dueDate: "2026-10-22",
					})),
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: false,
			refusals: {
				rentals: [{ copyLabel: "1234-XQ", refusal: { refused: "noSuchCopy" } }],
				returns: [],
				neverReturned: [],
				dueDateMoves: [],
				noteChanges: [],
			},
		});
	});

	test.each([
		["a price below £0", { rentalPricePence: -1 }],
		["a price in part pence", { rentalPricePence: 299.5 }],
		["a Due date that isn't a day", { dueDate: "2026-02-30" }],
	])("with %s is refused, recording nothing", async (_, refused) => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });
		await shop.copy({ label: "1234-XA" });
		const line = {
			copyLabel: "1234-XA",
			rentalPricePence: 300,
			dueDate: "2026-10-22",
			...refused,
		};

		await expect(
			shop.call(() =>
				confirmVisit({ data: { memberNumber: 4411, rentals: [line] } }),
			),
		).rejects.toThrow();

		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({ copiesOut: [], balanceEntries: [] });
	});

	test("with a Copy twice refuses it the second time", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });
		await shop.copy({ label: "1234-XA" });

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					rentals: ["1234-XA", "1234-XA"].map((copyLabel) => ({
						copyLabel,
						rentalPricePence: 300,
						dueDate: "2026-10-22",
					})),
				},
			}),
		);

		expect(confirmed).toMatchObject({
			confirmed: false,
			refusals: {
				rentals: [{ copyLabel: "1234-XA", refusal: { refused: "out" } }],
			},
		});
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({ copiesOut: [], balanceEntries: [] });
	});
});

describe("a line's Due date", () => {
	test.each([
		["in the afternoon", "2026-10-15T14:30:00+01:00", "2026-10-22"],
		["late in the evening", "2026-10-15T23:30:00+01:00", "2026-10-22"],
		[
			"late in the evening in winter time",
			"2026-11-15T23:30:00Z",
			"2026-11-22",
		],
		[
			"for the same day, just after midnight",
			"2026-10-16T00:30:00+01:00",
			"2026-10-16",
		],
		["for after the clocks go back", "2026-10-15T23:30:00+01:00", "2026-10-29"],
	])("is the day it's due back in Bristol, rented %s", async (_, now, dueDate) => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });
		await shop.copy({ label: "1234-XA" });

		const confirmed = await shop.call(
			() =>
				confirmVisit({
					data: {
						memberNumber: 4411,
						rentals: [{ copyLabel: "1234-XA", rentalPricePence: 300, dueDate }],
					},
				}),
			{ now: new Date(now) },
		);

		expect(confirmed).toMatchObject({ confirmed: true });
		expect(
			(
				await shop.call(() => memberPage({ data: { memberNumber: 4411 } }), {
					now: new Date(now),
				})
			)?.copiesOut,
		).toMatchObject([{ dueDate, overdue: null }]);
	});

	test("refuses a line due back before today, as when the visit was started before midnight", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });
		await shop.copy({ label: "1234-XA" });

		const confirmed = await shop.call(
			() =>
				confirmVisit({
					data: {
						memberNumber: 4411,
						rentals: [
							{
								copyLabel: "1234-XA",
								rentalPricePence: 300,
								dueDate: "2026-10-15",
							},
						],
					},
				}),
			{ now: new Date("2026-10-16T00:05:00+01:00") },
		);

		expect(confirmed).toEqual({
			confirmed: false,
			refusals: {
				rentals: [
					{ copyLabel: "1234-XA", refusal: { refused: "dueBeforeToday" } },
				],
				returns: [],
				neverReturned: [],
				dueDateMoves: [],
				noteChanges: [],
			},
		});
	});

	test("takes a line due back a year from today, as long as the longest loan period", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });
		await shop.copy({ label: "1234-XA" });

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					rentals: [
						{
							copyLabel: "1234-XA",
							rentalPricePence: 300,
							dueDate: "2027-10-15",
						},
					],
				},
			}),
		);

		expect(confirmed).toMatchObject({ confirmed: true });
	});

	test("refuses a line due back more than a year from today, as a typo in its year would be, recording nothing", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });
		await shop.copy({ label: "1234-XA" });

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					rentals: [
						{
							copyLabel: "1234-XA",
							rentalPricePence: 300,
							dueDate: "2027-10-16",
						},
					],
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: false,
			refusals: {
				rentals: [
					{ copyLabel: "1234-XA", refusal: { refused: "dueOverAYearAhead" } },
				],
				returns: [],
				neverReturned: [],
				dueDateMoves: [],
				noteChanges: [],
			},
		});
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({ copiesOut: [], balanceEntries: [] });
	});
});

describe("a Copy of a Release with no rental price or overdue rate, as some imported ones have", () => {
	test("rents on back-catalogue terms: £3, then £1 a day overdue", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });
		await shop.copy({
			label: "1234-XA",
			terms: {
				rental_price_pence: null,
				overdue_rate_pence: null,
				loan_period_days: 7,
			},
		});

		const found = await shop.call(() =>
			findCopies({ data: { labels: "1234-XA" } }),
		);
		await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					rentals: [
						{
							copyLabel: "1234-XA",
							rentalPricePence: 300,
							dueDate: "2026-10-22",
						},
					],
				},
			}),
		);

		expect(found).toMatchObject([{ line: { rentalPricePence: 300 } }]);
		const page = await shop.call(
			() => memberPage({ data: { memberNumber: 4411 } }),
			// Three days after its Due date.
			{ now: new Date("2026-10-25T12:00:00Z") },
		);
		expect(page?.copiesOut).toMatchObject([
			{ overdue: { days: 3, feePence: 200 } },
		]);
	});
});

describe("a line at £0", () => {
	test("records its Rental, with no Balance entry", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.balanceEntry(member, -200);
		await shop.copy({ label: "1234-XA" });

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					rentals: [
						{
							copyLabel: "1234-XA",
							rentalPricePence: 0,
							dueDate: "2026-10-22",
						},
					],
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: true,
			balance: { state: "owing", pence: 200 },
		});
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			copiesOut: [{ copyLabel: "1234-XA", dueDate: "2026-10-22" }],
			balanceEntries: [{ kind: "opening" }],
		});
	});
});

describe("a visit with a line refused", () => {
	test.each([
		[
			"a Copy Out to another Member",
			async (shop: TestShop) => {
				const someoneElse = await shop.member({
					member_number: 4412,
					forenames: "Alex",
					surname: "Madeupson",
				});
				const copy = await shop.copy({ label: "1234-XB" });
				await shop.rental(someoneElse, copy, {
					out_at: new Date("2026-10-10T11:00:00+01:00"),
					due_at: new Date("2026-10-17T11:00:00+01:00"),
					overdue_rate_pence: 100,
				});
			},
			{
				refused: "out",
				member: {
					memberNumber: 4412,
					forenames: "Alex",
					surname: "Madeupson",
				},
				outDate: "2026-10-10",
				dueDate: "2026-10-17",
				overdueRatePence: 100,
				loanPeriodDays: 7,
			},
		],
		[
			"a Copy not in stock",
			async (shop: TestShop) => {
				await shop.copy({ label: "1234-XB", state: "missing" });
			},
			{ refused: "notInStock", copyState: "Missing" },
		],
	] as const)("for %s records nothing, and says why on that line", async (_, refusedCopy, refusal) => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.balanceEntry(member, -200);
		await shop.copy({ label: "1234-XA" });
		await refusedCopy(shop);
		await shop.copy({ label: "1234-XC" });

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					rentals: ["1234-XA", "1234-XB", "1234-XC"].map((copyLabel) => ({
						copyLabel,
						rentalPricePence: 300,
						dueDate: "2026-10-22",
					})),
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: false,
			refusals: {
				rentals: [{ copyLabel: "1234-XB", refusal }],
				returns: [],
				neverReturned: [],
				dueDateMoves: [],
				noteChanges: [],
			},
		});
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			balance: { state: "owing", pence: 200 },
			balanceEntries: [{ kind: "opening" }],
			copiesOut: [],
			rentalHistory: [],
		});
		expect(
			await shop.call(() =>
				findCopies({ data: { labels: "1234-XA 1234-XC" } }),
			),
		).toMatchObject([{ line: { refusal: null } }, { line: { refusal: null } }]);
	});
});

describe("a Copy not in stock", () => {
	test.each([
		"damaged",
		"missing",
		"stolen",
		"retired",
	])("that's %s, put back in stock from the counter with the Copy state change, can then be rented", async (state) => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });
		await shop.copy({ label: "1234-XA", state });

		const changed = await shop.call(() =>
			changeCopyState({
				data: { copyLabel: "1234-XA", copyState: "in_stock" },
			}),
		);
		const found = await shop.call(() =>
			findCopies({ data: { labels: "1234-XA" } }),
		);
		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					rentals: [
						{
							copyLabel: "1234-XA",
							rentalPricePence: 300,
							dueDate: "2026-10-22",
						},
					],
				},
			}),
		);

		expect(changed).toEqual({ changed: true });
		expect(found).toMatchObject([{ line: { refusal: null } }]);
		expect(confirmed).toMatchObject({ confirmed: true });
		expect(
			(await shop.call(() => memberPage({ data: { memberNumber: 4411 } })))
				?.copiesOut,
		).toMatchObject([{ copyLabel: "1234-XA" }]);
	});
});
