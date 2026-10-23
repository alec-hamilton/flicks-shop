import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import { memberPage, updateMember } from "../members";

describe("updating a Member", () => {
	test("changes their name, address, phones and email, and nothing else", async () => {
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
					homePhone: "0117 496 0123",
					workPhone: "",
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
			homePhone: "0117 496 0123",
			workPhone: null,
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
		await shop.member({ member_number: 4411, home_phone: "0117 496 0000" });

		await shop.call(() =>
			updateMember({
				data: {
					memberNumber: 4411,
					forenames: "",
					surname: " Testerton ",
					address: " ",
					homePhone: " ",
					workPhone: " 0117 496 0999 ",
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
			homePhone: null,
			workPhone: "0117 496 0999",
			mobilePhone: "07700 900456",
			email: null,
		});
	});

	test("takes home and work phones as typed, unchecked, so imported ones never stop a save", async () => {
		const shop = await testShop();
		await shop.member({
			member_number: 4411,
			forenames: "Robin",
			surname: "Testerton",
			home_phone: "924 1234",
			work_phone: "ext 42",
		});

		const updated = await shop.call(() =>
			updateMember({
				data: {
					memberNumber: 4411,
					forenames: "Robin",
					surname: "Testerton-Jay",
					address: "",
					homePhone: "924 1234",
					workPhone: "(0117) 496-0999, ask for Robin",
					mobilePhone: "",
					email: "",
				},
			}),
		);

		expect(updated).toEqual({ updated: true });
		expect(
			await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
		).toMatchObject({
			surname: "Testerton-Jay",
			homePhone: "924 1234",
			workPhone: "(0117) 496-0999, ask for Robin",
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
						homePhone: "",
						workPhone: "",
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
					homePhone: "",
					workPhone: "",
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
					homePhone: "",
					workPhone: "",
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
						homePhone: "",
						workPhone: "",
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
					homePhone: "",
					workPhone: "",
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
