import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import { confirmVisit } from "../counter";
import { memberPage } from "../members";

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
		).toMatchObject([
			{
				text: "Moving house in November: check the address. JB",
				writtenDate: "2026-10-15",
				editedDate: null,
			},
			{ text: "Prefers Blu-ray.", writtenDate: "2026-09-01" },
		]);
	});
});
