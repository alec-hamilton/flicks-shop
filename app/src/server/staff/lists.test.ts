import { describe, expect, test } from "vitest";
import { testShop } from "#/testing/shop";
import { confirmVisit } from "./counter";
import { overdueRentals } from "./lists";
import { memberPage } from "./members";

describe("the Overdue Rentals list", () => {
	test("lists an Out Rental past its Due date with its Member's name, Member number and contact details, its Title, Copy label and Due date, and how Overdue it is", async () => {
		const shop = await testShop();
		const member = await shop.member({
			member_number: 4411,
			forenames: "Alex",
			surname: "Madeupson",
			address: "1 Example Street\nBristol\nBS1 1AA",
			mobile_phone: "07700 900123",
			home_phone: "0117 496 0000",
			work_phone: null,
			email: "alex@example.com",
		});
		const title = await shop.title({
			title_number: 21789,
			name: "Imaginary Picture",
		});
		await shop.rental(member, await shop.copy({ title, label: "21789-XA" }), {
			out_at: new Date("2026-10-06T18:00:00+01:00"),
			due_at: new Date("2026-10-09T18:00:00+01:00"),
			overdue_rate_pence: 200,
		});

		const list = await shop.call(() => overdueRentals());

		expect(list).toEqual([
			{
				member: {
					memberNumber: 4411,
					forenames: "Alex",
					surname: "Madeupson",
					address: "1 Example Street\nBristol\nBS1 1AA",
					mobilePhone: "07700 900123",
					homePhone: "0117 496 0000",
					workPhone: null,
					email: "alex@example.com",
				},
				titleName: "Imaginary Picture",
				copyLabel: "21789-XA",
				outDate: "2026-10-06",
				dueDate: "2026-10-09",
				// Today is Thursday 15 October: six days Overdue, £2 a day for the five after the first.
				overdue: { days: 6, feePence: 1_000 },
			},
		]);
	});

	test("lists the longest Overdue first, then those Overdue as long by Member number, then by Copy label", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		const someoneElse = await shop.member({ member_number: 4410 });
		const dueOn = (day: string) => ({
			out_at: new Date("2026-09-01T18:00:00+01:00"),
			due_at: new Date(`${day}T18:00:00+01:00`),
		});
		await shop.rental(
			member,
			await shop.copy({ label: "21001-XB" }),
			dueOn("2026-10-10"),
		);
		await shop.rental(
			member,
			await shop.copy({ label: "21002-XA" }),
			dueOn("2026-09-20"),
		);
		await shop.rental(
			member,
			await shop.copy({ label: "21001-XA" }),
			dueOn("2026-10-10"),
		);
		await shop.rental(
			someoneElse,
			await shop.copy({ label: "21003-XA" }),
			dueOn("2026-10-10"),
		);
		await shop.rental(
			member,
			await shop.copy({ label: "21004-XA" }),
			dueOn("2026-10-13"),
		);

		const list = await shop.call(() => overdueRentals());

		expect(
			list.map((rental) => [
				rental.copyLabel,
				rental.member.memberNumber,
				rental.overdue.days,
			]),
		).toEqual([
			["21002-XA", 4411, 25],
			["21003-XA", 4410, 5],
			["21001-XA", 4411, 5],
			["21001-XB", 4411, 5],
			["21004-XA", 4411, 2],
		]);
	});

	test("lists a Rental Out the day after its Due date, but not one due today, at any hour, or later", async () => {
		const shop = await testShop();
		const member = await shop.member();
		const out = { out_at: new Date("2026-10-01T18:00:00+01:00") };
		await shop.rental(member, await shop.copy({ label: "21001-XA" }), {
			...out,
			due_at: new Date("2026-10-14T23:30:00+01:00"),
		});
		await shop.rental(member, await shop.copy({ label: "21002-XA" }), {
			...out,
			due_at: new Date("2026-10-15T00:30:00+01:00"),
		});
		await shop.rental(member, await shop.copy({ label: "21003-XA" }), {
			...out,
			due_at: new Date("2026-10-15T23:30:00+01:00"),
		});
		await shop.rental(member, await shop.copy({ label: "21004-XA" }), {
			...out,
			due_at: new Date("2026-10-17T18:00:00+01:00"),
		});

		const list = await shop.call(() => overdueRentals());

		expect(list).toMatchObject([
			{ copyLabel: "21001-XA", overdue: { days: 1, feePence: 0 } },
		]);
	});

	test("lists a Rental from midnight in Bristol after its Due date", async () => {
		const shop = await testShop();
		await shop.rental(await shop.member(), await shop.copy(), {
			due_at: new Date("2026-10-15T19:00:00+01:00"),
		});

		const listAt = (now: string) =>
			shop.call(() => overdueRentals(), { now: new Date(now) });

		// Midnight in Bristol is 23:00 UTC in summer time.
		expect(await listAt("2026-10-15T22:59:00Z")).toEqual([]);
		expect(await listAt("2026-10-15T23:00:00Z")).toMatchObject([
			{ dueDate: "2026-10-15", overdue: { days: 1 } },
		]);
	});

	test.each([
		[
			"returned",
			{
				returned_at: new Date("2026-10-14T10:00:00+01:00"),
				ending: "returned",
			},
		],
		["Never returned", { ending: "never_returned" }],
	])("leaves out a Rental past its Due date that was %s", async (_, ending) => {
		const shop = await testShop();
		await shop.rental(await shop.member(), await shop.copy(), {
			due_at: new Date("2026-10-10T18:00:00+01:00"),
			...ending,
		});

		const list = await shop.call(() => overdueRentals());

		expect(list).toEqual([]);
	});

	test("leaves out an imported Rental Out with no Due date, which is never Overdue", async () => {
		const shop = await testShop();
		await shop.rental(await shop.member(), await shop.copy(), {
			out_at: new Date("2019-03-02T15:00:00Z"),
			due_at: null,
			provenance: "legacy_2001_onwards",
		});

		const list = await shop.call(() => overdueRentals());

		expect(list).toEqual([]);
	});

	test("lists the Overdue Rentals of a Member left off the overdue report in the old system, or on Special terms, as of any other", async () => {
		const shop = await testShop();
		const member = await shop.member({
			left_off_overdue_report: true,
			special_terms_pence: 200,
		});
		await shop.rental(member, await shop.copy({ label: "21001-XA" }), {
			due_at: new Date("2026-10-10T18:00:00+01:00"),
		});

		const list = await shop.call(() => overdueRentals());

		expect(list).toMatchObject([
			{ copyLabel: "21001-XA", overdue: { days: 5, feePence: 400 } },
		]);
	});

	test("gives each Rental the days Overdue and Overdue fee so far that its Member's page does, by the overdue rate it went out with, capped at £50", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		const out = { out_at: new Date("2026-06-24T19:00:00+01:00") };
		await shop.rental(member, await shop.copy({ label: "21001-XA" }), {
			...out,
			due_at: new Date("2026-07-01T19:00:00+01:00"),
			overdue_rate_pence: 200,
		});
		await shop.rental(member, await shop.copy({ label: "21002-XA" }), {
			...out,
			due_at: new Date("2026-10-12T19:00:00+01:00"),
			overdue_rate_pence: 150,
		});
		await shop.rental(member, await shop.copy({ label: "21003-XA" }), {
			...out,
			due_at: new Date("2026-10-14T19:00:00+01:00"),
			overdue_rate_pence: 200,
		});

		const list = await shop.call(() => overdueRentals());
		const page = await shop.call(() =>
			memberPage({ data: { memberNumber: 4411 } }),
		);

		const overdueOnList = list.map(({ copyLabel, overdue }) => ({
			copyLabel,
			overdue,
		}));
		expect(overdueOnList).toEqual([
			{ copyLabel: "21001-XA", overdue: { days: 106, feePence: 5_000 } },
			{ copyLabel: "21002-XA", overdue: { days: 3, feePence: 300 } },
			{ copyLabel: "21003-XA", overdue: { days: 1, feePence: 0 } },
		]);
		expect(overdueOnList).toEqual(
			page?.copiesOut.map(({ copyLabel, overdue }) => ({ copyLabel, overdue })),
		);
	});

	describe("a row", () => {
		test("opens its Member's page, with the Copy Out", async () => {
			const shop = await testShop();
			const member = await shop.member({ member_number: 4411 });
			await shop.rental(member, await shop.copy({ label: "21001-XA" }), {
				due_at: new Date("2026-10-10T18:00:00+01:00"),
			});
			const [row] = await shop.call(() => overdueRentals());

			const page = await shop.call(() =>
				memberPage({ data: { memberNumber: row?.member.memberNumber ?? 0 } }),
			);

			expect(page).toMatchObject({
				memberNumber: 4411,
				copiesOut: [{ copyLabel: "21001-XA", overdue: { days: 5 } }],
			});
		});

		test("ends its Rental as Never returned, charging its Member, so it leaves the list", async () => {
			const shop = await testShop();
			const member = await shop.member({ member_number: 4411 });
			await shop.rental(member, await shop.copy({ label: "21001-XA" }), {
				out_at: new Date("2026-08-03T18:00:00+01:00"),
				due_at: new Date("2026-08-10T18:00:00+01:00"),
			});
			await shop.rental(member, await shop.copy({ label: "21002-XA" }), {
				due_at: new Date("2026-10-10T18:00:00+01:00"),
			});
			const [row] = await shop.call(() => overdueRentals());

			const confirmed = await shop.call(() =>
				confirmVisit({
					data: {
						memberNumber: row?.member.memberNumber ?? 0,
						neverReturned: [
							{
								copyLabel: row?.copyLabel ?? "",
								chargePence: 1_500,
								note: "Replacement copy. JB",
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
				(await shop.call(() => overdueRentals())).map(
					(rental) => rental.copyLabel,
				),
			).toEqual(["21002-XA"]);
			expect(
				await shop.call(() => memberPage({ data: { memberNumber: 4411 } })),
			).toMatchObject({
				rentalHistory: expect.arrayContaining([
					expect.objectContaining({
						copyLabel: "21001-XA",
						ending: "neverReturned",
					}),
				]),
			});
		});
	});
});
