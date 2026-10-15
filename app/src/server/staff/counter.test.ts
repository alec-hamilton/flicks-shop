import { describe, expect, test } from "vitest";
import { type TestShop, testShop } from "#/testing/shop";
import { confirmVisit, findCopies } from "./counter";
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

	test("refuses a Copy Out to another Member, with who has it and since when", async () => {
		const shop = await testShop();
		const someoneElse = await shop.member({
			member_number: 4412,
			forenames: "Alex",
			surname: "Madeupson",
		});
		const copy = await shop.copy({ label: "1234-XA" });
		await shop.rental(someoneElse, copy, {
			out_at: new Date("2026-10-10T11:00:00+01:00"),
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
				dueDate: "2026-10-22",
				overdue: null,
			},
			{
				titleNumber: 21789,
				titleName: "Imaginary Picture",
				copyLabel: "21789-A",
				dueDate: "2026-10-29",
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
			refusals: [{ copyLabel: "1234-XQ", refusal: { refused: "noSuchCopy" } }],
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
			refusals: [{ copyLabel: "1234-XA", refusal: { refused: "out" } }],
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
			refusals: [
				{ copyLabel: "1234-XA", refusal: { refused: "dueBeforeToday" } },
			],
		});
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
			refusals: [{ copyLabel: "1234-XB", refusal }],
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
