import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import { searchTitles } from "../catalogueSearch";

describe("the rows a search lists", () => {
	test("are one for each Release, each with its Title's details and all-time rental count", async () => {
		const shop = await testShop();
		await shop.certification("UC", "Uc");
		await shop.format("DVD", "DVD Only");
		await shop.format("BR", "Blu-Ray");
		const thirdMan = await shop.title({
			title_number: 21237,
			name: "The Third Man",
			sort_title: "Third Man, The",
			year_made: 1949,
			certification_code: "UC",
			rating: 4,
			all_time_rental_count: 57,
		});
		await shop.release(thirdMan, "DVD");
		await shop.release(thirdMan, "BR");
		const manOnFire = await shop.title({
			title_number: 4410,
			name: "Man on Fire",
			year_made: null,
			rating: null,
			all_time_rental_count: 0,
		});
		await shop.release(manOnFire, "DVD");

		const found = await shop.call(() =>
			searchTitles({ data: { words: "man" } }),
		);

		expect(found).toEqual({
			found: "rows",
			rows: [
				{
					titleNumber: 4410,
					name: "Man on Fire",
					yearMade: null,
					certificate: null,
					starRating: null,
					allTimeRentalCount: 0,
					release: {
						format: { code: "DVD", description: "DVD Only" },
						copies: [],
					},
				},
				{
					titleNumber: 21237,
					name: "The Third Man",
					yearMade: 1949,
					certificate: { code: "UC", description: "Uc" },
					starRating: 4,
					allTimeRentalCount: 57,
					release: {
						format: { code: "BR", description: "Blu-Ray" },
						copies: [],
					},
				},
				{
					titleNumber: 21237,
					name: "The Third Man",
					yearMade: 1949,
					certificate: { code: "UC", description: "Uc" },
					starRating: 4,
					allTimeRentalCount: 57,
					release: {
						format: { code: "DVD", description: "DVD Only" },
						copies: [],
					},
				},
			],
			rowCount: 3,
		});
	});

	test("include one with no Release for a Title that has none", async () => {
		const shop = await testShop();
		await shop.title({
			title_number: 21237,
			name: "The Third Man",
			year_made: 1949,
			all_time_rental_count: 12,
		});
		const manOnFire = await shop.title({ name: "Man on Fire" });
		await shop.release(manOnFire, "DVD");

		const found = await shop.call(() =>
			searchTitles({ data: { words: "man" } }),
		);

		expect(found).toMatchObject({
			found: "rows",
			rows: [
				{ name: "Man on Fire", release: { format: { code: "DVD" } } },
				{
					titleNumber: 21237,
					name: "The Third Man",
					yearMade: 1949,
					allTimeRentalCount: 12,
					release: null,
				},
			],
			rowCount: 2,
		});
	});

	test("that sort alike in Title order go by Title number, then by Format", async () => {
		const shop = await testShop();
		await shop.format("DVD", "DVD Only");
		await shop.format("BR", "Blu-Ray");
		await shop.format("VHS", "VHS Format");
		const later = await shop.title({ title_number: 9012, name: "Hamlet" });
		await shop.release(later, "VHS");
		await shop.release(later, "DVD");
		const earlier = await shop.title({
			title_number: 1866,
			name: "HAMLET",
			sort_title: "Hamlet",
		});
		await shop.release(earlier, "DVD");
		await shop.release(earlier, "BR");

		const found = await shop.call(() =>
			searchTitles({ data: { words: "hamlet" } }),
		);

		expect(
			found.found === "rows" &&
				found.rows.map((row) => [row.titleNumber, row.release?.format.code]),
		).toEqual([
			[1866, "BR"],
			[1866, "DVD"],
			[9012, "DVD"],
			[9012, "VHS"],
		]);
	});
});
