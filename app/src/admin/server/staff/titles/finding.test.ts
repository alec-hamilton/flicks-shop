import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import { findTitle } from "../titles";

describe("finding a Title", () => {
	test("by its Title number opens that Title", async () => {
		const shop = await testShop();
		await shop.title({ title_number: 1866 });
		await shop.title({ title_number: 21237 });

		const found = await shop.call(() =>
			findTitle({ data: { query: " 21237 " } }),
		);

		expect(found).toEqual({ found: "one", titleNumber: 21237 });
	});

	test("by a Title number opens that Title, though other Titles' names have its digits", async () => {
		const shop = await testShop();
		await shop.title({ title_number: 2001, name: "Made-Up Film" });
		await shop.title({ title_number: 21237, name: "2001: A Space Odyssey" });

		const found = await shop.call(() => findTitle({ data: { query: "2001" } }));

		expect(found).toEqual({ found: "one", titleNumber: 2001 });
	});

	test("by a Title number lists that Title and those named just that number, as lists sort them", async () => {
		const shop = await testShop();
		await shop.title({
			title_number: 1984,
			name: "Made-Up Film",
			sort_title: "Made-Up Film",
		});
		await shop.title({
			title_number: 21237,
			name: "1984",
			sort_title: "1984",
			year_made: 1984,
		});
		await shop.title({ title_number: 21238, name: "1984 Revisited" });

		const found = await shop.call(() => findTitle({ data: { query: "1984" } }));

		expect(found).toEqual({
			found: "several",
			titles: [
				{ titleNumber: 21237, name: "1984", yearMade: 1984 },
				{ titleNumber: 1984, name: "Made-Up Film", yearMade: 2001 },
			],
		});
	});

	test("by a number no Title has, finds the Title it names", async () => {
		const shop = await testShop();
		await shop.title({ title_number: 21237, name: "1984" });

		const found = await shop.call(() => findTitle({ data: { query: "1984" } }));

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
	])("by %s opens the one Title it matches", async (_, query, name = query) => {
		const shop = await testShop();
		await shop.title({ title_number: 21237, name });
		await shop.title({ name: "Made-Up Film" });

		const found = await shop.call(() => findTitle({ data: { query } }));

		expect(found).toEqual({ found: "one", titleNumber: 21237 });
	});

	test.each([
		["a word its name doesn't have", "the third woman"],
		["its words run together", "thirdman"],
		["a wildcard its name doesn't have", "third_man"],
		["nothing", " "],
	])("by %s finds none", async (_, query) => {
		const shop = await testShop();
		await shop.title({ title_number: 21237, name: "The Third Man" });

		const found = await shop.call(() => findTitle({ data: { query } }));

		expect(found).toEqual({ found: "none" });
	});

	test("matching several Titles lists them as lists sort them, with enough to tell them apart", async () => {
		const shop = await testShop();
		await shop.title({
			title_number: 21237,
			name: "The Third Man",
			sort_title: "Third Man, The",
			year_made: 1949,
		});
		await shop.title({
			title_number: 4410,
			name: "MAN ON FIRE",
			sort_title: "MAN ON FIRE",
			year_made: 2004,
		});
		await shop.title({
			title_number: 1866,
			name: "A Man Escaped",
			sort_title: "Man Escaped, A",
			year_made: 1956,
		});
		await shop.title({
			title_number: 9012,
			name: "Manhunter",
			sort_title: null,
			year_made: null,
		});
		await shop.title({ name: "Vertigo" });

		const found = await shop.call(() => findTitle({ data: { query: "man" } }));

		expect(found).toEqual({
			found: "several",
			titles: [
				{ titleNumber: 1866, name: "A Man Escaped", yearMade: 1956 },
				{ titleNumber: 4410, name: "MAN ON FIRE", yearMade: 2004 },
				{ titleNumber: 9012, name: "Manhunter", yearMade: null },
				{ titleNumber: 21237, name: "The Third Man", yearMade: 1949 },
			],
		});
	});

	test("matching 50 Titles lists them all", async () => {
		const shop = await testShop();
		for (let i = 0; i < 50; i++) {
			await shop.title({ name: `Made-Up Film ${i}` });
		}

		const found = await shop.call(() =>
			findTitle({ data: { query: "made-up" } }),
		);

		expect(found.found === "several" && found.titles).toHaveLength(50);
	});

	test("matching more than 50 Titles asks Staff to narrow the search", async () => {
		const shop = await testShop();
		for (let i = 0; i < 51; i++) {
			await shop.title({ name: `Made-Up Film ${i}` });
		}

		const found = await shop.call(() =>
			findTitle({ data: { query: "made-up" } }),
		);

		expect(found).toEqual({ found: "tooMany" });
	});
});
