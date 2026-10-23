import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import {
	addMember,
	findMember,
	memberPage,
	suggestedMemberNumber,
} from "../members";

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
