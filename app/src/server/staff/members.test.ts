import { describe, expect, test } from "vitest";
import { testShop } from "#/testing/shop";
import {
	addMember,
	findMember,
	memberPage,
	suggestedMemberNumber,
	updateMember,
} from "./members";

describe("finding a Member", () => {
	test("by their Member number opens that Member", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 4410 });
		await shop.member({ member_number: 4411 });

		const found = await shop.call(() =>
			findMember({ data: { query: "4411" } }),
		);

		expect(found).toEqual({ found: "one", memberNumber: 4411 });
	});

	test("ignores spaces around the Member number", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });

		const found = await shop.call(() =>
			findMember({ data: { query: " 4411 " } }),
		);

		expect(found).toEqual({ found: "one", memberNumber: 4411 });
	});

	test.each([
		["0", 0],
		["below 0", -12],
	])("by a Member number of %s, as imported Members have, opens that Member", async (_, memberNumber) => {
		const shop = await testShop();
		await shop.member({ member_number: memberNumber });
		await shop.member({ member_number: 4411 });

		const found = await shop.call(() =>
			findMember({ data: { query: String(memberNumber) } }),
		);

		expect(found).toEqual({ found: "one", memberNumber });
	});

	test.each([
		["a Member number nobody has", "4412"],
		["a number bigger than any Member number could be", "99999999999"],
		["a Member number's digits spaced apart", "44 11"],
		["nothing", ""],
	])("by %s finds nobody", async (_, query) => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });

		const found = await shop.call(() => findMember({ data: { query } }));

		expect(found).toEqual({ found: "none" });
	});

	test("by words of their name opens the one Member they match", async () => {
		const shop = await testShop();
		await shop.member({
			member_number: 4411,
			forenames: "Robin Jay",
			surname: "Testerton",
		});
		await shop.member({ forenames: "Robin", surname: "Madeupson" });

		const found = await shop.call(() =>
			findMember({ data: { query: "Robin Testerton" } }),
		);

		expect(found).toEqual({ found: "one", memberNumber: 4411 });
	});

	test.each([
		["with accents typed without them", "Zoë", "Brontë", "zoe BRONTE"],
		["without accents typed with them", "Zoe", "Bronte", "ZOË brontë"],
		["with letters accents don't cover", "Søren", "Æbelø", "soren aebelo"],
	])("by a name %s finds them", async (_, forenames, surname, query) => {
		const shop = await testShop();
		await shop.member({ member_number: 4411, forenames, surname });
		await shop.member({ forenames: "Zack", surname: "Brontesson" });

		const found = await shop.call(() => findMember({ data: { query } }));

		expect(found).toEqual({ found: "one", memberNumber: 4411 });
	});

	describe("by words", () => {
		const robin = {
			member_number: 4411,
			forenames: "Robin",
			surname: "Testerton",
			address: "1 Made-Up Road\nBristol\nBS6 5XX",
			email: "rj_t@example.org",
		};

		test.each([
			["their forenames and surname", "robin testerton"],
			["part of their surname", "tester"],
			["their name and postcode", "robin bs6 5xx"],
			["their street", "made-up road"],
			["their email", "RJ_T@example.org"],
			["their name and email", "testerton rj_t@"],
			["their name typed surname first, with a comma", "Testerton, Robin"],
		])("matching %s finds them", async (_, query) => {
			const shop = await testShop();
			await shop.member(robin);
			await shop.member({ forenames: "Sam", surname: "Madeupson" });

			const found = await shop.call(() => findMember({ data: { query } }));

			expect(found).toEqual({ found: "one", memberNumber: 4411 });
		});

		test.each([
			["one of which matches nothing of theirs", "robin smith"],
			["that match only across their forenames and surname", "robintesterton"],
			["with a wildcard their email doesn't have", "rj%t@example.org"],
		])("%s find nobody", async (_, query) => {
			const shop = await testShop();
			await shop.member(robin);

			const found = await shop.call(() => findMember({ data: { query } }));

			expect(found).toEqual({ found: "none" });
		});
	});

	describe("by phone number", () => {
		test.each([
			["typed with spaces", { mobile_phone: "07700900123" }, "07700 900123"],
			["stored with spaces", { mobile_phone: "07700 900123" }, "07700900123"],
			[
				"typed with punctuation",
				{ home_phone: "0117 496 0000" },
				"(0117) 496-0000",
			],
			[
				"typed with a dash between spaces",
				{ mobile_phone: "07700 900123" },
				"07700 - 900123",
			],
			["in part", { work_phone: "0117-496-0999" }, "4960999"],
			[
				"in part, with a name",
				{ mobile_phone: "07700 900123" },
				"robin 900 123",
			],
		])("%s finds them", async (_, phones, query) => {
			const shop = await testShop();
			await shop.member({
				member_number: 4411,
				forenames: "Robin",
				home_phone: null,
				work_phone: null,
				mobile_phone: null,
				...phones,
			});
			await shop.member({ forenames: "Robin", mobile_phone: "07700 900999" });

			const found = await shop.call(() => findMember({ data: { query } }));

			expect(found).toEqual({ found: "one", memberNumber: 4411 });
		});

		test("doesn't match a house number", async () => {
			const shop = await testShop();
			await shop.member({
				member_number: 4411,
				forenames: "Robin",
				address: "12 Made-Up Road\nBristol",
			});
			await shop.member({
				forenames: "Robin",
				address: "3 Imaginary Lane\nBristol",
				mobile_phone: "07700 900120",
			});

			const found = await shop.call(() =>
				findMember({ data: { query: "robin 12" } }),
			);

			expect(found).toEqual({ found: "one", memberNumber: 4411 });
		});

		test("doesn't match digits across two of a Member's phone numbers", async () => {
			const shop = await testShop();
			await shop.member({
				home_phone: "0117 496 0000",
				work_phone: null,
				mobile_phone: "07700 900123",
			});

			const found = await shop.call(() =>
				findMember({ data: { query: "000007700" } }),
			);

			expect(found).toEqual({ found: "none" });
		});

		test("by its start, with its 0, isn't read as a Member number", async () => {
			const shop = await testShop();
			await shop.member({ member_number: 117 });
			await shop.member({ member_number: 4411, home_phone: "0117 496 0000" });

			const found = await shop.call(() =>
				findMember({ data: { query: "0117" } }),
			);

			expect(found).toEqual({ found: "one", memberNumber: 4411 });
		});
	});

	test("by a Member number opens that Member, though other Members' phone numbers have its digits", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 9001, mobile_phone: null });
		await shop.member({ mobile_phone: "07700 900123" });

		const found = await shop.call(() =>
			findMember({ data: { query: "9001" } }),
		);

		expect(found).toEqual({ found: "one", memberNumber: 9001 });
	});

	test("matching several Members lists them by name, with enough to tell them apart", async () => {
		const shop = await testShop();
		await shop.member({
			member_number: 4411,
			forenames: "Robin",
			surname: "Testerton",
			address: "1 Made-Up Road\nBristol",
			mobile_phone: "07700 900123",
			home_phone: null,
			work_phone: null,
		});
		await shop.member({
			member_number: 4412,
			forenames: "Alex",
			surname: "Testerton",
			address: null,
			mobile_phone: null,
			home_phone: "0117 496 0000",
			work_phone: "0117 496 0999",
		});
		await shop.member({
			member_number: 4405,
			forenames: "Robin",
			surname: "Testerton",
			address: "9 Imaginary Lane\nBristol",
			mobile_phone: null,
			home_phone: null,
			work_phone: null,
		});
		await shop.member({ forenames: "Robin", surname: "Madeupson" });

		const found = await shop.call(() =>
			findMember({ data: { query: "testerton" } }),
		);

		expect(found).toEqual({
			found: "several",
			members: [
				{
					memberNumber: 4412,
					forenames: "Alex",
					surname: "Testerton",
					address: null,
					phones: ["0117 496 0000", "0117 496 0999"],
				},
				{
					memberNumber: 4405,
					forenames: "Robin",
					surname: "Testerton",
					address: "9 Imaginary Lane\nBristol",
					phones: [],
				},
				{
					memberNumber: 4411,
					forenames: "Robin",
					surname: "Testerton",
					address: "1 Made-Up Road\nBristol",
					phones: ["07700 900123"],
				},
			],
		});
	});

	test("matching 50 Members lists them all", async () => {
		const shop = await testShop();
		for (let i = 0; i < 50; i++) {
			await shop.member({ surname: "Testerton" });
		}

		const found = await shop.call(() =>
			findMember({ data: { query: "testerton" } }),
		);

		expect(found.found === "several" && found.members).toHaveLength(50);
	});

	test("matching more than 50 Members asks Staff to narrow the search", async () => {
		const shop = await testShop();
		for (let i = 0; i < 51; i++) {
			await shop.member({ surname: "Testerton" });
		}

		const found = await shop.call(() =>
			findMember({ data: { query: "testerton" } }),
		);

		expect(found).toEqual({ found: "tooMany" });
	});
});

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
			},
			{
				titleNumber: 21790,
				titleName: "Imaginary Picture II",
				copyLabel: "21790-A",
				outDate: "2026-10-13",
				dueDate: "2026-10-20",
				overdueRatePence: 100,
				overdue: null,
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

	test("lists the notes about the Member, newest first, then those whose date isn't known", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		const someoneElse = await shop.member({ member_number: 4412 });
		await shop.note(
			{ member },
			{
				text: "Prefers Blu-ray. JT",
				created_at: new Date("2019-05-04T12:00:00Z"),
			},
		);
		await shop.note(
			{ member },
			{ text: "Card lost, new one given.", created_at: null },
		);
		await shop.note(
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
			{ text: "Moved house, address changed. AB", writtenDate: "2026-10-15" },
			{ text: "Prefers Blu-ray. JT", writtenDate: "2019-05-04" },
			{ text: "Card lost, new one given.", writtenDate: null },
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

		expect(page?.notes).toEqual([
			{ text: "Owes for a lost case.", writtenDate: "2004-01-10" },
		]);
	});
});

describe("adding a Member", () => {
	const robin = {
		forenames: "Robin Jay",
		surname: "Testerton",
		address: "1 Made-Up Road\nBristol\nBS6 5XX",
		mobilePhone: "07700 900123",
		email: "robin@example.com",
	};

	test("saves them, joined today, ready to open their page", async () => {
		const shop = await testShop();

		const added = await shop.call(() =>
			addMember({ data: { memberNumber: 64184, ...robin } }),
		);

		expect(added).toEqual({ added: true, memberNumber: 64184 });
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 64184 } })),
		).toEqual({
			memberNumber: 64184,
			forenames: "Robin Jay",
			surname: "Testerton",
			address: "1 Made-Up Road\nBristol\nBS6 5XX",
			homePhone: null,
			workPhone: null,
			mobilePhone: "07700 900123",
			email: "robin@example.com",
			joinDate: "2026-10-15",
			balance: { state: "clear", pence: 0 },
			today: "2026-10-15",
			balanceEntries: [],
			copiesOut: [],
			rentalHistory: [],
			notes: [],
		});
	});

	test.each([
		[
			"just after midnight in summer time",
			"2026-10-15T23:30:00Z",
			"2026-10-16",
		],
		[
			"just before midnight in winter time",
			"2026-11-15T23:30:00Z",
			"2026-11-15",
		],
	])("gives them the day in Bristol %s as their join date", async (_, now, joinDate) => {
		const shop = await testShop();

		await shop.call(
			() => addMember({ data: { memberNumber: 64184, ...robin } }),
			{ now: new Date(now) },
		);

		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 64184 } })),
		).toMatchObject({ joinDate });
	});

	test("refuses a Member number already used, saving nothing", async () => {
		const shop = await testShop();
		await shop.member({
			member_number: 64184,
			forenames: "Alex",
			surname: "Madeupson",
		});

		const added = await shop.call(() =>
			addMember({ data: { memberNumber: 64184, ...robin } }),
		);

		expect(added).toEqual({ added: false });
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 64184 } })),
		).toMatchObject({ forenames: "Alex", surname: "Madeupson" });
		expect(
			await shop.call(() => findMember({ data: { query: "Testerton" } })),
		).toEqual({ found: "none" });
	});

	test("saves a mobile left blank as none, and trims what's typed", async () => {
		const shop = await testShop();

		await shop.call(() =>
			addMember({
				data: {
					memberNumber: 64184,
					forenames: " Robin ",
					surname: "Testerton\t",
					address: "\n1 Made-Up Road\nBristol \n",
					mobilePhone: " ",
					email: " robin@example.com\n",
				},
			}),
		);

		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 64184 } })),
		).toMatchObject({
			forenames: "Robin",
			surname: "Testerton",
			address: "1 Made-Up Road\nBristol",
			mobilePhone: null,
			email: "robin@example.com",
		});
	});

	test.each([
		["of 10 digits", "07700 90012"],
		["of 15 digits", "+44 7700 900123 456"],
		["starting with a +", "+447700900123"],
		["spaced however it's typed", " 0 7700 900 123 "],
	])("takes a mobile %s", async (_, mobilePhone) => {
		const shop = await testShop();

		const added = await shop.call(() =>
			addMember({ data: { memberNumber: 64184, ...robin, mobilePhone } }),
		);

		expect(added).toEqual({ added: true, memberNumber: 64184 });
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 64184 } })),
		).toMatchObject({ mobilePhone: mobilePhone.trim() });
	});

	test.each([
		["with no forenames", { forenames: " " }],
		["with no surname", { surname: " " }],
		["with no address", { address: " \n " }],
		["with no email", { email: " " }],
		["with an email missing its @", { email: "robin.example.com" }],
		["with an email missing its domain's ending", { email: "robin@example" }],
		["with two emails", { email: "robin@example.com, alex@example.com" }],
		["with a mobile of 9 digits", { mobilePhone: "07700 9001" }],
		["with a mobile of 16 digits", { mobilePhone: "+44 7700 900123 4567" }],
		["with a mobile with a letter in it", { mobilePhone: "07700 9OO123" }],
		["with a mobile with a + inside it", { mobilePhone: "07700 +900123" }],
		["with a mobile in brackets", { mobilePhone: "(07700) 900123" }],
		["with a mobile in hyphens", { mobilePhone: "07700-900-123" }],
		["with Member number 0", { memberNumber: 0 }],
		["with a Member number below 0", { memberNumber: -64184 }],
	])("refuses a Member %s, saving nothing", async (_, refused) => {
		const shop = await testShop();
		const member = { memberNumber: 64184, ...robin, ...refused };

		await expect(
			shop.call(() => addMember({ data: member })),
		).rejects.toThrow();

		expect(
			await shop.call(() =>
				findMember({ data: { query: String(member.memberNumber) } }),
			),
		).toEqual({ found: "none" });
	});
});

describe("the suggested Member number", () => {
	test("is one more than the Member number of the Member who joined most recently", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 64190, join_date: "2026-09-30" });
		await shop.member({ member_number: 64183, join_date: "2026-10-14" });
		await shop.member({ member_number: 64100, join_date: "2026-10-01" });

		expect(await shop.call(() => suggestedMemberNumber())).toBe(64184);
	});

	test("among Members who joined the same day, follows the one added last, by internal key", async () => {
		const shop = await testShop();
		await shop.member({ id: 4, member_number: 64190, join_date: "2026-10-13" });
		await shop.member({ id: 9, member_number: 64183, join_date: "2026-10-14" });
		await shop.member({
			id: 12,
			member_number: 64179,
			join_date: "2026-10-14",
		});

		expect(await shop.call(() => suggestedMemberNumber())).toBe(64180);
	});

	test("passes over imported Members with no join date", async () => {
		const shop = await testShop();
		await shop.member({ id: 5, member_number: 64183, join_date: "2026-10-14" });
		await shop.member({ id: 9, member_number: 70000, join_date: null });

		expect(await shop.call(() => suggestedMemberNumber())).toBe(64184);
	});

	test("skips Member numbers already used", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 64183, join_date: "2026-10-14" });
		await shop.member({ member_number: 64184, join_date: "2009-06-01" });
		await shop.member({ member_number: 64185, join_date: "1999-02-11" });
		await shop.member({ member_number: 64187, join_date: "2012-08-20" });

		expect(await shop.call(() => suggestedMemberNumber())).toBe(64186);
	});

	test("isn't thrown by typing-error Member numbers over 1,000,000", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 1_064_184, join_date: "2026-10-01" });
		await shop.member({ member_number: 6_418_300, join_date: "2015-03-09" });
		await shop.member({ member_number: 64183, join_date: "2026-10-14" });

		expect(await shop.call(() => suggestedMemberNumber())).toBe(64184);
	});

	test("follows the Member added last, with whatever Member number Staff gave them", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 64183, join_date: "2026-10-15" });
		await shop.call(() =>
			addMember({
				data: {
					memberNumber: 70000,
					forenames: "Robin",
					surname: "Testerton",
					address: "1 Made-Up Road\nBristol",
					mobilePhone: "",
					email: "robin@example.com",
				},
			}),
		);

		expect(await shop.call(() => suggestedMemberNumber())).toBe(70001);
	});

	test("is 1 when there are no Members", async () => {
		const shop = await testShop();

		expect(await shop.call(() => suggestedMemberNumber())).toBe(1);
	});
});

describe("updating a Member", () => {
	test("changes their name, address, mobile and email, and nothing else", async () => {
		const shop = await testShop();
		const member = await shop.member({
			member_number: 4411,
			forenames: "Robin",
			surname: "Testerton",
			address: "1 Made-Up Road\nBristol",
			home_phone: "0117 496 0000",
			work_phone: "0117 496 0999",
			mobile_phone: "07700 900123",
			email: "robin@example.com",
			join_date: "1998-03-14",
		});
		await shop.balanceEntry(member, -350);

		const updated = await shop.call(() =>
			updateMember({
				data: {
					memberNumber: 4411,
					forenames: "Robin Jay",
					surname: "Madeupson",
					address: "9 Imaginary Lane\nBristol\nBS6 5XX",
					mobilePhone: "07700 900456",
					email: "rjm@example.org",
				},
			}),
		);

		expect(updated).toEqual({ updated: true });
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toEqual({
			memberNumber: 4411,
			forenames: "Robin Jay",
			surname: "Madeupson",
			address: "9 Imaginary Lane\nBristol\nBS6 5XX",
			homePhone: "0117 496 0000",
			workPhone: "0117 496 0999",
			mobilePhone: "07700 900456",
			email: "rjm@example.org",
			joinDate: "1998-03-14",
			balance: { state: "owing", pence: 350 },
			today: "2026-10-15",
			balanceEntries: [
				{
					kind: "opening",
					amountPence: -350,
					date: "2026-10-01",
					note: null,
					rental: null,
					balanceAfter: { state: "owing", pence: 350 },
				},
			],
			copiesOut: [],
			rentalHistory: [],
			notes: [],
		});
	});

	test("saves details left blank as none, and trims what's typed", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });

		await shop.call(() =>
			updateMember({
				data: {
					memberNumber: 4411,
					forenames: "",
					surname: " Testerton ",
					address: " ",
					mobilePhone: "07700 900456\n",
					email: "",
				},
			}),
		);

		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			forenames: null,
			surname: "Testerton",
			address: null,
			mobilePhone: "07700 900456",
			email: null,
		});
	});

	test("refuses details with neither forenames nor surname, changing nothing", async () => {
		const shop = await testShop();
		await shop.member({
			member_number: 4411,
			forenames: "Robin",
			surname: "Testerton",
			email: "robin@example.com",
		});

		await expect(
			shop.call(() =>
				updateMember({
					data: {
						memberNumber: 4411,
						forenames: "",
						surname: " ",
						address: "",
						mobilePhone: "",
						email: "rjm@example.org",
					},
				}),
			),
		).rejects.toThrow();

		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			forenames: "Robin",
			surname: "Testerton",
			email: "robin@example.com",
		});
	});

	test("changes nobody for a Member number nobody has", async () => {
		const shop = await testShop();
		await shop.member({
			member_number: 4411,
			forenames: "Robin",
			surname: "Testerton",
		});

		const updated = await shop.call(() =>
			updateMember({
				data: {
					memberNumber: 4412,
					forenames: "Alex",
					surname: "Madeupson",
					address: "",
					mobilePhone: "",
					email: "",
				},
			}),
		);

		expect(updated).toEqual({ updated: false });
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({ forenames: "Robin", surname: "Testerton" });
	});

	test("needs no address, email or mobile, so Members with none, or who ask for one to go, stay editable", async () => {
		const shop = await testShop();
		await shop.member({
			member_number: 4411,
			address: null,
			mobile_phone: "07700 900456",
			email: "robin@example.com",
		});

		const updated = await shop.call(() =>
			updateMember({
				data: {
					memberNumber: 4411,
					forenames: "Robin",
					surname: "Testerton",
					address: "",
					mobilePhone: " ",
					email: "",
				},
			}),
		);

		expect(updated).toEqual({ updated: true });
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			forenames: "Robin",
			address: null,
			mobilePhone: null,
			email: null,
		});
	});

	test.each<[string, { email?: string; mobilePhone?: string }]>([
		["two emails", { email: "robin@example.com, alex@example.com" }],
		["an email missing its @", { email: "robin.example.com" }],
		["a mobile with words in it", { mobilePhone: "07700 900456 evenings" }],
		["a mobile of 9 digits", { mobilePhone: "07700 9004" }],
	])("refuses %s, as some Members were imported with, changing nothing until it's fixed or cleared", async (_, refused) => {
		const shop = await testShop();
		await shop.member({
			member_number: 4411,
			forenames: "Robin",
			surname: "Testerton",
			mobile_phone: refused.mobilePhone ?? null,
			email: refused.email ?? null,
		});

		await expect(
			shop.call(() =>
				updateMember({
					data: {
						memberNumber: 4411,
						forenames: "Robin",
						surname: "Testerton-Jay",
						address: "",
						mobilePhone: "",
						email: "",
						...refused,
					},
				}),
			),
		).rejects.toThrow();

		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({ surname: "Testerton" });
	});

	test("takes forenames without a surname, as some imported Members have", async () => {
		const shop = await testShop();
		await shop.member({ member_number: 4411, surname: null });

		const updated = await shop.call(() =>
			updateMember({
				data: {
					memberNumber: 4411,
					forenames: "Robin",
					surname: "",
					address: "1 Made-Up Road\nBristol",
					mobilePhone: "",
					email: "robin@example.com",
				},
			}),
		);

		expect(updated).toEqual({ updated: true });
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({ forenames: "Robin", surname: null });
	});
});
