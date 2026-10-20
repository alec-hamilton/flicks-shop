import { describe, expect, test } from "vitest";
import { type TestMember, type TestShop, testShop } from "#/testing/shop";
import { changeCopyState } from "./copies";
import { confirmVisit, findCopies, findCopyOut, today } from "./counter";
import { memberPage } from "./members";

describe("the label box", () => {
	test("finds a Copy by its label, as a line with its Title, Format, its Release's rental price and the Due date its loan period gives", async () => {
		const shop = await testShop();
		const title = await shop.title({
			title_number: 21789,
			name: "Imaginary Picture",
		});
		await shop.copy({
			title,
			label: "21789-XA",
			terms: { rental_price_pence: 400, loan_period_days: 3 },
		});

		const found = await shop.call(() =>
			findCopies({ data: { labels: "21789-XA" } }),
		);

		expect(found).toEqual([
			{
				found: "copy",
				line: {
					copyLabel: "21789-XA",
					titleNumber: 21789,
					titleName: "Imaginary Picture",
					format: "DVD",
					rentalPricePence: 400,
					// Today is Thursday 15 October.
					dueDate: "2026-10-18",
					refusal: null,
				},
			},
		]);
	});

	test.each([
		["in lower case", "1234-xa"],
		["without its hyphen", "1234XA"],
		["in lower case without its hyphen", "1234xa"],
		["with spaces around it", "  1234-XA\t"],
	])("finds a Copy by its label typed %s", async (_, labels) => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		await shop.copy({ title, label: "1234-XA" });

		const found = await shop.call(() => findCopies({ data: { labels } }));

		expect(found).toMatchObject([
			{ found: "copy", line: { copyLabel: "1234-XA" } },
		]);
	});

	test("makes each of several labels typed with spaces between a line, in the order typed, and each once", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		await shop.copy({ title, label: "1234-XA" });
		await shop.copy({ title, label: "1234-XB" });
		await shop.copy({ label: "21001-A", format: "BR" });

		const found = await shop.call(() =>
			findCopies({ data: { labels: "21001a  1234-XB 1234xa 1234-xb" } }),
		);

		expect(found).toMatchObject([
			{ found: "copy", line: { copyLabel: "21001-A" } },
			{ found: "copy", line: { copyLabel: "1234-XB" } },
			{ found: "copy", line: { copyLabel: "1234-XA" } },
		]);
	});

	test("refuses a Copy Out to another Member, with who has it, since when, and when it's due back at what overdue rate, to book it in from them", async () => {
		const shop = await testShop();
		const someoneElse = await shop.member({
			member_number: 4412,
			forenames: "Alex",
			surname: "Madeupson",
		});
		const copy = await shop.copy({ label: "1234-XA" });
		await shop.rental(someoneElse, copy, {
			out_at: new Date("2026-10-10T11:00:00+01:00"),
			due_at: new Date("2026-10-13T11:00:00+01:00"),
			overdue_rate_pence: 200,
		});
		await shop.rental(await shop.member(), copy, {
			out_at: new Date("2026-09-01T18:00:00+01:00"),
			returned_at: new Date("2026-09-05T10:00:00+01:00"),
			ending: "returned",
		});

		const found = await shop.call(() =>
			findCopies({ data: { labels: "1234-XA" } }),
		);

		expect(found).toMatchObject([
			{
				found: "copy",
				line: {
					copyLabel: "1234-XA",
					refusal: {
						refused: "out",
						member: {
							memberNumber: 4412,
							forenames: "Alex",
							surname: "Madeupson",
						},
						outDate: "2026-10-10",
						dueDate: "2026-10-13",
						overdueRatePence: 200,
					},
				},
			},
		]);
	});

	test.each([
		["damaged", "Damaged"],
		["missing", "Missing"],
		["stolen", "Stolen"],
		["retired", "Retired"],
	])("refuses a Copy that's %s, with its Copy state", async (state, copyState) => {
		const shop = await testShop();
		await shop.copy({ label: "1234-XA", state });

		const found = await shop.call(() =>
			findCopies({ data: { labels: "1234-XA" } }),
		);

		expect(found).toMatchObject([
			{
				found: "copy",
				line: { refusal: { refused: "notInStock", copyState } },
			},
		]);
	});

	test("offers the Copies of an unknown label's Title to pick from, but Retired ones", async () => {
		const shop = await testShop();
		const title = await shop.title({
			title_number: 1234,
			name: "Imaginary Picture",
		});
		await shop.copy({ title, label: "1234-XB", state: "damaged" });
		await shop.copy({ title, label: "1234-XA" });
		await shop.copy({ title, label: "1234-XC", state: "retired" });
		await shop.copy({ title, label: "1234-A", format: "BR" });
		await shop.copy({ label: "1235-XA" });

		const found = await shop.call(() =>
			findCopies({ data: { labels: "1234-XQ" } }),
		);

		expect(found).toEqual([
			{
				found: "none",
				copyLabel: "1234-XQ",
				title: {
					titleNumber: 1234,
					titleName: "Imaginary Picture",
					copies: [
						{ copyLabel: "1234-A", format: "BR", copyState: "In stock" },
						{ copyLabel: "1234-XA", format: "DVD", copyState: "In stock" },
						{ copyLabel: "1234-XB", format: "DVD", copyState: "Damaged" },
					],
				},
			},
		]);
	});

	test("offers a Title's Copies for its Title number typed alone", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		await shop.copy({ title, label: "1234-XA" });

		const found = await shop.call(() =>
			findCopies({ data: { labels: "1234" } }),
		);

		expect(found).toMatchObject([
			{
				found: "none",
				copyLabel: "1234",
				title: { titleNumber: 1234, copies: [{ copyLabel: "1234-XA" }] },
			},
		]);
	});

	test.each([
		["no Title has", "9999-XA"],
		["has no Title number", "XA"],
	])("offers nothing for a label that %s", async (_, labels) => {
		const shop = await testShop();
		await shop.copy({ title: await shop.title({ title_number: 1234 }) });

		const found = await shop.call(() => findCopies({ data: { labels } }));

		expect(found).toEqual([{ found: "none", copyLabel: labels, title: null }]);
	});

	test("finds nothing in nothing typed", async () => {
		const shop = await testShop();
		await shop.copy();

		expect(
			await shop.call(() => findCopies({ data: { labels: "  " } })),
		).toEqual([]);
	});
});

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
			},
			{
				titleNumber: 21789,
				titleName: "Imaginary Picture",
				copyLabel: "21789-A",
				outDate: "2026-10-15",
				dueDate: "2026-10-29",
				overdueRatePence: 100,
				overdue: null,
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

describe("returning a Copy", () => {
	test("ends its Rental as returned today, so the Copy is no longer Out and can go out again", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		const copy = await shop.copy({ label: "1234-XA" });
		await shop.rental(member, copy, {
			out_at: new Date("2026-10-12T17:00:00+01:00"),
			due_at: new Date("2026-10-19T17:00:00+01:00"),
		});

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					returns: [{ copyLabel: "1234-XA", returnedDate: "2026-10-15" }],
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: true,
			balance: { state: "clear", pence: 0 },
		});
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			copiesOut: [],
			rentalHistory: [
				{
					copyLabel: "1234-XA",
					outDate: "2026-10-12",
					returnedDate: "2026-10-15",
					ending: "returned",
				},
			],
			balanceEntries: [],
		});
		expect(
			await shop.call(() => findCopies({ data: { labels: "1234-XA" } })),
		).toMatchObject([{ line: { refusal: null } }]);
	});

	test.each([
		[
			"on its Due date, charges no Overdue fee",
			"2026-10-08T16:00:00+01:00",
			null,
		],
		[
			"one day Overdue, charges nothing for that first day",
			"2026-10-09T16:00:00+01:00",
			null,
		],
		[
			"two days Overdue, charges its overdue rate for the second",
			"2026-10-10T16:00:00+01:00",
			200,
		],
		[
			"five days Overdue, charges its overdue rate for each day after the first",
			"2026-10-13T16:00:00+01:00",
			800,
		],
		["well past the £50 cap, charges £50", "2026-11-20T12:00:00Z", 5_000],
	])("returned %s", async (_, now, feePence) => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		const copy = await shop.copy({
			title: await shop.title({
				title_number: 1234,
				name: "Imaginary Picture",
			}),
			label: "1234-XA",
		});
		await shop.rental(member, copy, {
			out_at: new Date("2026-10-05T11:00:00+01:00"),
			due_at: new Date("2026-10-08T11:00:00+01:00"),
			overdue_rate_pence: 200,
		});
		const returnedDate = now.slice(0, 10);

		const confirmed = await shop.call(
			() =>
				confirmVisit({
					data: {
						memberNumber: 4411,
						returns: [{ copyLabel: "1234-XA", returnedDate }],
					},
				}),
			{ now: new Date(now) },
		);

		const page = await shop.call(
			() => memberPage({ data: { memberNumber: 4411 } }),
			{ now: new Date(now) },
		);
		if (feePence === null) {
			expect(confirmed).toMatchObject({ balance: { state: "clear" } });
			expect(page?.balanceEntries).toEqual([]);
		} else {
			expect(confirmed).toMatchObject({
				balance: { state: "owing", pence: feePence },
			});
			expect(page?.balanceEntries).toEqual([
				{
					kind: "charge",
					amountPence: -feePence,
					date: returnedDate,
					note: null,
					rental: {
						titleNumber: 1234,
						titleName: "Imaginary Picture",
						copyLabel: "1234-XA",
					},
					balanceAfter: { state: "owing", pence: feePence },
				},
			]);
		}
		expect(page?.rentalHistory).toMatchObject([
			{ returnedDate: returnedDate, ending: "returned" },
		]);
	});

	test("on an earlier day, as when it was left through the door overnight, is returned that day and charged for that day", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		const copy = await shop.copy({ label: "1234-XA" });
		await shop.rental(member, copy, {
			out_at: new Date("2026-10-05T11:00:00+01:00"),
			due_at: new Date("2026-10-08T11:00:00+01:00"),
			overdue_rate_pence: 200,
		});

		const confirmed = await shop.call(
			() =>
				confirmVisit({
					data: {
						memberNumber: 4411,
						// Today it's three days Overdue, £4; it was left two days Overdue, £2.
						returns: [{ copyLabel: "1234-XA", returnedDate: "2026-10-10" }],
					},
				}),
			{ now: new Date("2026-10-11T09:30:00+01:00") },
		);

		expect(confirmed).toMatchObject({
			balance: { state: "owing", pence: 200 },
		});
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			balanceEntries: [
				{ kind: "charge", amountPence: -200, date: "2026-10-11" },
			],
			rentalHistory: [{ returnedDate: "2026-10-10", ending: "returned" }],
		});
	});

	test("on the day it went out, earlier than today, is returned that day, however late in the day it went out", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		const copy = await shop.copy({ label: "1234-XA" });
		await shop.rental(member, copy, {
			out_at: new Date("2026-10-14T18:00:00+01:00"),
			due_at: new Date("2026-10-21T18:00:00+01:00"),
		});

		const confirmed = await shop.call(
			() =>
				confirmVisit({
					data: {
						memberNumber: 4411,
						returns: [{ copyLabel: "1234-XA", returnedDate: "2026-10-14" }],
					},
				}),
			{ now: new Date("2026-10-15T09:30:00+01:00") },
		);

		expect(confirmed).toMatchObject({ confirmed: true });
		expect(
			(await shop.call(() => memberPage({ data: { memberNumber: 4411 } })))
				?.rentalHistory,
		).toMatchObject([
			{ outDate: "2026-10-14", returnedDate: "2026-10-14", ending: "returned" },
		]);
	});

	/** Five days Overdue today, £4 by the rule. */
	const overdue = "2026-10-10T11:00:00+01:00";
	/** Due today. */
	const onTime = "2026-10-15T11:00:00+01:00";

	test.each([
		["changed is charged as typed", overdue, 150, -150],
		[
			"changed for a return that isn't Overdue is charged as typed",
			onTime,
			150,
			-150,
		],
		["waived writes no Balance entry", overdue, 0, null],
	])("with its Overdue fee %s", async (_, dueAt, overdueFeePence, amountPence) => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		const copy = await shop.copy({ label: "1234-XA" });
		await shop.rental(member, copy, {
			out_at: new Date("2026-10-05T11:00:00+01:00"),
			due_at: new Date(dueAt),
		});

		await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					returns: [
						{
							copyLabel: "1234-XA",
							returnedDate: "2026-10-15",
							overdueFeePence,
						},
					],
				},
			}),
		);

		expect(
			(await shop.call(() => memberPage({ data: { memberNumber: 4411 } })))
				?.balanceEntries,
		).toMatchObject(
			amountPence === null ? [] : [{ kind: "charge", amountPence }],
		);
	});
});

describe("an imported Rental Out with no Due date", () => {
	test("comes back with no Overdue fee", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.rental(member, await shop.copy({ label: "1234-XA" }), {
			out_at: new Date("2025-03-02T15:00:00Z"),
			due_at: null,
			provenance: "legacy_2001_onwards",
		});

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					returns: [{ copyLabel: "1234-XA", returnedDate: "2026-10-15" }],
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: true,
			balance: { state: "clear", pence: 0 },
		});
	});
});

describe("a visit with a return refused", () => {
	/** Member 4411 with 1234-XA and 1234-XB Out, both out on 12 October and due on the 19th. */
	async function twoCopiesOut(): Promise<{
		shop: TestShop;
		member: TestMember;
	}> {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		for (const label of ["1234-XA", "1234-XB"]) {
			await shop.rental(member, await shop.copy({ label }), {
				out_at: new Date("2026-10-12T17:00:00+01:00"),
				due_at: new Date("2026-10-19T17:00:00+01:00"),
			});
		}
		return { shop, member };
	}

	test.each([
		[
			"before the day it went out",
			"2026-10-11",
			{ refused: "returnBeforeOut" },
		],
		["after today", "2026-10-16", { refused: "returnAfterToday" }],
	] as const)("for a day %s records nothing, and says why on that return", async (_, returnedDate, refusal) => {
		const { shop } = await twoCopiesOut();

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					returns: [
						{ copyLabel: "1234-XA", returnedDate },
						{ copyLabel: "1234-XB", returnedDate: "2026-10-15" },
					],
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: false,
			refusals: {
				rentals: [],
				returns: [{ copyLabel: "1234-XA", refusal }],
				neverReturned: [],
			},
		});
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			copiesOut: [{ copyLabel: "1234-XA" }, { copyLabel: "1234-XB" }],
			rentalHistory: [{ ending: null }, { ending: null }],
			balanceEntries: [],
		});
	});

	test.each([
		[
			"isn't Out",
			async (shop: TestShop) => {
				await shop.copy({ label: "1234-XC" });
			},
		],
		[
			"was returned already",
			async (shop: TestShop, member: TestMember) => {
				await shop.rental(member, await shop.copy({ label: "1234-XC" }), {
					returned_at: new Date("2026-10-14T10:00:00+01:00"),
					ending: "returned",
				});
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
	])("of a Copy that %s is refused, as not Out to the Member", async (_, setUp) => {
		const { shop, member } = await twoCopiesOut();
		await setUp(shop, member);

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					returns: ["1234-XA", "1234-XC"].map((copyLabel) => ({
						copyLabel,
						returnedDate: "2026-10-15",
					})),
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: false,
			refusals: {
				rentals: [],
				returns: [{ copyLabel: "1234-XC", refusal: { refused: "notOut" } }],
				neverReturned: [],
			},
		});
		expect(
			(await shop.call(() => memberPage({ data: { memberNumber: 4411 } })))
				?.copiesOut,
		).toMatchObject([{ copyLabel: "1234-XA" }, { copyLabel: "1234-XB" }]);
	});

	test("of the same Copy twice refuses it the second time", async () => {
		const { shop } = await twoCopiesOut();

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					returns: ["1234-XA", "1234-XA"].map((copyLabel) => ({
						copyLabel,
						returnedDate: "2026-10-15",
					})),
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: false,
			refusals: {
				rentals: [],
				returns: [{ copyLabel: "1234-XA", refusal: { refused: "notOut" } }],
				neverReturned: [],
			},
		});
	});
});

describe("a note Staff add to a Rental", () => {
	test("as it goes out, or as it comes back, is on that Rental, as typed, and nothing typed adds none", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.rental(member, await shop.copy({ label: "1234-XA" }), {
			out_at: new Date("2026-10-12T17:00:00+01:00"),
			due_at: new Date("2026-10-19T17:00:00+01:00"),
		});
		await shop.rental(member, await shop.copy({ label: "1234-XB" }), {
			out_at: new Date("2026-10-12T17:00:00+01:00"),
			due_at: new Date("2026-10-19T17:00:00+01:00"),
		});
		await shop.copy({ label: "1234-XC" });
		await shop.copy({ label: "1234-XD" });

		await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					returns: [
						{
							copyLabel: "1234-XA",
							returnedDate: "2026-10-15",
							note: " Scratched on return. JB ",
						},
						{ copyLabel: "1234-XB", returnedDate: "2026-10-15", note: "  " },
					],
					rentals: [
						{
							copyLabel: "1234-XC",
							rentalPricePence: 300,
							dueDate: "2026-10-22",
							note: "Case cracked when it went out. JB",
						},
						{
							copyLabel: "1234-XD",
							rentalPricePence: 300,
							dueDate: "2026-10-22",
						},
					],
				},
			}),
		);

		const page = await shop.call(() =>
			memberPage({ data: { memberNumber: 4411 } }),
		);
		expect(
			page?.rentalHistory.map((rental) => [rental.copyLabel, rental.notes]),
		).toEqual([
			["1234-XD", []],
			[
				"1234-XC",
				[
					{
						text: "Case cracked when it went out. JB",
						writtenDate: "2026-10-15",
					},
				],
			],
			["1234-XB", []],
			[
				"1234-XA",
				[{ text: "Scratched on return. JB", writtenDate: "2026-10-15" }],
			],
		]);
		expect(page?.notes).toEqual([]);
	});
});

describe("a visit with returns and Rentals", () => {
	/** Member 4411 owing £2, with 1234-XA Out, three days Overdue today: £2 by the rule. */
	async function withOverdueCopy() {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.balanceEntry(member, -200);
		await shop.rental(member, await shop.copy({ label: "1234-XA" }), {
			out_at: new Date("2026-10-05T17:00:00+01:00"),
			due_at: new Date("2026-10-12T17:00:00+01:00"),
		});
		await shop.copy({ label: "1234-XB" });
		return shop;
	}

	test("records them together: each return with its Overdue fee, and each Rental with its price", async () => {
		const shop = await withOverdueCopy();

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					returns: [{ copyLabel: "1234-XA", returnedDate: "2026-10-15" }],
					rentals: [
						{
							copyLabel: "1234-XB",
							rentalPricePence: 300,
							dueDate: "2026-10-22",
						},
					],
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: true,
			balance: { state: "owing", pence: 700 },
		});
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			copiesOut: [{ copyLabel: "1234-XB" }],
			rentalHistory: [
				{ copyLabel: "1234-XB", ending: null },
				{ copyLabel: "1234-XA", ending: "returned" },
			],
		});
	});

	test("can rent a Copy brought back out again", async () => {
		const shop = await withOverdueCopy();

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					returns: [{ copyLabel: "1234-XA", returnedDate: "2026-10-15" }],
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

		expect(confirmed).toMatchObject({ confirmed: true });
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			copiesOut: [{ copyLabel: "1234-XA", dueDate: "2026-10-22" }],
			rentalHistory: [
				{ copyLabel: "1234-XA", ending: null },
				{ copyLabel: "1234-XA", ending: "returned" },
			],
		});
	});

	test.each([
		[
			"a Rental",
			{
				returns: [{ copyLabel: "1234-XA", returnedDate: "2026-10-15" }],
				rentals: [
					{
						copyLabel: "1234-XB",
						rentalPricePence: 300,
						dueDate: "2026-10-22",
					},
					{
						copyLabel: "1234-XQ",
						rentalPricePence: 300,
						dueDate: "2026-10-22",
					},
				],
			},
		],
		[
			"a return",
			{
				returns: [{ copyLabel: "1234-XA", returnedDate: "2026-10-04" }],
				rentals: [
					{
						copyLabel: "1234-XB",
						rentalPricePence: 300,
						dueDate: "2026-10-22",
					},
				],
			},
		],
	])("with %s refused records nothing", async (_, visit) => {
		const shop = await withOverdueCopy();

		const confirmed = await shop.call(() =>
			confirmVisit({ data: { memberNumber: 4411, ...visit } }),
		);

		expect(confirmed).toMatchObject({ confirmed: false });
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			balance: { state: "owing", pence: 200 },
			balanceEntries: [{ kind: "opening" }],
			copiesOut: [{ copyLabel: "1234-XA" }],
			rentalHistory: [{ copyLabel: "1234-XA", ending: null }],
		});
	});
});

describe("a Copy Out to another Member", () => {
	/**
	 * Member 4411 visiting, owing nothing, and Member 4412 owing £1, with 1234-XA Out since 5
	 * October, due back on the 12th at £2 a day overdue: three days Overdue today, £4 by the rule.
	 */
	async function outToAnotherMember(): Promise<TestShop> {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });
		const other = await shop.member({ member_number: 4412 });
		await shop.balanceEntry(other, -100);
		await shop.rental(other, await shop.copy({ label: "1234-XA" }), {
			out_at: new Date("2026-10-05T17:00:00+01:00"),
			due_at: new Date("2026-10-12T17:00:00+01:00"),
			overdue_rate_pence: 200,
		});
		return shop;
	}

	/** 1234-XA booked in from Member 4412 today, then rented to Member 4411 for £3. */
	const bookedInAndRented = {
		memberNumber: 4411,
		returns: [
			{
				copyLabel: "1234-XA",
				returnedDate: "2026-10-15",
				otherMemberNumber: 4412,
			},
		],
		rentals: [
			{ copyLabel: "1234-XA", rentalPricePence: 300, dueDate: "2026-10-22" },
		],
	};

	test("can be booked in on their Rental and rented to this Member in one visit, their Rental ending as returned", async () => {
		const shop = await outToAnotherMember();

		const confirmed = await shop.call(() =>
			confirmVisit({ data: bookedInAndRented }),
		);

		expect(confirmed).toEqual({
			confirmed: true,
			balance: { state: "owing", pence: 300 },
		});
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			copiesOut: [{ copyLabel: "1234-XA", dueDate: "2026-10-22" }],
			rentalHistory: [{ copyLabel: "1234-XA", ending: null }],
		});
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4412 } })),
		).toMatchObject({
			copiesOut: [],
			rentalHistory: [
				{
					copyLabel: "1234-XA",
					returnedDate: "2026-10-15",
					ending: "returned",
				},
			],
		});
	});

	test("charges its Overdue fee to their Balance, not this Member's", async () => {
		const shop = await outToAnotherMember();

		await shop.call(() => confirmVisit({ data: bookedInAndRented }));

		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			balance: { state: "owing", pence: 300 },
			balanceEntries: [{ kind: "charge", amountPence: -300 }],
		});
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4412 } })),
		).toMatchObject({
			balance: { state: "owing", pence: 500 },
			balanceEntries: [
				{
					kind: "charge",
					amountPence: -400,
					rental: { copyLabel: "1234-XA" },
				},
				{ kind: "opening" },
			],
		});
	});

	test("is booked in by the usual return rules: on the day Staff set, at the Overdue fee they typed, with their note", async () => {
		const shop = await outToAnotherMember();

		await shop.call(() =>
			confirmVisit({
				data: {
					...bookedInAndRented,
					returns: [
						{
							copyLabel: "1234-XA",
							returnedDate: "2026-10-13",
							overdueFeePence: 50,
							note: "Found on the shelf. JB",
							otherMemberNumber: 4412,
						},
					],
				},
			}),
		);

		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4412 } })),
		).toMatchObject({
			balance: { state: "owing", pence: 150 },
			balanceEntries: [{ kind: "charge", amountPence: -50 }, {}],
			rentalHistory: [
				{
					returnedDate: "2026-10-13",
					ending: "returned",
					notes: [{ text: "Found on the shelf. JB" }],
				},
			],
		});
	});

	test("in a visit refused part way stays Out to them, with nothing charged to either Member", async () => {
		const shop = await outToAnotherMember();

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					...bookedInAndRented,
					rentals: [
						...bookedInAndRented.rentals,
						{
							copyLabel: "1234-XQ",
							rentalPricePence: 300,
							dueDate: "2026-10-22",
						},
					],
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: false,
			refusals: {
				rentals: [{ copyLabel: "1234-XQ", refusal: { refused: "noSuchCopy" } }],
				returns: [],
				neverReturned: [],
			},
		});
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({ copiesOut: [], balanceEntries: [], rentalHistory: [] });
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4412 } })),
		).toMatchObject({
			balance: { state: "owing", pence: 100 },
			balanceEntries: [{ kind: "opening" }],
			copiesOut: [{ copyLabel: "1234-XA" }],
			rentalHistory: [{ copyLabel: "1234-XA", ending: null }],
		});
	});

	test.each([
		["another Member it isn't Out to", 4413],
		["a Member number nobody has", 9999],
	])("booked in from %s is refused as not Out to them, and so is renting it", async (_, otherMemberNumber) => {
		const shop = await outToAnotherMember();
		await shop.member({ member_number: 4413 });

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					...bookedInAndRented,
					returns: [
						{
							copyLabel: "1234-XA",
							returnedDate: "2026-10-15",
							otherMemberNumber,
						},
					],
				},
			}),
		);

		expect(confirmed).toMatchObject({
			confirmed: false,
			refusals: {
				rentals: [
					{
						copyLabel: "1234-XA",
						refusal: { refused: "out", member: { memberNumber: 4412 } },
					},
				],
				returns: [{ copyLabel: "1234-XA", refusal: { refused: "notOut" } }],
				neverReturned: [],
			},
		});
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

describe("a payment", () => {
	test("raises the Member's Balance by its amount, as a payment Balance entry with its note, even with nothing rented or returned", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.balanceEntry(member, -200);

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					payment: { amountPence: 500, note: " Online top-up, 14 Oct. JB " },
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: true,
			balance: { state: "inCredit", pence: 300 },
		});
		expect(
			(await shop.call(() => memberPage({ data: { memberNumber: 4411 } })))
				?.balanceEntries,
		).toMatchObject([
			{
				kind: "payment",
				amountPence: 500,
				date: "2026-10-15",
				note: "Online top-up, 14 Oct. JB",
				rental: null,
				balanceAfter: { state: "inCredit", pence: 300 },
			},
			{ kind: "opening" },
		]);
	});

	test("that's negative lowers the Member's Balance, as a refund", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.balanceEntry(member, 500);

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: { memberNumber: 4411, payment: { amountPence: -300 } },
			}),
		);

		expect(confirmed).toEqual({
			confirmed: true,
			balance: { state: "inCredit", pence: 200 },
		});
		expect(
			(await shop.call(() => memberPage({ data: { memberNumber: 4411 } })))
				?.balanceEntries,
		).toMatchObject([
			{ kind: "payment", amountPence: -300, note: null },
			{ kind: "opening" },
		]);
	});

	test("of £0 records nothing", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.balanceEntry(member, -200);

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: { memberNumber: 4411, payment: { amountPence: 0, note: " " } },
			}),
		);

		expect(confirmed).toEqual({
			confirmed: true,
			balance: { state: "owing", pence: 200 },
		});
		expect(
			(await shop.call(() => memberPage({ data: { memberNumber: 4411 } })))
				?.balanceEntries,
		).toMatchObject([{ kind: "opening" }]);
	});

	test("of £0 with a note is refused, as the note would be lost, and nothing of the visit is recorded", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.balanceEntry(member, -200);
		await shop.copy({ label: "1234-XA" });

		await expect(
			shop.call(() =>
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
						payment: { amountPence: 0, note: "Online top-up. JB" },
					},
				}),
			),
		).rejects.toThrow("Type the amount paid, or clear the payment's note.");
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({ balanceEntries: [{ kind: "opening" }], copiesOut: [] });
	});
});

describe("an adjustment", () => {
	test.each([
		["a credit", 150, { state: "inCredit", pence: 50 }],
		["a charge", -150, { state: "owing", pence: 250 }],
	])("as %s changes the Member's Balance by its amount, as an adjustment Balance entry with its note", async (_, amountPence, balance) => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.balanceEntry(member, -100);

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					adjustment: {
						amountPence,
						note: " Lost case, agreed with Dave. JB ",
					},
				},
			}),
		);

		expect(confirmed).toEqual({ confirmed: true, balance });
		expect(
			(await shop.call(() => memberPage({ data: { memberNumber: 4411 } })))
				?.balanceEntries,
		).toMatchObject([
			{
				kind: "adjustment",
				amountPence,
				date: "2026-10-15",
				note: "Lost case, agreed with Dave. JB",
				rental: null,
				balanceAfter: balance,
			},
			{ kind: "opening" },
		]);
	});

	test.each([
		["no note", ""],
		["a note of only spaces", "   "],
	])("with %s is refused, and nothing of the visit is recorded", async (_, note) => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.balanceEntry(member, -100);
		await shop.copy({ label: "1234-XA" });

		await expect(
			shop.call(() =>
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
						adjustment: { amountPence: 150, note },
					},
				}),
			),
		).rejects.toThrow("Say why in the adjustment's note.");
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			balance: { state: "owing", pence: 100 },
			balanceEntries: [{ kind: "opening" }],
			copiesOut: [],
		});
	});

	test.each([
		["no note", ""],
		["a note", "Goodwill. JB"],
	])("of £0 with %s is refused, as it changes nothing, and nothing of the visit is recorded", async (_, note) => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.balanceEntry(member, -100);

		await expect(
			shop.call(() =>
				confirmVisit({
					data: {
						memberNumber: 4411,
						adjustment: { amountPence: 0, note },
						memberNote: "Prefers Blu-ray. JB",
					},
				}),
			),
		).rejects.toThrow("Type the adjustment's amount, or remove it.");
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({ balanceEntries: [{ kind: "opening" }], notes: [] });
	});
});

describe("a note Staff add about the Member", () => {
	test("is on their page as typed, newest first, and nothing typed adds none", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.note(
			{ member },
			{
				text: "Prefers Blu-ray.",
				created_at: new Date("2026-09-01T12:00:00+01:00"),
			},
		);

		await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					memberNote: " Moving house in November: check the address. JB ",
				},
			}),
		);
		await shop.call(() =>
			confirmVisit({ data: { memberNumber: 4411, memberNote: "  " } }),
		);

		expect(
			(await shop.call(() => memberPage({ data: { memberNumber: 4411 } })))
				?.notes,
		).toEqual([
			{
				text: "Moving house in November: check the address. JB",
				writtenDate: "2026-10-15",
			},
			{ text: "Prefers Blu-ray.", writtenDate: "2026-09-01" },
		]);
	});
});

describe("a visit with money and a note too", () => {
	/** Member 4411 owing £2, with 1234-XA Out, three days Overdue today: £2 by the rule. */
	async function withOverdueCopy() {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.balanceEntry(member, -200);
		await shop.rental(member, await shop.copy({ label: "1234-XA" }), {
			out_at: new Date("2026-10-05T17:00:00+01:00"),
			due_at: new Date("2026-10-12T17:00:00+01:00"),
		});
		await shop.copy({ label: "1234-XB" });
		return shop;
	}

	const money = {
		adjustment: {
			amountPence: 100,
			note: "Goodwill for the scratched disc. JB",
		},
		payment: { amountPence: 600 },
		memberNote: "Asked us to look out for the director's cut. JB",
	};

	test("records it all together: returns, Rentals, then the adjustment, then the payment, and the note", async () => {
		const shop = await withOverdueCopy();

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					returns: [{ copyLabel: "1234-XA", returnedDate: "2026-10-15" }],
					rentals: [
						{
							copyLabel: "1234-XB",
							rentalPricePence: 300,
							dueDate: "2026-10-22",
						},
					],
					...money,
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: true,
			balance: { state: "clear", pence: 0 },
		});
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			balance: { state: "clear", pence: 0 },
			balanceEntries: [
				{ kind: "payment", amountPence: 600 },
				{ kind: "adjustment", amountPence: 100 },
				{ kind: "charge", amountPence: -300 },
				{ kind: "charge", amountPence: -200 },
				{ kind: "opening", amountPence: -200 },
			],
			copiesOut: [{ copyLabel: "1234-XB" }],
			notes: [{ text: "Asked us to look out for the director's cut. JB" }],
		});
	});

	test("with a Rental refused records none of it", async () => {
		const shop = await withOverdueCopy();
		await shop.copy({ label: "1234-XC", state: "damaged" });

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					returns: [{ copyLabel: "1234-XA", returnedDate: "2026-10-15" }],
					rentals: [
						{
							copyLabel: "1234-XB",
							rentalPricePence: 300,
							dueDate: "2026-10-22",
						},
						{
							copyLabel: "1234-XC",
							rentalPricePence: 300,
							dueDate: "2026-10-22",
						},
					],
					...money,
				},
			}),
		);

		expect(confirmed).toMatchObject({ confirmed: false });
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			balance: { state: "owing", pence: 200 },
			balanceEntries: [{ kind: "opening" }],
			copiesOut: [{ copyLabel: "1234-XA" }],
			notes: [],
		});
	});
});

describe("ending a Rental as Never returned", () => {
	test("ends it with no return day, so the Copy is no longer Out, and retires the Copy, which can't go out again", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		const copy = await shop.copy({ label: "1234-XA" });
		await shop.rental(member, copy, {
			out_at: new Date("2026-08-01T17:00:00+01:00"),
			due_at: new Date("2026-08-08T17:00:00+01:00"),
		});

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					neverReturned: [{ copyLabel: "1234-XA" }],
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: true,
			balance: { state: "clear", pence: 0 },
		});
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			copiesOut: [],
			rentalHistory: [
				{
					copyLabel: "1234-XA",
					outDate: "2026-08-01",
					returnedDate: null,
					ending: "neverReturned",
				},
			],
			balanceEntries: [],
		});
		expect(
			await shop.call(() => findCopies({ data: { labels: "1234-XA" } })),
		).toMatchObject([
			{ line: { refusal: { refused: "notInStock", copyState: "Retired" } } },
		]);
	});

	test.each([
		["missing", "Missing"],
		["stolen", "Stolen"],
	] as const)("marks the Copy %s instead, if Staff choose", async (copyState, description) => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.rental(member, await shop.copy({ label: "1234-XA" }));

		await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					neverReturned: [{ copyLabel: "1234-XA", copyState }],
				},
			}),
		);

		expect(
			await shop.call(() => findCopies({ data: { labels: "1234-XA" } })),
		).toMatchObject([
			{
				line: { refusal: { refused: "notInStock", copyState: description } },
			},
		]);
	});

	test("charges what Staff chose, with their note as typed, as a Balance entry for the Rental", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.rental(
			member,
			await shop.copy({
				title: await shop.title({
					title_number: 1234,
					name: "Imaginary Picture",
				}),
				label: "1234-XA",
			}),
		);

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					neverReturned: [
						{
							copyLabel: "1234-XA",
							chargePence: 1_500,
							note: " Replacement copy. JB ",
						},
					],
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: true,
			balance: { state: "owing", pence: 1_500 },
		});
		expect(
			(await shop.call(() => memberPage({ data: { memberNumber: 4411 } })))
				?.balanceEntries,
		).toEqual([
			{
				kind: "charge",
				amountPence: -1_500,
				date: "2026-10-15",
				note: "Replacement copy. JB",
				rental: {
					titleNumber: 1234,
					titleName: "Imaginary Picture",
					copyLabel: "1234-XA",
				},
				balanceAfter: { state: "owing", pence: 1_500 },
			},
		]);
	});

	test.each([
		["£0", { chargePence: 0 }],
		["nothing", {}],
	])("charging %s with a note is refused, as the note would be lost, and records nothing", async (_, charge) => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.rental(member, await shop.copy({ label: "1234-XA" }));

		await expect(
			shop.call(() =>
				confirmVisit({
					data: {
						memberNumber: 4411,
						neverReturned: [
							{
								copyLabel: "1234-XA",
								...charge,
								note: "No charge, agreed with Dave. JB",
							},
						],
					},
				}),
			),
		).rejects.toThrow("Type the charge, or clear the charge's note.");
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			copiesOut: [{ copyLabel: "1234-XA" }],
			balanceEntries: [],
		});
	});

	test.each([
		["£0", { chargePence: 0, note: " " }],
		["nothing", {}],
	])("charging %s writes no Balance entry", async (_, charge) => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.rental(member, await shop.copy({ label: "1234-XA" }));

		await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					neverReturned: [{ copyLabel: "1234-XA", ...charge }],
				},
			}),
		);

		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			balance: { state: "clear" },
			balanceEntries: [],
			rentalHistory: [{ ending: "neverReturned" }],
		});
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
		await shop.rental(member, await shop.copy({ label: "1234-XA" }));
		await setUp(shop);

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					neverReturned: [
						{ copyLabel: "1234-XA", chargePence: 1_500 },
						{ copyLabel: "1234-XC" },
					],
				},
			}),
		);

		expect(confirmed).toEqual({
			confirmed: false,
			refusals: {
				returns: [],
				neverReturned: [
					{ copyLabel: "1234-XC", refusal: { refused: "notOut" } },
				],
				rentals: [],
			},
		});
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			copiesOut: [{ copyLabel: "1234-XA" }],
			rentalHistory: [{ copyLabel: "1234-XA", ending: null }],
			balanceEntries: [],
		});
	});
});

describe("a visit with a Never returned ending", () => {
	/**
	 * Member 4411 owing £2, with 1234-XA and 1234-XB, Copies of Title 1234, Out since 1 August, and
	 * 1234-XC to rent.
	 */
	async function withCopiesOut() {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.balanceEntry(member, -200);
		const title = await shop.title({ title_number: 1234 });
		for (const label of ["1234-XA", "1234-XB"]) {
			await shop.rental(member, await shop.copy({ title, label }), {
				out_at: new Date("2026-08-01T17:00:00+01:00"),
				due_at: new Date("2026-08-08T17:00:00+01:00"),
				overdue_rate_pence: 0,
			});
		}
		await shop.copy({ title, label: "1234-XC" });
		return shop;
	}

	/**
	 * 1234-XA brought back, with no Overdue fee, 1234-XB Never returned for £15, and 1234-XC
	 * rented.
	 */
	const visit = {
		returns: [{ copyLabel: "1234-XA", returnedDate: "2026-10-15" }],
		neverReturned: [
			{ copyLabel: "1234-XB", chargePence: 1_500, note: "Replacement. JB" },
		],
		rentals: [
			{ copyLabel: "1234-XC", rentalPricePence: 300, dueDate: "2026-10-22" },
		],
		payment: { amountPence: 2_000 },
	};

	test("records it with the rest of the visit", async () => {
		const shop = await withCopiesOut();

		const confirmed = await shop.call(() =>
			confirmVisit({ data: { memberNumber: 4411, ...visit } }),
		);

		expect(confirmed).toEqual({
			confirmed: true,
			balance: { state: "clear", pence: 0 },
		});
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			copiesOut: [{ copyLabel: "1234-XC" }],
			rentalHistory: [
				{ copyLabel: "1234-XC", ending: null },
				{ copyLabel: "1234-XB", ending: "neverReturned" },
				{ copyLabel: "1234-XA", ending: "returned" },
			],
		});
	});

	test("with a Rental refused records none of it: the Rental stays Out, its Copy in stock, and nothing is charged", async () => {
		const shop = await withCopiesOut();

		const confirmed = await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					...visit,
					rentals: [
						...visit.rentals,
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
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			balance: { state: "owing", pence: 200 },
			balanceEntries: [{ kind: "opening" }],
			copiesOut: [{ copyLabel: "1234-XA" }, { copyLabel: "1234-XB" }],
		});
		// Its Title's Copies, as typing its Title number offers them.
		expect(
			await shop.call(() => findCopies({ data: { labels: "1234" } })),
		).toMatchObject([
			{
				title: {
					copies: [
						{ copyLabel: "1234-XA", copyState: "In stock" },
						{ copyLabel: "1234-XB", copyState: "In stock" },
						{ copyLabel: "1234-XC", copyState: "In stock" },
					],
				},
			},
		]);
	});
});

describe("a Copy label typed to return it", () => {
	test("finds the Member it's Out to, typed as at the counter, so their page can open with it ready to book in", async () => {
		const shop = await testShop();
		const someone = await shop.member({ member_number: 4411 });
		const copy = await shop.copy({ label: "1234-XA" });
		await shop.rental(await shop.member(), copy, {
			out_at: new Date("2026-09-01T18:00:00+01:00"),
			returned_at: new Date("2026-09-05T10:00:00+01:00"),
			ending: "returned",
		});
		await shop.rental(someone, copy);

		const found = await shop.call(() =>
			findCopyOut({ data: { label: " 1234xa " } }),
		);

		expect(found).toEqual({
			found: "out",
			copyLabel: "1234-XA",
			memberNumber: 4411,
		});
	});

	test.each([
		[
			"was never rented",
			async (shop: TestShop) => {
				await shop.copy({ label: "1234-XA" });
			},
		],
		[
			"was returned",
			async (shop: TestShop) => {
				await shop.rental(
					await shop.member(),
					await shop.copy({ label: "1234-XA" }),
					{
						returned_at: new Date("2026-10-14T10:00:00+01:00"),
						ending: "returned",
					},
				);
			},
		],
		[
			"was Never returned",
			async (shop: TestShop) => {
				await shop.rental(
					await shop.member(),
					await shop.copy({ label: "1234-XA", state: "retired" }),
					{ ending: "never_returned" },
				);
			},
		],
	])("says a Copy that %s isn't Out, so it isn't booked in twice", async (_, setUp) => {
		const shop = await testShop();
		await setUp(shop);

		expect(
			await shop.call(() => findCopyOut({ data: { label: "1234-XA" } })),
		).toEqual({ found: "notOut", copyLabel: "1234-XA" });
	});

	test("says no Copy has a label no Copy has", async () => {
		const shop = await testShop();
		await shop.copy({ label: "1234-XA" });

		expect(
			await shop.call(() => findCopyOut({ data: { label: "1234-XQ" } })),
		).toEqual({ found: "none", copyLabel: "1234-XQ" });
	});

	test.each([
		["missing", "Missing"],
		["stolen", "Stolen"],
	])("offers a Copy that's %s, so isn't Out, back into stock, so a disc that turns up can be rented again", async (state, copyState) => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });
		await shop.rental(
			await shop.member(),
			await shop.copy({ label: "1234-XA", state }),
			{ ending: "never_returned" },
		);

		const found = await shop.call(() =>
			findCopyOut({ data: { label: "1234xa" } }),
		);
		await shop.call(() =>
			changeCopyState({
				data: { copyLabel: "1234-XA", copyState: "in_stock" },
			}),
		);

		expect(found).toEqual({
			found: "missingOrStolen",
			copyLabel: "1234-XA",
			copyState,
		});
		expect(
			await shop.call(() => findCopies({ data: { labels: "1234-XA" } })),
		).toMatchObject([{ line: { refusal: null } }]);
	});

	test.each([
		"damaged",
		"retired",
	])("says a Copy that's %s isn't Out, without offering it back into stock", async (state) => {
		const shop = await testShop();
		await shop.copy({ label: "1234-XA", state });

		expect(
			await shop.call(() => findCopyOut({ data: { label: "1234-XA" } })),
		).toEqual({ found: "notOut", copyLabel: "1234-XA" });
	});
});

describe("today", () => {
	test("is the day it is in Bristol by the shop's clock", async () => {
		const shop = await testShop();

		// Thursday 15 October, in the afternoon.
		expect(await shop.call(() => today())).toBe("2026-10-15");
	});

	test("is the next day in Bristol once it's past midnight there, while it's still the day before in UTC", async () => {
		const shop = await testShop();

		expect(
			await shop.call(() => today(), {
				now: new Date("2026-10-15T23:30:00Z"),
			}),
		).toBe("2026-10-16");
	});
});
