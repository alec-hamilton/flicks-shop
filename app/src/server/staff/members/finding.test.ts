import { describe, expect, test } from "vitest";
import { testShop } from "#/testing/shop";
import { findMember } from "../members";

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
