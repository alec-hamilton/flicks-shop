import { describe, expect, test } from "vitest";
import { type TestShop, testShop } from "#/admin/testing/shop";
import { confirmVisit } from "./counter";
import {
	catalogueSpreadsheet,
	listCounts,
	missingCopies,
	outCopies,
	overdueRentals,
} from "./lists";
import { memberPage } from "./members";

describe("the Out Copies list", () => {
	test("lists an Out Copy with its Member's name and Member number, its Title, Format and Copy label, and the days it went out and is due", async () => {
		const shop = await testShop();
		const member = await shop.member({
			member_number: 4411,
			forenames: "Alex",
			surname: "Madeupson",
		});
		const title = await shop.title({
			title_number: 21789,
			name: "Imaginary Picture",
		});
		await shop.format("BR", "Blu-Ray");
		await shop.rental(
			member,
			await shop.copy({ title, format: "BR", label: "21789-A" }),
			{
				out_at: new Date("2026-10-13T18:00:00+01:00"),
				due_at: new Date("2026-10-16T18:00:00+01:00"),
			},
		);

		const list = await shop.call(() => outCopies());

		expect(list).toEqual([
			{
				member: { memberNumber: 4411, forenames: "Alex", surname: "Madeupson" },
				titleNumber: 21789,
				titleName: "Imaginary Picture",
				format: { code: "BR", description: "Blu-Ray" },
				copyLabel: "21789-A",
				outDate: "2026-10-13",
				dueDate: "2026-10-16",
				// Today is Thursday 15 October, so it's due tomorrow.
				overdue: null,
			},
		]);
	});

	test("lists the soonest due first, then those due the same day by Member number, then by Copy label, and those with no Due date last", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		const someoneElse = await shop.member({ member_number: 4410 });
		const dueOn = (day: string | null) => ({
			out_at: new Date("2026-09-01T18:00:00+01:00"),
			due_at: day === null ? null : new Date(`${day}T18:00:00+01:00`),
		});
		await shop.rental(
			member,
			await shop.copy({ label: "21001-XB" }),
			dueOn("2026-10-17"),
		);
		await shop.rental(
			member,
			await shop.copy({ label: "21005-XA" }),
			dueOn(null),
		);
		await shop.rental(
			member,
			await shop.copy({ label: "21002-XA" }),
			dueOn("2026-09-20"),
		);
		await shop.rental(
			member,
			await shop.copy({ label: "21001-XA" }),
			dueOn("2026-10-17"),
		);
		await shop.rental(
			someoneElse,
			await shop.copy({ label: "21003-XA" }),
			dueOn("2026-10-17"),
		);
		await shop.rental(
			member,
			await shop.copy({ label: "21004-XA" }),
			dueOn("2026-10-15"),
		);

		const list = await shop.call(() => outCopies());

		expect(
			list.map((copy) => [
				copy.copyLabel,
				copy.member.memberNumber,
				copy.dueDate,
			]),
		).toEqual([
			["21002-XA", 4411, "2026-09-20"],
			["21004-XA", 4411, "2026-10-15"],
			["21003-XA", 4410, "2026-10-17"],
			["21001-XA", 4411, "2026-10-17"],
			["21001-XB", 4411, "2026-10-17"],
			["21005-XA", 4411, null],
		]);
	});

	test("says how Overdue each Copy's Rental is, and that one due today isn't", async () => {
		const shop = await testShop();
		const member = await shop.member();
		const out = { out_at: new Date("2026-10-01T18:00:00+01:00") };
		await shop.rental(member, await shop.copy({ label: "21001-XA" }), {
			...out,
			due_at: new Date("2026-10-09T18:00:00+01:00"),
			overdue_rate_pence: 200,
		});
		await shop.rental(member, await shop.copy({ label: "21002-XA" }), {
			...out,
			due_at: new Date("2026-10-15T23:30:00+01:00"),
		});

		const list = await shop.call(() => outCopies());

		expect(
			list.map(({ copyLabel, overdue }) => ({ copyLabel, overdue })),
		).toEqual([
			// Today is Thursday 15 October: six days Overdue, £2 a day for the five after the first.
			{ copyLabel: "21001-XA", overdue: { days: 6, feePence: 1_000 } },
			{ copyLabel: "21002-XA", overdue: null },
		]);
	});

	test("has the Overdue Rentals list's Copies as its Overdue ones, in its order", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		const someoneElse = await shop.member({ member_number: 4410 });
		const dueOn = (day: string) => ({
			out_at: new Date("2026-09-01T18:00:00+01:00"),
			due_at: new Date(`${day}T18:00:00+01:00`),
		});
		await shop.rental(
			member,
			await shop.copy({ label: "21001-XA" }),
			dueOn("2026-10-10"),
		);
		await shop.rental(
			someoneElse,
			await shop.copy({ label: "21002-XA" }),
			dueOn("2026-10-10"),
		);
		await shop.rental(
			member,
			await shop.copy({ label: "21003-XA" }),
			dueOn("2026-09-20"),
		);
		await shop.rental(
			member,
			await shop.copy({ label: "21004-XA" }),
			dueOn("2026-10-16"),
		);

		const overdueOnOutList = (await shop.call(() => outCopies()))
			.filter((copy) => copy.overdue !== null)
			.map(({ copyLabel, overdue }) => ({ copyLabel, overdue }));

		expect(overdueOnOutList).toEqual(
			(await shop.call(() => overdueRentals())).map(
				({ copyLabel, overdue }) => ({ copyLabel, overdue }),
			),
		);
		expect(overdueOnOutList.map((copy) => copy.copyLabel)).toEqual([
			"21003-XA",
			"21002-XA",
			"21001-XA",
		]);
	});

	test("lists Hidden Copies and Copies not for rent, but no Copy whose Rental was returned or Never returned", async () => {
		const shop = await testShop();
		const member = await shop.member();
		await shop.rental(
			member,
			await shop.copy({ label: "21001-XA", hidden: true }),
		);
		await shop.rental(
			member,
			await shop.copy({ label: "21002-XA", forRent: false }),
		);
		await shop.rental(member, await shop.copy({ label: "21003-XA" }), {
			out_at: new Date("2026-09-28T18:00:00+01:00"),
			due_at: new Date("2026-10-01T18:00:00+01:00"),
			returned_at: new Date("2026-10-05T12:00:00+01:00"),
			ending: "returned",
		});
		await shop.rental(member, await shop.copy({ label: "21004-XA" }), {
			out_at: new Date("2026-08-03T18:00:00+01:00"),
			due_at: new Date("2026-08-10T18:00:00+01:00"),
			ending: "never_returned",
		});

		const list = await shop.call(() => outCopies());

		expect(list.map((copy) => copy.copyLabel)).toEqual([
			"21001-XA",
			"21002-XA",
		]);
	});

	test("drops a Copy once a visit books it back in", async () => {
		const shop = await testShop();
		const member = await shop.member({ member_number: 4411 });
		await shop.rental(member, await shop.copy({ label: "21001-XA" }), {
			out_at: new Date("2026-10-12T17:00:00+01:00"),
			due_at: new Date("2026-10-19T17:00:00+01:00"),
		});
		await shop.rental(member, await shop.copy({ label: "21002-XA" }), {
			out_at: new Date("2026-10-12T17:00:00+01:00"),
			due_at: new Date("2026-10-19T17:00:00+01:00"),
		});

		await shop.call(() =>
			confirmVisit({
				data: {
					memberNumber: 4411,
					returns: [{ copyLabel: "21001-XA", returnedDate: "2026-10-15" }],
				},
			}),
		);

		expect(
			(await shop.call(() => outCopies())).map((copy) => copy.copyLabel),
		).toEqual(["21002-XA"]);
	});
});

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

describe("the missing Copies list", () => {
	test("lists every missing Copy, Hidden or not, with its Title, Format and Copy label, and no Copy in any other Copy state", async () => {
		const shop = await testShop();
		const title = await shop.title({
			title_number: 21789,
			name: "Imaginary Picture",
		});
		await shop.format("BR", "Blu-Ray");
		await shop.copy({
			title,
			format: "BR",
			label: "21789-A",
			state: "missing",
		});
		await shop.copy({
			title,
			format: "BR",
			label: "21789-B",
			state: "missing",
			hidden: true,
		});
		for (const [label, state] of [
			["21789-XA", "in_stock"],
			["21789-XB", "damaged"],
			["21789-XC", "stolen"],
			["21789-XD", "retired"],
		]) {
			await shop.copy({ title, label, state });
		}

		const list = await shop.call(() => missingCopies());

		expect(list).toEqual([
			{
				titleNumber: 21789,
				titleName: "Imaginary Picture",
				format: { code: "BR", description: "Blu-Ray" },
				copyLabel: "21789-A",
			},
			{
				titleNumber: 21789,
				titleName: "Imaginary Picture",
				format: { code: "BR", description: "Blu-Ray" },
				copyLabel: "21789-B",
			},
		]);
	});

	test("lists the missing Copies by Title, as lists sort them, then by Copy label", async () => {
		const shop = await testShop();
		const addTitleWithMissingCopies = async (
			fields: { title_number: number; name: string; sort_title: string | null },
			...labels: string[]
		) => {
			const title = await shop.title(fields);
			for (const label of labels) {
				await shop.copy({ title, label, state: "missing" });
			}
		};
		await addTitleWithMissingCopies(
			{
				title_number: 21001,
				name: "The Third Man",
				sort_title: "Third Man, The",
			},
			"21001-XB",
			"21001-XA",
		);
		await addTitleWithMissingCopies(
			{ title_number: 21002, name: "Zulu", sort_title: null },
			"21002-XA",
		);
		await addTitleWithMissingCopies(
			{
				title_number: 21003,
				name: "A Man Escaped",
				sort_title: "Man Escaped, A",
			},
			"21003-XA",
		);
		await addTitleWithMissingCopies(
			{ title_number: 21004, name: "Brazil", sort_title: "Brazil" },
			"21004-XA",
		);
		await addTitleWithMissingCopies(
			{ title_number: 21005, name: "MAN ON FIRE", sort_title: "MAN ON FIRE" },
			"21005-XA",
		);

		const list = await shop.call(() => missingCopies());

		expect(list.map((copy) => [copy.titleName, copy.copyLabel])).toEqual([
			["Brazil", "21004-XA"],
			["A Man Escaped", "21003-XA"],
			["MAN ON FIRE", "21005-XA"],
			["The Third Man", "21001-XA"],
			["The Third Man", "21001-XB"],
			["Zulu", "21002-XA"],
		]);
	});
});

describe("the list counts", () => {
	test("count the Out Copies, Overdue Rentals and missing Copies the lists show", async () => {
		const shop = await testShop();
		const member = await shop.member();
		// Today is Thursday 15 October: Overdue, due today, and returned after being Overdue.
		await shop.rental(member, await shop.copy({ label: "21001-XA" }), {
			due_at: new Date("2026-10-10T18:00:00+01:00"),
		});
		await shop.rental(member, await shop.copy({ label: "21002-XA" }), {
			due_at: new Date("2026-10-15T18:00:00+01:00"),
		});
		await shop.rental(member, await shop.copy({ label: "21003-XA" }), {
			out_at: new Date("2026-09-28T18:00:00+01:00"),
			due_at: new Date("2026-10-01T18:00:00+01:00"),
			returned_at: new Date("2026-10-05T12:00:00+01:00"),
			ending: "returned",
		});
		await shop.copy({ label: "21004-XA", state: "missing" });
		await shop.copy({ label: "21005-XA", state: "missing", hidden: true });
		await shop.copy({ label: "21006-XA", state: "stolen" });

		const counts = await shop.call(() => listCounts());

		expect(counts).toEqual({
			out: (await shop.call(() => outCopies())).length,
			overdue: (await shop.call(() => overdueRentals())).length,
			missing: (await shop.call(() => missingCopies())).length,
		});
		expect(counts).toEqual({ out: 2, overdue: 1, missing: 2 });
	});
});

describe("the catalogue spreadsheet", () => {
	/** The spreadsheet's rows, after its heading, each as its line of CSV. */
	async function spreadsheetRows(shop: TestShop): Promise<string[]> {
		const { csv } = await shop.call(() => catalogueSpreadsheet());
		// Past the heading, and the line ending the last row ends with.
		return csv.split("\r\n").slice(1, -1);
	}

	test("is a CSV file with a row for each Release with an in-stock Copy: its Title number, name, year made, Format, running time, certificate, main Language and Countries", async () => {
		const shop = await testShop();
		await shop.certification("UC", "Uc");
		await shop.language("EN", "English");
		await shop.country("GB", "Britain");
		const title = await shop.title(
			{
				title_number: 21789,
				name: "Imaginary Picture",
				year_made: 1987,
				certification_code: "UC",
				running_time_minutes: 104,
			},
			{ mainLanguage: "EN", otherLanguages: ["FR"], countries: ["GB"] },
		);
		await shop.format("BR", "Blu-Ray");
		await shop.copy({ title, format: "BR" });

		const spreadsheet = await shop.call(() => catalogueSpreadsheet());

		expect(spreadsheet).toEqual({
			fileName: "20th-century-flicks-catalogue-2026-10-15.csv",
			// A byte order mark first, so Excel reads it as UTF-8, and each line ended as CSV ends them.
			csv: "\uFEFFTitle number,Name,Year made,Format,Running time (minutes),Certificate,Main Language,Countries\r\n21789,Imaginary Picture,1987,Blu-Ray,104,Uc,English,Britain\r\n",
		});
	});

	test("gives each of a Title's Releases the Title's running time, not the Release's own, and its Countries by name in one value, as its page lists them", async () => {
		const shop = await testShop();
		await shop.country("GB", "Britain");
		await shop.country("JP", "Japan");
		await shop.country("FR", "France");
		const title = await shop.title(
			{
				title_number: 21001,
				name: "Imaginary Picture",
				year_made: 1987,
				running_time_minutes: 104,
			},
			{ countries: ["JP", "GB", "FR"] },
		);
		// As the old system recorded them: the DVD's plays 4% fast.
		await shop.copy({ title, terms: { running_time_minutes: 100 } });
		await shop.format("BR", "Blu-Ray");
		await shop.copy({
			title,
			format: "BR",
			terms: { running_time_minutes: 106 },
		});

		const rows = await spreadsheetRows(shop);

		expect(rows).toEqual([
			'21001,Imaginary Picture,1987,Blu-Ray,104,,,"Britain, France, Japan"',
			'21001,Imaginary Picture,1987,DVD,104,,,"Britain, France, Japan"',
		]);
	});

	test("has one row for a Release with an in-stock Copy, however many it has, and none for a Release whose Copies are all damaged, missing, stolen or Retired, or that has none", async () => {
		const shop = await testShop();
		const title = await shop.title({
			title_number: 21001,
			name: "Imaginary Picture",
			year_made: 1987,
		});
		for (const state of ["in_stock", "damaged", "in_stock"]) {
			await shop.copy({ title, state });
		}
		await shop.format("BR", "Blu-Ray");
		for (const state of ["damaged", "missing", "stolen", "retired"]) {
			await shop.copy({ title, format: "BR", state });
		}
		await shop.release(title, "VHS");

		const rows = await spreadsheetRows(shop);

		expect(rows).toEqual(["21001,Imaginary Picture,1987,DVD,,,,GB"]);
	});

	test("has no row for a Release whose only in-stock Copies are Hidden, as the public catalogue leaves them out", async () => {
		const shop = await testShop();
		const title = await shop.title({
			title_number: 21001,
			name: "Imaginary Picture",
			year_made: 1987,
		});
		await shop.copy({ title, hidden: true });
		await shop.copy({ title, hidden: true });
		await shop.format("BR", "Blu-Ray");
		await shop.copy({ title, format: "BR", hidden: true });
		await shop.copy({ title, format: "BR" });

		const rows = await spreadsheetRows(shop);

		expect(rows).toEqual(["21001,Imaginary Picture,1987,Blu-Ray,,,,GB"]);
	});

	test("has no row for a Release whose only in-stock Copies that aren't Hidden aren't for rent, as nobody can rent them", async () => {
		const shop = await testShop();
		const title = await shop.title({
			title_number: 21001,
			name: "Imaginary Picture",
			year_made: 1987,
		});
		await shop.copy({ title, forRent: false });
		await shop.copy({ title, hidden: true });
		await shop.format("BR", "Blu-Ray");
		await shop.copy({ title, format: "BR", forRent: false });
		await shop.copy({ title, format: "BR" });
		await shop.copy({
			title: await shop.title({ title_number: 21002 }),
			forRent: false,
		});

		const rows = await spreadsheetRows(shop);

		expect(rows).toEqual(["21001,Imaginary Picture,1987,Blu-Ray,,,,GB"]);
	});

	test("lists the Releases by sort title, then Title number, then by Format", async () => {
		const shop = await testShop();
		const addTitleInStockOn = async (
			fields: {
				title_number: number;
				name: string;
				sort_title: string | null;
				year_made: number;
			},
			...formats: string[]
		) => {
			const title = await shop.title(fields);
			for (const format of formats) {
				await shop.copy({ title, format });
			}
		};
		await shop.format("BR", "Blu-Ray");
		await addTitleInStockOn(
			{
				title_number: 21001,
				name: "The Third Man",
				sort_title: "Third Man, The",
				year_made: 1949,
			},
			"DVD",
			"BR",
		);
		await addTitleInStockOn(
			{ title_number: 21002, name: "Zulu", sort_title: null, year_made: 1964 },
			"DVD",
		);
		await addTitleInStockOn(
			{
				title_number: 21004,
				name: "Psycho",
				sort_title: "Psycho",
				year_made: 1998,
			},
			"DVD",
		);
		await addTitleInStockOn(
			{
				title_number: 21005,
				name: "A Man Escaped",
				sort_title: "Man Escaped, A",
				year_made: 1956,
			},
			"DVD",
		);
		await addTitleInStockOn(
			{
				title_number: 21003,
				name: "Psycho",
				sort_title: "Psycho",
				year_made: 1960,
			},
			"DVD",
		);
		await addTitleInStockOn(
			{
				title_number: 21006,
				name: "Brazil",
				sort_title: "Brazil",
				year_made: 1985,
			},
			"DVD",
		);

		const rows = await spreadsheetRows(shop);

		expect(rows).toEqual([
			"21006,Brazil,1985,DVD,,,,GB",
			"21005,A Man Escaped,1956,DVD,,,,GB",
			"21003,Psycho,1960,DVD,,,,GB",
			"21004,Psycho,1998,DVD,,,,GB",
			"21001,The Third Man,1949,Blu-Ray,,,,GB",
			"21001,The Third Man,1949,DVD,,,,GB",
			"21002,Zulu,1964,DVD,,,,GB",
		]);
	});

	test("quotes a value with a comma or a quote in it, doubling its quotes, so it reads as one value", async () => {
		const shop = await testShop();
		await shop.language("ZH", "Chinese, Mandarin");
		await shop.copy({
			title: await shop.title(
				{
					title_number: 21001,
					name: "Crouching Tiger, Hidden Dragon",
					sort_title: "Crouching Tiger, Hidden Dragon",
					year_made: 2000,
				},
				{ mainLanguage: "ZH" },
			),
		});
		await shop.copy({
			title: await shop.title({
				title_number: 21002,
				name: '"Crocodile" Dundee',
				sort_title: "Crocodile Dundee",
				year_made: 1986,
			}),
		});

		const rows = await spreadsheetRows(shop);

		expect(rows).toEqual([
			'21002,"""Crocodile"" Dundee",1986,DVD,,,,GB',
			'21001,"Crouching Tiger, Hidden Dragon",2000,DVD,,,"Chinese, Mandarin",GB',
		]);
	});

	test("leaves blank a year made, running time, certificate or main Language the Title or Release hasn't got, as some imported ones haven't", async () => {
		const shop = await testShop();
		await shop.copy({
			title: await shop.title({
				title_number: 21001,
				name: "Imaginary Picture",
				year_made: null,
				certification_code: null,
			}),
		});

		const rows = await spreadsheetRows(shop);

		expect(rows).toEqual(["21001,Imaginary Picture,,DVD,,,,GB"]);
	});
});
