import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import { memberPage } from "../members";

describe("the Member page", () => {
	test("shows the Member's details", async () => {
		const shop = await testShop();
		await shop.member({
			member_number: 4411,
			forenames: "Robin Jay",
			surname: "Testerton",
			address: "1 Made-Up Road\nBristol\nBS6 5XX",
			home_phone: "0117 496 0000",
			work_phone: null,
			mobile_phone: "07700 900123",
			email: "robin@example.com",
			join_date: "1998-03-14",
		});

		const page = await shop.call(() =>
			memberPage({ data: { memberNumber: 4411 } }),
		);

		expect(page).toMatchObject({
			memberNumber: 4411,
			forenames: "Robin Jay",
			surname: "Testerton",
			address: "1 Made-Up Road\nBristol\nBS6 5XX",
			homePhone: "0117 496 0000",
			workPhone: null,
			mobilePhone: "07700 900123",
			email: "robin@example.com",
			joinDate: "1998-03-14",
		});
	});

	test("isn't there for a Member number nobody has", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });

		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4412 } })),
		).toBeNull();
	});

	test.each([
		["owing", [-500, 150], { state: "owing", pence: 350 }],
		["in credit", [-500, 700], { state: "inCredit", pence: 200 }],
		["clear", [-500, 500], { state: "clear", pence: 0 }],
		["clear with no Balance entries", [], { state: "clear", pence: 0 }],
	])("shows a Balance %s", async (_, entries, balance) => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		const [opening, ...rest] = entries;
		if (opening !== undefined) {
			await shop.balanceEntry(member, opening);
		}
		for (const amount of rest) {
			await shop.balanceEntry(member, amount, { kind: "payment" });
		}

		const page = await shop.call(() =>
			memberPage({ data: { memberNumber: 4411 } }),
		);

		expect(page?.balance).toEqual(balance);
	});

	test("lists each Copy the Member has Out with its Title, Copy label, the day it went out, its Due date and its overdue rate", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		const original = await shop.title({
			title_number: 21789,
			name: "Imaginary Picture",
		});
		const sequel = await shop.title({
			title_number: 21790,
			name: "Imaginary Picture II",
		});
		const due = await shop.copy({ title: original, label: "21789-XA" });
		const dueLater = await shop.copy({
			title: sequel,
			label: "21790-A",
			format: "BLU",
		});
		await shop.rental(member, dueLater, {
			out_at: new Date("2026-10-13T19:00:00+01:00"),
			due_at: new Date("2026-10-20T19:00:00+01:00"),
			overdue_rate_pence: 100,
		});
		await shop.rental(member, due, {
			out_at: new Date("2026-10-14T12:00:00+01:00"),
			due_at: new Date("2026-10-17T12:00:00+01:00"),
			overdue_rate_pence: 200,
		});

		const page = await shop.call(() =>
			memberPage({ data: { memberNumber: 4411 } }),
		);

		expect(page?.copiesOut).toEqual([
			{
				titleNumber: 21789,
				titleName: "Imaginary Picture",
				copyLabel: "21789-XA",
				outDate: "2026-10-14",
				dueDate: "2026-10-17",
				overdueRatePence: 200,
				overdue: null,
				loanPeriodDays: 7,
			},
			{
				titleNumber: 21790,
				titleName: "Imaginary Picture II",
				copyLabel: "21790-A",
				outDate: "2026-10-13",
				dueDate: "2026-10-20",
				overdueRatePence: 100,
				overdue: null,
				loanPeriodDays: 7,
			},
		]);
	});

	test.each([
		["in the afternoon", "2026-10-15T14:30:00+01:00", "2026-10-15"],
		["just after midnight", "2026-10-16T00:05:00+01:00", "2026-10-16"],
	])("says which day it is in Bristol %s, the day each Copy Out is Overdue as of", async (_, now, today) => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });

		const page = await shop.call(
			() => memberPage({ data: { memberNumber: 4411 } }),
			{ now: new Date(now) },
		);

		expect(page?.today).toBe(today);
	});

	test.each([
		["summer time", "2026-10-17T23:30:00Z", "2026-10-18"],
		["winter time", "2026-11-17T23:30:00Z", "2026-11-17"],
	])("gives Due dates as days in Bristol in %s", async (_, dueAt, dueDate) => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.rental(member, await shop.copy(), { due_at: new Date(dueAt) });

		const page = await shop.call(() =>
			memberPage({ data: { memberNumber: 4411 } }),
		);

		expect(page?.copiesOut.map((copy) => copy.dueDate)).toEqual([dueDate]);
	});

	test("leaves out Copies returned, Never returned or Out to someone else", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		const someoneElse = await shop.member({ member_number: 4412 });
		const out = await shop.copy({ label: "21001-XA" });
		await shop.rental(member, out);
		await shop.rental(member, await shop.copy(), {
			returned_at: new Date("2026-10-12T10:00:00+01:00"),
			ending: "returned",
		});
		await shop.rental(member, await shop.copy(), { ending: "never_returned" });
		await shop.rental(someoneElse, await shop.copy());

		const page = await shop.call(() =>
			memberPage({ data: { memberNumber: 4411 } }),
		);

		expect(page?.copiesOut.map((copy) => copy.copyLabel)).toEqual(["21001-XA"]);
	});

	describe("a Copy Out", () => {
		test("two days past its Due date is Overdue, with the Rental's overdue rate for the day after the first", async () => {
			const shop = await testShop();
			const member = await shop.member({ member_number: 4411 });
			await shop.rental(member, await shop.copy(), {
				due_at: new Date("2026-10-13T19:00:00+01:00"),
				overdue_rate_pence: 200,
			});

			const page = await shop.call(() =>
				memberPage({ data: { memberNumber: 4411 } }),
			);

			expect(page?.copiesOut.map((copy) => copy.overdue)).toEqual([
				{ days: 2, feePence: 200 },
			]);
		});

		test.each([
			[
				"on its Due date, at any hour, isn't Overdue",
				"2026-10-15T00:30:00+01:00",
				null,
			],
			[
				"the day after its Due date is one day Overdue, with no fee",
				"2026-10-14T09:00:00+01:00",
				{ days: 1, feePence: 0 },
			],
			[
				"well past its Due date is Overdue, with its fee capped at £50",
				"2026-07-01T19:00:00+01:00",
				{ days: 106, feePence: 5000 },
			],
		])("%s", async (_, dueAt, overdue) => {
			const shop = await testShop();
			const member = await shop.member({ member_number: 4411 });
			await shop.rental(member, await shop.copy(), {
				out_at: new Date("2026-06-24T19:00:00+01:00"),
				due_at: new Date(dueAt),
				overdue_rate_pence: 200,
			});

			const page = await shop.call(() =>
				memberPage({ data: { memberNumber: 4411 } }),
			);

			expect(page?.copiesOut.map((copy) => copy.overdue)).toEqual([overdue]);
		});

		test("is Overdue from midnight in Bristol after its Due date", async () => {
			const shop = await testShop();
			const member = await shop.member({ member_number: 4411 });
			await shop.rental(member, await shop.copy(), {
				due_at: new Date("2026-10-15T19:00:00+01:00"),
			});

			const overdueAt = async (now: string) =>
				(
					await shop.call(() => memberPage({ data: { memberNumber: 4411 } }), {
						now: new Date(now),
					})
				)?.copiesOut[0]?.overdue;

			// Midnight in Bristol is 23:00 UTC in summer time.
			expect(await overdueAt("2026-10-15T22:59:00Z")).toBeNull();
			expect(await overdueAt("2026-10-15T23:00:00Z")).toEqual({
				days: 1,
				feePence: 0,
			});
		});

		test("with no Due date, as some imported Rentals have, is never Overdue", async () => {
			const shop = await testShop();
			const member = await shop.member({ member_number: 4411 });
			await shop.rental(member, await shop.copy(), {
				out_at: new Date("2019-03-02T15:00:00Z"),
				due_at: null,
				provenance: "legacy_2001_onwards",
			});

			const page = await shop.call(() =>
				memberPage({ data: { memberNumber: 4411 } }),
			);

			expect(page?.copiesOut).toMatchObject([{ dueDate: null, overdue: null }]);
		});
	});

	describe("the rental history", () => {
		test("lists every Rental of the Member's, newest first, with its dates and how it ended", async () => {
			const shop = await testShop();
			const member = await shop.member({ member_number: 4411 });
			const someoneElse = await shop.member({ member_number: 4412 });
			const title = await shop.title({
				title_number: 21789,
				name: "Imaginary Picture",
			});
			const sequel = await shop.title({
				title_number: 21790,
				name: "Imaginary Picture II",
			});
			await shop.rental(member, await shop.copy({ title, label: "21789-XA" }), {
				out_at: new Date("2026-09-01T18:00:00+01:00"),
				due_at: new Date("2026-09-08T18:00:00+01:00"),
				returned_at: new Date("2026-09-07T10:00:00+01:00"),
				ending: "returned",
			});
			await shop.rental(
				member,
				await shop.copy({ title: sequel, label: "21790-A", format: "BLU" }),
				{
					out_at: new Date("2026-10-10T11:00:00+01:00"),
					due_at: new Date("2026-10-17T11:00:00+01:00"),
				},
			);
			await shop.rental(member, await shop.copy({ title, label: "21789-XB" }), {
				out_at: new Date("2026-09-20T18:00:00+01:00"),
				due_at: new Date("2026-09-27T18:00:00+01:00"),
				ending: "never_returned",
			});
			await shop.rental(someoneElse, await shop.copy({ title }));

			const page = await shop.call(() =>
				memberPage({ data: { memberNumber: 4411 } }),
			);

			expect(page?.rentalHistory).toEqual([
				{
					titleNumber: 21790,
					titleName: "Imaginary Picture II",
					copyLabel: "21790-A",
					outDate: "2026-10-10",
					dueDate: "2026-10-17",
					returnedDate: null,
					ending: null,
					notes: [],
				},
				{
					titleNumber: 21789,
					titleName: "Imaginary Picture",
					copyLabel: "21789-XB",
					outDate: "2026-09-20",
					dueDate: "2026-09-27",
					returnedDate: null,
					ending: "neverReturned",
					notes: [],
				},
				{
					titleNumber: 21789,
					titleName: "Imaginary Picture",
					copyLabel: "21789-XA",
					outDate: "2026-09-01",
					dueDate: "2026-09-08",
					returnedDate: "2026-09-07",
					ending: "returned",
					notes: [],
				},
			]);
		});

		test("lists imported Rentals whose Copy is no longer in the catalogue with their Title and the Copy label as legacy wrote it", async () => {
			const shop = await testShop();
			const member = await shop.member({ member_number: 4411 });
			const title = await shop.title({
				title_number: 1234,
				name: "Imaginary Picture",
			});
			await shop.rental(member, await shop.copy({ title, label: "1234-XA" }), {
				out_at: new Date("2026-09-01T18:00:00+01:00"),
				due_at: new Date("2026-09-08T18:00:00+01:00"),
				returned_at: new Date("2026-09-07T10:00:00+01:00"),
				ending: "returned",
			});
			await shop.importedRental(member, title, {
				copy_label: "1234-B",
				out_at: new Date("1999-02-12T17:00:00Z"),
				due_at: null,
				returned_at: new Date("1999-02-14T10:00:00Z"),
				ending: "returned",
				rental_price_pence: null,
				overdue_rate_pence: null,
				provenance: "legacy_pre_2001",
			});

			const page = await shop.call(() =>
				memberPage({ data: { memberNumber: 4411 } }),
			);

			expect(page?.rentalHistory).toMatchObject([
				{ copyLabel: "1234-XA" },
				{
					titleNumber: 1234,
					titleName: "Imaginary Picture",
					copyLabel: "1234-B",
					outDate: "1999-02-12",
					dueDate: null,
					returnedDate: "1999-02-14",
					ending: "returned",
				},
			]);
		});

		test("shows the notes about each Rental with it, in the order they were written", async () => {
			const shop = await testShop();
			const member = await shop.member({ member_number: 4411 });
			const scratched = await shop.rental(member, await shop.copy(), {
				out_at: new Date("2026-09-01T18:00:00+01:00"),
				due_at: new Date("2026-09-08T18:00:00+01:00"),
				returned_at: new Date("2026-09-07T10:00:00+01:00"),
				ending: "returned",
			});
			await shop.rental(member, await shop.copy());
			await shop.note(
				{ rental: scratched },
				{
					text: "Scratched on return. JT",
					created_at: new Date("2026-09-07T10:05:00+01:00"),
				},
			);
			await shop.note(
				{ rental: scratched },
				{
					text: "Case cracked going out. JT",
					created_at: new Date("2026-09-01T18:01:00+01:00"),
				},
			);
			await shop.note({ member }, { text: "Prefers Blu-ray. JT" });

			const page = await shop.call(() =>
				memberPage({ data: { memberNumber: 4411 } }),
			);

			expect(page?.rentalHistory.map((rental) => rental.notes)).toEqual([
				[],
				[
					{ text: "Case cracked going out. JT", writtenDate: "2026-09-01" },
					{ text: "Scratched on return. JT", writtenDate: "2026-09-07" },
				],
			]);
		});
	});

	test("lists the notes about the Member, newest first, then those whose date isn't known, each with its identity and the day it was last edited, if ever", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		const someoneElse = await shop.member({ member_number: 4412 });
		const bluRay = await shop.note(
			{ member },
			{
				text: "Prefers Blu-ray. JT",
				created_at: new Date("2019-05-04T12:00:00Z"),
			},
		);
		const cardLost = await shop.note(
			{ member },
			{
				text: "Card lost, new one given. Edit: found it. JT",
				created_at: null,
				edited_at: new Date("2026-10-14T23:30:00Z"),
			},
		);
		const movedHouse = await shop.note(
			{ member },
			{
				text: "Moved house, address changed. AB",
				created_at: new Date("2026-10-14T23:30:00Z"),
				expires_at: new Date("2026-11-01T00:00:00Z"),
			},
		);
		await shop.note(
			{ rental: await shop.rental(member, await shop.copy()) },
			{ text: "Scratched on return. JT" },
		);
		await shop.note({ member: someoneElse }, { text: "Not this Member's." });

		const page = await shop.call(() =>
			memberPage({ data: { memberNumber: 4411 } }),
		);

		expect(page?.notes).toEqual([
			{
				id: movedHouse.id,
				text: "Moved house, address changed. AB",
				writtenDate: "2026-10-15",
				editedDate: null,
			},
			{
				id: bluRay.id,
				text: "Prefers Blu-ray. JT",
				writtenDate: "2019-05-04",
				editedDate: null,
			},
			{
				id: cardLost.id,
				text: "Card lost, new one given. Edit: found it. JT",
				writtenDate: null,
				editedDate: "2026-10-15",
			},
		]);
	});

	test("lists the Member's Balance entries newest first, with the Balance after each, ending at their Balance", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		const someoneElse = await shop.member({ member_number: 4412 });
		await shop.balanceEntry(member, -1250, {
			kind: "opening",
			occurred_at: new Date("2026-10-01T03:00:00+01:00"),
		});
		await shop.balanceEntry(member, 100, {
			kind: "adjustment",
			occurred_at: new Date("2026-10-08T12:00:00+01:00"),
			note: "Goodwill credit: scratched disc. JT",
		});
		await shop.balanceEntry(member, -300, {
			kind: "charge",
			occurred_at: new Date("2026-10-05T17:00:00+01:00"),
		});
		await shop.balanceEntry(member, 2000, {
			kind: "payment",
			occurred_at: new Date("2026-10-05T17:00:00+01:00"),
		});
		await shop.balanceEntry(someoneElse, -900);

		const page = await shop.call(() =>
			memberPage({ data: { memberNumber: 4411 } }),
		);

		expect(page?.balanceEntries).toEqual([
			{
				kind: "adjustment",
				amountPence: 100,
				date: "2026-10-08",
				note: "Goodwill credit: scratched disc. JT",
				rental: null,
				balanceAfter: { state: "inCredit", pence: 550 },
			},
			{
				kind: "payment",
				amountPence: 2000,
				date: "2026-10-05",
				note: null,
				rental: null,
				balanceAfter: { state: "inCredit", pence: 450 },
			},
			{
				kind: "charge",
				amountPence: -300,
				date: "2026-10-05",
				note: null,
				rental: null,
				balanceAfter: { state: "owing", pence: 1550 },
			},
			{
				kind: "opening",
				amountPence: -1250,
				date: "2026-10-01",
				note: null,
				rental: null,
				balanceAfter: { state: "owing", pence: 1250 },
			},
		]);
		expect(page?.balance).toEqual({ state: "inCredit", pence: 550 });
	});

	test("lists a Member's notes whatever their imported expiry dates", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.note(
			{ member },
			{
				text: "Owes for a lost case.",
				created_at: new Date("2004-01-10T12:00:00Z"),
				expires_at: new Date("2004-06-30T00:00:00+01:00"),
			},
		);

		const page = await shop.call(() =>
			memberPage({ data: { memberNumber: 4411 } }),
		);

		expect(page?.notes).toMatchObject([
			{ text: "Owes for a lost case.", writtenDate: "2004-01-10" },
		]);
	});
});
