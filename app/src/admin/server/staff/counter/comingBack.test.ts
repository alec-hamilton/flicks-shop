import { describe, expect, test } from "vitest";
import { type TestMember, type TestShop, testShop } from "#/admin/testing/shop";
import { confirmVisit, findCopies } from "../counter";
import { memberPage } from "../members";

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
				dueDateMoves: [],
				noteChanges: [],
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
				dueDateMoves: [],
				noteChanges: [],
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
				dueDateMoves: [],
				noteChanges: [],
			},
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
				dueDateMoves: [],
				noteChanges: [],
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
				dueDateMoves: [],
				noteChanges: [],
			},
		});
	});
});
