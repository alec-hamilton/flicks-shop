import { describe, expect, test } from "vitest";
import { type TestTitleLinks, testShop } from "#/admin/testing/shop";
import { type Browse, type BrowseSort, defaultBrowse } from "../lib/browse";
import { browsePage } from "./browse";

/** Browse as a visitor chooses it: the default, but for what's given. */
function browsing(choices: Partial<Browse> = {}): Browse {
	return { ...defaultBrowse, ...choices };
}

describe("browsing", () => {
	test("shows each Title's poster, name, year, Star rating and running time", async () => {
		const shop = await testShop();
		const title = await shop.title({
			title_number: 1234,
			name: "The Third Man",
			year_made: 1949,
			rating: 5,
			tmdb_poster_path: "/third-man.jpg",
			running_time_minutes: 104,
		});
		// Its DVD, as the old system recorded it, which plays 4% fast.
		await shop.copy({ title, terms: { running_time_minutes: 100 } });

		expect(
			await shop.callAsVisitor(() => browsePage({ data: browsing() })),
		).toEqual(
			expect.objectContaining({
				titleCount: 1,
				titles: [
					{
						titleNumber: 1234,
						name: "The Third Man",
						yearMade: 1949,
						posterPath: "/third-man.jpg",
						starRating: 5,
						runningTimeMinutes: 104,
					},
				],
			}),
		);
	});

	test("lists only the publicly visible Titles, one whose every Copy is Out among them", async () => {
		const shop = await testShop();
		const onTheShelf = await shop.title({ title_number: 1001, name: "A" });
		await shop.copy({ title: onTheShelf });
		const out = await shop.title({ title_number: 1002, name: "B" });
		await shop.rental(await shop.member(), await shop.copy({ title: out }));
		await shop.title({ title_number: 1003 });
		const hidden = await shop.title({ title_number: 1004 });
		await shop.copy({ title: hidden, hidden: true });
		const retired = await shop.title({ title_number: 1005 });
		await shop.copy({ title: retired, state: "retired" });

		expect(
			await shop.callAsVisitor(() => browsePage({ data: browsing() })),
		).toEqual(
			expect.objectContaining({
				titleCount: 2,
				titles: [
					expect.objectContaining({ titleNumber: 1001 }),
					expect.objectContaining({ titleNumber: 1002 }),
				],
			}),
		);
	});

	test("narrows to the Titles in every Category chosen", async () => {
		const shop = await testShop();
		const titles: [number, string[]][] = [
			[1001, ["Horror", "Comedy"]],
			[1002, ["Horror"]],
			[1003, ["Cult", "Comedy", "Horror"]],
			[1004, []],
		];
		for (const [titleNumber, categories] of titles) {
			await shop.copy({
				title: await shop.title(
					{ title_number: titleNumber, name: String(titleNumber) },
					{ categories },
				),
			});
		}
		const horror = await shop.category("Horror");
		const comedy = await shop.category("Comedy");

		expect(
			await shop.callAsVisitor(() =>
				browsePage({
					data: browsing({ categoryIds: [horror.id, comedy.id] }),
				}),
			),
		).toEqual(
			expect.objectContaining({
				titleCount: 2,
				titles: [
					expect.objectContaining({ titleNumber: 1001 }),
					expect.objectContaining({ titleNumber: 1003 }),
				],
			}),
		);
	});

	test("narrows to the Titles spoken in the Language chosen, whether or not it's their main one", async () => {
		const shop = await testShop();
		const titles: [number, TestTitleLinks][] = [
			[1001, { mainLanguage: "GER" }],
			[1002, { mainLanguage: "ENG", otherLanguages: ["GER"] }],
			[1003, { mainLanguage: "ENG" }],
			[1004, {}],
		];
		for (const [titleNumber, links] of titles) {
			await shop.copy({
				title: await shop.title(
					{ title_number: titleNumber, name: String(titleNumber) },
					links,
				),
			});
		}

		expect(
			await shop.callAsVisitor(() =>
				browsePage({ data: browsing({ languageCode: "GER" }) }),
			),
		).toEqual(
			expect.objectContaining({
				titleCount: 2,
				titles: [
					expect.objectContaining({ titleNumber: 1001 }),
					expect.objectContaining({ titleNumber: 1002 }),
				],
			}),
		);
	});
});

describe("browse's filters", () => {
	test("offer, by name, the Categories and Languages of the publicly visible Titles, each with how many it has", async () => {
		const shop = await testShop();
		await shop.language("GER", "German");
		await shop.language("ENG", "English");
		await shop.language("FRE", "French");
		await shop.language("JPN", "Japanese");
		await shop.language("ITA", "Italian");
		await shop.copy({
			title: await shop.title(
				{},
				{
					mainLanguage: "GER",
					otherLanguages: ["ENG"],
					categories: ["Horror", "Comedy"],
				},
			),
		});
		await shop.title({}, { mainLanguage: "FRE", categories: ["Western"] });
		await shop.copy({
			title: await shop.title(
				{},
				{ mainLanguage: "JPN", categories: ["Film Noir"] },
			),
			hidden: true,
		});
		await shop.category("Musical");
		const horror = await shop.category("Horror");
		const comedy = await shop.category("Comedy");

		expect(
			await shop.callAsVisitor(() => browsePage({ data: browsing() })),
		).toEqual(
			expect.objectContaining({
				categories: [
					{ id: comedy.id, name: "Comedy", titleCount: 1 },
					{ id: horror.id, name: "Horror", titleCount: 1 },
				],
				languages: [
					{ code: "ENG", name: "English", titleCount: 1 },
					{ code: "GER", name: "German", titleCount: 1 },
				],
			}),
		);
	});

	/**
	 * Publicly visible Titles in Horror, Comedy, Cult and Western, spoken in German, English and
	 * French, and one that isn't publicly visible.
	 */
	async function filteredShop() {
		const shop = await testShop();
		await shop.language("GER", "German");
		await shop.language("ENG", "English");
		await shop.language("FRE", "French");
		const titles: [number, TestTitleLinks][] = [
			[1001, { mainLanguage: "GER", categories: ["Horror", "Comedy"] }],
			[1002, { mainLanguage: "GER", categories: ["Horror"] }],
			[
				1003,
				{
					mainLanguage: "ENG",
					otherLanguages: ["GER"],
					categories: ["Horror", "Cult"],
				},
			],
			[1004, { mainLanguage: "ENG", categories: ["Horror", "Comedy"] }],
			[1005, { mainLanguage: "FRE", categories: ["Western"] }],
		];
		for (const [titleNumber, links] of titles) {
			await shop.copy({
				title: await shop.title(
					{ title_number: titleNumber, name: String(titleNumber) },
					links,
				),
			});
		}
		await shop.title({}, { mainLanguage: "GER", categories: ["Western"] });
		return shop;
	}

	test("count, for each Category, the Titles that would match with it chosen too, in the Language chosen", async () => {
		const shop = await filteredShop();
		const horror = await shop.category("Horror");
		const comedy = await shop.category("Comedy");
		const cult = await shop.category("Cult");
		const western = await shop.category("Western");

		expect(
			await shop.callAsVisitor(() =>
				browsePage({
					data: browsing({ categoryIds: [horror.id], languageCode: "GER" }),
				}),
			),
		).toEqual(
			expect.objectContaining({
				titleCount: 3,
				categories: [
					{ id: comedy.id, name: "Comedy", titleCount: 1 },
					{ id: cult.id, name: "Cult", titleCount: 1 },
					{ id: horror.id, name: "Horror", titleCount: 3 },
					{ id: western.id, name: "Western", titleCount: 0 },
				],
			}),
		);
	});

	test("count, for each Language, the Titles that would match were it the one chosen", async () => {
		const shop = await filteredShop();
		const horror = await shop.category("Horror");

		expect(
			await shop.callAsVisitor(() =>
				browsePage({
					data: browsing({ categoryIds: [horror.id], languageCode: "GER" }),
				}),
			),
		).toEqual(
			expect.objectContaining({
				languages: [
					{ code: "ENG", name: "English", titleCount: 2 },
					{ code: "FRE", name: "French", titleCount: 0 },
					{ code: "GER", name: "German", titleCount: 3 },
				],
			}),
		);
	});
});

describe("browse's sorts", () => {
	/**
	 * Titles that each sort puts in a different order: Alien and Dune tie on their latest bought
	 * date and their rentals, The Birds and Eraserhead on their Star rating, and Carrie has no year,
	 * Star rating or running time.
	 */
	async function sortedShop() {
		const shop = await testShop();
		const birds = await shop.title({
			title_number: 1001,
			name: "The Birds",
			sort_title: "Birds, The",
			year_made: 1963,
			rating: 4,
			all_time_rental_count: 50,
			running_time_minutes: 119,
		});
		await shop.copy({ title: birds, boughtDate: "2026-03-01" });
		const alien = await shop.title({
			title_number: 1002,
			name: "Alien",
			year_made: 1979,
			rating: 5,
			all_time_rental_count: 200,
			running_time_minutes: 117,
		});
		await shop.copy({ title: alien, boughtDate: "2026-05-01" });
		await shop.copy({ title: alien, format: "VHS", boughtDate: "2026-01-01" });
		const carrie = await shop.title({
			title_number: 1003,
			name: "Carrie",
			year_made: null,
			all_time_rental_count: 10,
		});
		await shop.copy({ title: carrie, boughtDate: "2026-02-01" });
		const dune = await shop.title({
			title_number: 1004,
			name: "Dune",
			year_made: 1984,
			rating: 3,
			all_time_rental_count: 200,
			running_time_minutes: 137,
		});
		await shop.copy({ title: dune, boughtDate: "2026-05-01" });
		const eraserhead = await shop.title({
			title_number: 1005,
			name: "Eraserhead",
			year_made: 1977,
			rating: 4,
			all_time_rental_count: 5,
			running_time_minutes: 89,
		});
		await shop.copy({ title: eraserhead, boughtDate: "2026-04-01" });
		return shop;
	}

	test.each<[BrowseSort, number[]]>([
		["newest", [1002, 1004, 1005, 1001, 1003]],
		["year_desc", [1004, 1002, 1005, 1001, 1003]],
		["year_asc", [1001, 1005, 1002, 1004, 1003]],
		["rating_desc", [1002, 1001, 1005, 1004, 1003]],
		["rating_asc", [1004, 1001, 1005, 1002, 1003]],
		["most_rented", [1002, 1004, 1001, 1003, 1005]],
		["runtime_asc", [1005, 1002, 1001, 1004, 1003]],
		["runtime_desc", [1004, 1001, 1002, 1005, 1003]],
	])("%s sorts them, ties by sort title, and those with nothing to sort by last", async (sort, titleNumbers) => {
		const shop = await sortedShop();

		const { titles } = await shop.callAsVisitor(() =>
			browsePage({ data: browsing({ sort }) }),
		);

		expect(titles.map(({ titleNumber }) => titleNumber)).toEqual(titleNumbers);
	});

	test("a Title's running time is its own, not one the old system recorded for a Release, with no Copy On the shelf", async () => {
		const shop = await testShop();
		const alien = await shop.title({
			title_number: 1002,
			name: "Alien",
			running_time_minutes: 117,
		});
		// As the old system recorded them: the VHS's plays 4% fast. Both are Out.
		const member = await shop.member();
		await shop.rental(
			member,
			await shop.copy({ title: alien, terms: { running_time_minutes: 116 } }),
		);
		await shop.rental(
			member,
			await shop.copy({
				title: alien,
				format: "VHS",
				terms: { running_time_minutes: 112 },
			}),
		);

		const { titles } = await shop.callAsVisitor(() =>
			browsePage({ data: browsing() }),
		);

		expect(titles).toEqual([
			expect.objectContaining({ titleNumber: 1002, runningTimeMinutes: 117 }),
		]);
	});

	test("Titles that tie on everything else go by Title number", async () => {
		const shop = await testShop();
		for (const titleNumber of [1003, 1001, 1002]) {
			await shop.copy({
				title: await shop.title({ title_number: titleNumber, name: "Zulu" }),
			});
		}

		const { titles } = await shop.callAsVisitor(() =>
			browsePage({ data: browsing() }),
		);

		expect(titles.map(({ titleNumber }) => titleNumber)).toEqual([
			1001, 1002, 1003,
		]);
	});
});

describe("browse's batches", () => {
	/** 49 Titles, 1001 to 1049 in browse's order. */
	async function shopOf49() {
		const shop = await testShop();
		for (let titleNumber = 1001; titleNumber <= 1049; titleNumber++) {
			await shop.copy({
				title: await shop.title({
					title_number: titleNumber,
					name: `Film ${titleNumber}`,
				}),
			});
		}
		return shop;
	}

	test.each<[number, number[]]>([
		[1, range(1001, 1048)],
		[2, range(1001, 1049)],
	])("batch %i lists them from the first through its end, 48 to a batch, counting all of them", async (batches, titleNumbers) => {
		const shop = await shopOf49();

		const { titleCount, titles } = await shop.callAsVisitor(() =>
			browsePage({ data: browsing({ batches }) }),
		);

		expect(titleCount).toBe(49);
		expect(titles.map(({ titleNumber }) => titleNumber)).toEqual(titleNumbers);
	});

	test("past the last batch, lists no Titles, but still counts them", async () => {
		const shop = await shopOf49();

		expect(
			await shop.callAsVisitor(() =>
				browsePage({ data: browsing({ batches: 3 }) }),
			),
		).toEqual(expect.objectContaining({ titleCount: 49, titles: [] }));
	});

	test("refuses more batches than browse shows at once, so no call asks for the whole catalogue", async () => {
		const shop = await testShop();

		await expect(
			shop.callAsVisitor(() => browsePage({ data: browsing({ batches: 11 }) })),
		).rejects.toThrow();
	});
});

describe("browse's Language", () => {
	test.each([
		"ger",
		"GER\u0000",
		"ABCDEFGHI",
		"",
	])("refuses %j, which no Language's code could be", async (languageCode) => {
		const shop = await testShop();

		await expect(
			shop.callAsVisitor(() =>
				browsePage({ data: browsing({ languageCode }) }),
			),
		).rejects.toThrow();
	});
});

/** The whole numbers from `first` to `last`. */
function range(first: number, last: number): number[] {
	return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}
