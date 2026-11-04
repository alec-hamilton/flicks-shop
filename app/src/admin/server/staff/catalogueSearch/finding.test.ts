import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import { searchTitles } from "../catalogueSearch";

describe("finding Titles", () => {
	test("by its Title number opens that Title", async () => {
		const shop = await testShop();
		await shop.title({ title_number: 1866 });
		await shop.title({ title_number: 21237 });

		const found = await shop.call(() =>
			searchTitles({ data: { words: " 21237 " } }),
		);

		expect(found).toEqual({ found: "one", titleNumber: 21237 });
	});

	test("by a Title number opens that Title, though other Titles' names have its digits", async () => {
		const shop = await testShop();
		await shop.title({ title_number: 2001, name: "Made-Up Film" });
		await shop.title({ title_number: 21237, name: "2001: A Space Odyssey" });

		const found = await shop.call(() =>
			searchTitles({ data: { words: "2001" } }),
		);

		expect(found).toEqual({ found: "one", titleNumber: 2001 });
	});

	test("by a Title number lists that Title and those named just that number, in Title order", async () => {
		const shop = await testShop();
		await shop.title({
			title_number: 1984,
			name: "Made-Up Film",
			sort_title: "Made-Up Film",
		});
		await shop.title({ title_number: 21237, name: "1984", sort_title: "1984" });
		await shop.title({ title_number: 21238, name: "1984 Revisited" });

		const found = await shop.call(() =>
			searchTitles({ data: { words: "1984" } }),
		);

		expect(found).toMatchObject({
			found: "rows",
			rows: [
				{ titleNumber: 21237, name: "1984" },
				{ titleNumber: 1984, name: "Made-Up Film" },
			],
			rowCount: 2,
		});
	});

	test("by a number no Title has, finds the Title it names", async () => {
		const shop = await testShop();
		await shop.title({ title_number: 21237, name: "1984" });

		const found = await shop.call(() =>
			searchTitles({ data: { words: "1984" } }),
		);

		expect(found).toEqual({ found: "one", titleNumber: 21237 });
	});

	test.each([
		["its name", "The Third Man"],
		["words of its name", "third man"],
		["part of a word of its name", "thir"],
		["its name in capitals", "THE THIRD MAN"],
		["its name without its accents", "Le Samourai", "Le Samouraï"],
		["its name with accents it doesn't have", "Amélie", "Amelie"],
		["a word of its name, with punctuation either side", "“Vienna”,", "Vienna"],
	])("by %s opens the one Title it matches", async (_, words, name = words) => {
		const shop = await testShop();
		await shop.title({ title_number: 21237, name });
		await shop.title({ name: "Made-Up Film" });

		const found = await shop.call(() => searchTitles({ data: { words } }));

		expect(found).toEqual({ found: "one", titleNumber: 21237 });
	});

	test.each([
		["a word of its alternative spellings", "three", "3 Iron", "three iron"],
		[
			"part of a word of its alternative spellings",
			"thre",
			"3 Iron",
			"three iron",
		],
		[
			"words from its name and its alternative spellings",
			"iron three",
			"3 Iron",
			"three",
		],
		["its alternative spellings in capitals", "THREE", "3 Iron", "three iron"],
		[
			"its alternative spellings without their accents",
			"reporter",
			"The Passenger",
			"professione: reportér",
		],
	])("by %s opens the one Title it matches", async (_, words, name, alternativeSpellings) => {
		const shop = await testShop();
		await shop.title({
			title_number: 21237,
			name,
			alternative_spellings: alternativeSpellings,
		});
		await shop.title({
			name: "Made-Up Film",
			alternative_spellings: "made up",
		});

		const found = await shop.call(() => searchTitles({ data: { words } }));

		expect(found).toEqual({ found: "one", titleNumber: 21237 });
	});

	test.each([
		[
			"words of its alternative title",
			"the ref",
			"Hostile Hostages",
			"The Ref",
		],
		[
			"part of a word of its alternative title",
			"dritt",
			"The Third Man",
			"Der dritte Mann",
		],
		[
			"words from its name and its alternative title",
			"third dritte",
			"The Third Man",
			"Der dritte Mann",
		],
		[
			"its alternative title in capitals",
			"DER DRITTE MANN",
			"The Third Man",
			"Der dritte Mann",
		],
		[
			"its alternative title without its accents",
			"troisieme",
			"The Third Man",
			"Le Troisième Homme",
		],
	])("by %s opens the one Title it matches", async (_, words, name, alternativeTitle) => {
		const shop = await testShop();
		await shop.title({
			title_number: 21237,
			name,
			alternative_title: alternativeTitle,
		});
		await shop.title({ name: "Made-Up Film", alternative_title: "Made Up" });

		const found = await shop.call(() => searchTitles({ data: { words } }));

		expect(found).toEqual({ found: "one", titleNumber: 21237 });
	});

	test("by words from its name, its alternative title and its alternative spellings opens the one Title they match", async () => {
		const shop = await testShop();
		await shop.title({
			title_number: 21237,
			name: "The Third Man",
			alternative_title: "Der dritte Mann",
			alternative_spellings: "3rd man",
		});
		await shop.title({ name: "Made-Up Film" });

		const found = await shop.call(() =>
			searchTitles({ data: { words: "3rd dritte third" } }),
		);

		expect(found).toEqual({ found: "one", titleNumber: 21237 });
	});

	test.each([
		[
			"a word neither its name nor its alternative spellings has",
			"the third woman",
		],
		["its words run together", "thirdman"],
		["a wildcard its name doesn't have", "third_man"],
		[
			"a word split between its name and its alternative spellings",
			"manvienna",
		],
		["nothing", " "],
	])("by %s finds none", async (_, words) => {
		const shop = await testShop();
		await shop.title({
			title_number: 21237,
			name: "The Third Man",
			alternative_spellings: "vienna",
		});

		const found = await shop.call(() => searchTitles({ data: { words } }));

		expect(found).toEqual({ found: "none" });
	});

	test("matching several Titles lists them in Title order", async () => {
		const shop = await testShop();
		await shop.title({
			title_number: 21237,
			name: "The Third Man",
			sort_title: "Third Man, The",
		});
		await shop.title({
			title_number: 4410,
			name: "MAN ON FIRE",
			sort_title: "MAN ON FIRE",
		});
		await shop.title({
			title_number: 1866,
			name: "A Man Escaped",
			sort_title: "Man Escaped, A",
		});
		await shop.title({
			title_number: 9012,
			name: "Manhunter",
			sort_title: null,
		});
		await shop.title({ name: "Vertigo" });

		const found = await shop.call(() =>
			searchTitles({ data: { words: "man" } }),
		);

		expect(found).toMatchObject({
			found: "rows",
			rows: [
				{ titleNumber: 1866, name: "A Man Escaped" },
				{ titleNumber: 4410, name: "MAN ON FIRE" },
				{ titleNumber: 9012, name: "Manhunter" },
				{ titleNumber: 21237, name: "The Third Man" },
			],
			rowCount: 4,
		});
	});

	test("matching one Title with several Releases opens it", async () => {
		const shop = await testShop();
		const title = await shop.title({
			title_number: 21237,
			name: "The Third Man",
		});
		await shop.release(title, "DVD");
		await shop.release(title, "BR");
		await shop.release(title, "VHS");
		await shop.title({ name: "Made-Up Film" });

		const found = await shop.call(() =>
			searchTitles({ data: { words: "third man" } }),
		);

		expect(found).toEqual({ found: "one", titleNumber: 21237 });
	});
});
