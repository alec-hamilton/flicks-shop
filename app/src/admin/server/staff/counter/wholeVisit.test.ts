import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import { confirmVisit } from "../counter";
import { memberPage } from "../members";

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
