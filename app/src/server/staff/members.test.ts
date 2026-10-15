import { describe, expect, test } from "vitest";
import { testShop } from "#/testing/shop";
import { findMember, memberPage } from "./members";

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
		["a Member number nobody has", "4412"],
		["a number bigger than any Member number could be", "99999999999"],
		["something that isn't a number", "44 11"],
		["nothing", ""],
	])("by %s finds nobody", async (_, query) => {
		const shop = await testShop();
		await shop.member({ member_number: 4411 });

		const found = await shop.call(() => findMember({ data: { query } }));

		expect(found).toEqual({ found: "none" });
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

	test("lists each Copy the Member has Out with its Title, Copy label and Due date", async () => {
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
			due_at: new Date("2026-10-20T19:00:00+01:00"),
		});
		await shop.rental(member, due, {
			due_at: new Date("2026-10-17T12:00:00+01:00"),
		});

		const page = await shop.call(() =>
			memberPage({ data: { memberNumber: 4411 } }),
		);

		expect(page?.copiesOut).toEqual([
			{
				titleNumber: 21789,
				titleName: "Imaginary Picture",
				copyLabel: "21789-XA",
				dueDate: "2026-10-17",
			},
			{
				titleNumber: 21790,
				titleName: "Imaginary Picture II",
				copyLabel: "21790-A",
				dueDate: "2026-10-20",
			},
		]);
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
});
