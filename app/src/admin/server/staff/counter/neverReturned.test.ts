import { describe, expect, test } from "vitest";
import { type TestShop, testShop } from "#/admin/testing/shop";
import { confirmVisit, findCopies } from "../counter";
import { memberPage } from "../members";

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
				dueDateMoves: [],
				noteChanges: [],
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
