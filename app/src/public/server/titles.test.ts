import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import { sitemapTitleNumbers, titlePage } from "./titles";

describe("a Title's page", () => {
	test("shows a publicly visible Title's details", async () => {
		const shop = await testShop();
		const title = await shop.title({
			title_number: 1234,
			name: "The Third Man",
			second_title: "Der dritte Mann",
			year_made: 1949,
			certification_code: "PG",
			rating: 5,
			description: "Pulp novelist Holly Martins arrives in Vienna.",
			tmdb_poster_path: "/third-man.jpg",
			all_time_rental_count: 412,
		});
		await shop.copy({ title });

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toEqual({
			title: expect.objectContaining({
				titleNumber: 1234,
				name: "The Third Man",
				secondTitle: "Der dritte Mann",
				yearMade: 1949,
				certificate: "PG",
				starRating: 5,
				review: "Pulp novelist Holly Martins arrives in Vienna.",
				posterPath: "/third-man.jpg",
				allTimeRentalCount: 412,
			}),
		});
	});

	test("shows the Categories it's in, in order, the Languages it's spoken in, main first, and the Countries it was made in", async () => {
		const shop = await testShop();
		await shop.language("ENG", "English");
		await shop.language("GER", "German");
		await shop.language("RUS", "Russian");
		await shop.country("GB", "Britain");
		await shop.country("AT", "Austria");
		const title = await shop.title(
			{ title_number: 1234 },
			{
				mainLanguage: "GER",
				otherLanguages: ["RUS", "ENG"],
				categories: ["Thriller", "Film Noir"],
				countries: ["GB", "AT"],
			},
		);
		await shop.copy({ title });
		const thriller = await shop.category("Thriller");
		const noir = await shop.category("Film Noir");

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toEqual({
			title: expect.objectContaining({
				categories: [
					{ id: thriller.id, name: "Thriller" },
					{ id: noir.id, name: "Film Noir" },
				],
				languages: [
					{ code: "GER", name: "German" },
					{ code: "ENG", name: "English" },
					{ code: "RUS", name: "Russian" },
				],
				countries: ["Austria", "Britain"],
			}),
		});
	});

	test("gives the running times of the Releases a visitor can rent, each with the Formats that run that long", async () => {
		const shop = await testShop();
		await shop.format("BR", "Blu-Ray");
		const title = await shop.title({ title_number: 1234 });
		for (const [format, minutes] of [
			["DVD", 95],
			["BR", 98],
			["VHS", 95],
			["LD", null],
		] as const) {
			await shop.copy({
				title,
				format,
				terms: { running_time_minutes: minutes },
			});
		}
		await shop.copy({
			title,
			format: "4K",
			state: "retired",
			terms: { running_time_minutes: 120 },
		});

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toEqual({
			title: expect.objectContaining({
				runningTimes: [
					{ minutes: 95, formats: ["DVD", "VHS"] },
					{ minutes: 98, formats: ["Blu-Ray"] },
				],
			}),
		});
	});

	test("gives its Directors apart, in billing order, and the others credited by Role, in the order the Roles are numbered, each in billing order", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		await shop.copy({ title });
		const welles = await shop.person({ forenames: "ORSON", surname: "WELLES" });
		const cotten = await shop.person({
			forenames: "JOSEPH",
			surname: "COTTEN",
		});
		const reed = await shop.person({ forenames: "CAROL", surname: "REED" });
		const korda = await shop.person({
			forenames: "ALEXANDER",
			surname: "KORDA",
		});
		const greene = await shop.person({
			forenames: "GRAHAM",
			surname: "GREENE",
		});
		await shop.credit(title, greene, { role_id: 8, billing_order: 1 });
		await shop.credit(title, korda, { role_id: 1, billing_order: 2 });
		await shop.credit(title, welles, { role_id: 2, billing_order: 2 });
		await shop.credit(title, cotten, { role_id: 2, billing_order: 1 });
		await shop.credit(title, reed, { role_id: 1, billing_order: 1 });

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toEqual({
			title: expect.objectContaining({
				directors: [
					{ personId: reed.id, name: "CAROL REED" },
					{ personId: korda.id, name: "ALEXANDER KORDA" },
				],
				credits: [
					{
						role: "Starring",
						people: [
							{ personId: cotten.id, name: "JOSEPH COTTEN" },
							{ personId: welles.id, name: "ORSON WELLES" },
						],
					},
					{
						role: "Screenplay",
						people: [{ personId: greene.id, name: "GRAHAM GREENE" }],
					},
				],
			}),
		});
	});

	test("has no Directors for a Title with none credited", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		await shop.copy({ title });
		const welles = await shop.person({ forenames: "ORSON", surname: "WELLES" });
		await shop.credit(title, welles, { role_id: 2 });

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toEqual({
			title: expect.objectContaining({
				directors: [],
				credits: [
					{
						role: "Starring",
						people: [{ personId: welles.id, name: "ORSON WELLES" }],
					},
				],
			}),
		});
	});

	test("is there for a Title whose every Copy is Out", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		const copy = await shop.copy({ title });
		await shop.rental(await shop.member(), copy);

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toEqual({ title: expect.objectContaining({ titleNumber: 1234 }) });
	});

	test("isn't there for a Title number no Title has", async () => {
		const shop = await testShop();
		await shop.copy({ title: await shop.title({ title_number: 1234 }) });

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1235 } }),
			),
		).toBeNull();
	});

	test("gives the Title number a merged Title's was merged into", async () => {
		const shop = await testShop();
		const surviving = await shop.title({ title_number: 1234 });
		await shop.copy({ title: surviving });
		await shop.mergedTitle(5678, surviving);

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 5678 } }),
			),
		).toEqual({ mergedInto: 1234 });
	});

	test("isn't there for a Title with no Copies", async () => {
		const shop = await testShop();
		await shop.title({ title_number: 1234 });

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toBeNull();
	});

	test("isn't there for a Title whose only Copy is Hidden", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		await shop.copy({ title, hidden: true });

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toBeNull();
	});

	test.each([
		"damaged",
		"missing",
		"stolen",
		"retired",
	])("isn't there for a Title whose only Copy is %s", async (state) => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		await shop.copy({ title, state });

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toBeNull();
	});
});

describe("the Releases on a Title's page", () => {
	test("lists a Release with its Format, rental price, Loan period and how many of its Copies are On the shelf", async () => {
		const shop = await testShop();
		await shop.format("BLU", "Blu-ray");
		const title = await shop.title({ title_number: 1234 });
		const terms = { rental_price_pence: 400, loan_period_days: 3 };
		const out = await shop.copy({ title, format: "BLU", terms });
		await shop.copy({ title, format: "BLU" });
		await shop.rental(await shop.member(), out);

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toEqual({
			title: expect.objectContaining({
				releases: [
					{
						formatCode: "BLU",
						format: "Blu-ray",
						rentalPricePence: 400,
						loanPeriodDays: 3,
						stock: { state: "onTheShelf", onTheShelf: 1, copies: 2 },
					},
				],
			}),
		});
	});

	test("names DVD Only, VHS Format and VHS Only plainly, and other Formats as the shop does", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		for (const [code, name] of [
			["DVD", "DVD Only"],
			["VHS", "VHS Format"],
			["VHO", "VHS Only"],
			["VHW", "VHS Widescreen"],
			["BR", "Blu-Ray"],
		] as const) {
			await shop.format(code, name);
			await shop.copy({ title, format: code });
		}

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toEqual({
			title: expect.objectContaining({
				releases: [
					expect.objectContaining({ formatCode: "BR", format: "Blu-Ray" }),
					expect.objectContaining({ formatCode: "DVD", format: "DVD" }),
					expect.objectContaining({ formatCode: "VHS", format: "VHS" }),
					expect.objectContaining({ formatCode: "VHO", format: "VHS" }),
					expect.objectContaining({
						formatCode: "VHW",
						format: "VHS Widescreen",
					}),
				],
			}),
		});
	});

	test("gives the earliest Due date that hasn't passed when none of a Release's Copies are On the shelf", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		const member = await shop.member();
		for (const dueAt of [
			"2026-10-14T11:00:00+01:00",
			"2026-10-20T11:00:00+01:00",
			"2026-10-17T11:00:00+01:00",
		]) {
			await shop.rental(member, await shop.copy({ title }), {
				due_at: new Date(dueAt),
			});
		}

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toEqual({
			title: expect.objectContaining({
				releases: [
					expect.objectContaining({
						stock: { state: "dueBack", dueDate: "2026-10-17" },
					}),
				],
			}),
		});
	});

	test("is all out when every one of a Release's Copies is Out and Overdue", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		const member = await shop.member();
		for (const dueAt of [
			"2026-10-14T11:00:00+01:00",
			"2026-10-12T11:00:00+01:00",
		]) {
			await shop.rental(member, await shop.copy({ title }), {
				due_at: new Date(dueAt),
			});
		}

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toEqual({
			title: expect.objectContaining({
				releases: [expect.objectContaining({ stock: { state: "allOut" } })],
			}),
		});
	});

	test("counts a Copy due back today in Bristol as not yet Overdue, though it's yesterday in UTC", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		await shop.rental(await shop.member(), await shop.copy({ title }), {
			due_at: new Date("2026-10-15T00:30:00+01:00"),
		});

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toEqual({
			title: expect.objectContaining({
				releases: [
					expect.objectContaining({
						stock: { state: "dueBack", dueDate: "2026-10-15" },
					}),
				],
			}),
		});
	});

	test("counts nothing of hidden, damaged, missing, stolen or retired Copies, and leaves out a Release with no other", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		const member = await shop.member();
		await shop.rental(member, await shop.copy({ title }), {
			due_at: new Date("2026-10-14T11:00:00+01:00"),
		});
		await shop.rental(member, await shop.copy({ title, hidden: true }), {
			due_at: new Date("2026-10-20T11:00:00+01:00"),
		});
		for (const state of ["damaged", "missing", "stolen", "retired"]) {
			await shop.copy({ title, state });
		}
		await shop.copy({ title, format: "BLU", hidden: true });
		await shop.copy({ title, format: "BLU", state: "retired" });

		expect(
			await shop.callAsVisitor(() =>
				titlePage({ data: { titleNumber: 1234 } }),
			),
		).toEqual({
			title: expect.objectContaining({
				releases: [
					expect.objectContaining({
						format: "DVD",
						stock: { state: "allOut" },
					}),
				],
			}),
		});
	});
});

describe("the sitemap's Title numbers", () => {
	test("are every publicly visible Title's, one whose every Copy is Out among them, in order", async () => {
		const shop = await testShop();
		await shop.copy({ title: await shop.title({ title_number: 3003 }) });
		const out = await shop.title({ title_number: 1001 });
		await shop.rental(await shop.member(), await shop.copy({ title: out }));
		await shop.copy({ title: await shop.title({ title_number: 2002 }) });

		expect(await shop.callAsVisitor(() => sitemapTitleNumbers())).toEqual([
			1001, 2002, 3003,
		]);
	});

	test("leave out the Titles that aren't publicly visible", async () => {
		const shop = await testShop();
		await shop.copy({ title: await shop.title({ title_number: 1001 }) });
		await shop.title({ title_number: 1002 });
		const hidden = await shop.title({ title_number: 1003 });
		await shop.copy({ title: hidden, hidden: true });
		const retired = await shop.title({ title_number: 1004 });
		await shop.copy({ title: retired, state: "retired" });

		expect(await shop.callAsVisitor(() => sitemapTitleNumbers())).toEqual([
			1001,
		]);
	});

	test("leave out merged Title numbers, whose pages move to the Title they were merged into", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1234 });
		await shop.copy({ title });
		await shop.mergedTitle(5678, title);

		expect(await shop.callAsVisitor(() => sitemapTitleNumbers())).toEqual([
			1234,
		]);
	});
});
