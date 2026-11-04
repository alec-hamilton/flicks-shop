import { describe, expect, test } from "vitest";
import { type TestShop, testShop } from "#/admin/testing/shop";
import { searchCatalogue } from "./search";

/** Adds the Titles, each publicly visible, with a Copy in stock. */
async function visibleTitles(
	shop: TestShop,
	titles: Parameters<TestShop["title"]>[0][],
): Promise<void> {
	for (const fields of titles) {
		await shop.copy({ title: await shop.title(fields) });
	}
}

/** The Title numbers of the Titles a search finds, in the order it lists them. */
async function titlesFound(shop: TestShop, query: string): Promise<number[]> {
	const found = await shop.callAsVisitor(() =>
		searchCatalogue({ data: { query } }),
	);
	return found.titles.map(({ titleNumber }) => titleNumber);
}

describe("searching the catalogue", () => {
	test("finds a publicly visible Title by its name, whatever the case", async () => {
		const shop = await testShop();
		const title = await shop.title({
			title_number: 1234,
			name: "THE THIRD MAN",
			alternative_title: "Der dritte Mann",
			year_made: 1949,
		});
		await shop.copy({ title });

		expect(
			await shop.callAsVisitor(() =>
				searchCatalogue({ data: { query: "third man" } }),
			),
		).toEqual({
			titles: [
				{
					titleNumber: 1234,
					name: "THE THIRD MAN",
					alternativeTitle: "Der dritte Mann",
					yearMade: 1949,
				},
			],
			people: [],
		});
	});

	test("forgives a small misspelling, but finds nothing like it", async () => {
		const shop = await testShop();
		await visibleTitles(shop, [
			{ title_number: 1001, name: "CITIZEN KANE" },
			{ title_number: 1002, name: "ZULU" },
		]);

		expect(await titlesFound(shop, "citizen kain")).toEqual([1001]);
	});

	test("finds a Title by its alternative title, or by part of either, however long", async () => {
		const shop = await testShop();
		await visibleTitles(shop, [
			{ title_number: 1001, name: "THE MAN WHO SHOT LIBERTY VALANCE" },
			{
				title_number: 1002,
				name: "THE THIRD MAN",
				alternative_title: "Der dritte Mann",
			},
		]);
		expect(await titlesFound(shop, "liberty")).toEqual([1001]);
		expect(await titlesFound(shop, "der dritte mann")).toEqual([1002]);
		expect(await titlesFound(shop, "dritte")).toEqual([1002]);
	});

	test("finds a Title by its alternative spellings, by a small misspelling of them, or by part of them, however long", async () => {
		const shop = await testShop();
		await visibleTitles(shop, [
			{
				title_number: 1001,
				name: "THE THIRTEENTH FLOOR",
				alternative_spellings: "13th floor",
			},
			{
				title_number: 1002,
				name: "THE PASSENGER",
				alternative_spellings:
					"professione: reporter\nprofession reporter\nantonioni's passenger",
			},
		]);

		expect(await titlesFound(shop, "13th floor")).toEqual([1001]);
		expect(await titlesFound(shop, "13th flor")).toEqual([1001]);
		expect(await titlesFound(shop, "antonioni")).toEqual([1002]);
	});

	test("finds a Title by a small misspelling of one of several alternative spellings, as alike as that one is", async () => {
		const shop = await testShop();
		await visibleTitles(shop, [
			{
				title_number: 1001,
				name: "THE THIRTEENTH FLOOR",
				alternative_spellings:
					"13th floor, the 13 floor, thirteenth flr, xiii floor",
			},
			{ title_number: 1002, name: "THE 13TH FLOOR SHOW" },
		]);

		expect(await titlesFound(shop, "13th flor")).toEqual([1001, 1002]);
	});

	test("never gives a Title's alternative spellings, though it finds the Title by them", async () => {
		const shop = await testShop();
		await visibleTitles(shop, [
			{
				title_number: 1234,
				name: "THE THIRD MAN",
				alternative_title: "Der dritte Mann",
				alternative_spellings: "3rd man",
				year_made: 1949,
			},
		]);

		expect(
			await shop.callAsVisitor(() =>
				searchCatalogue({ data: { query: "3rd man" } }),
			),
		).toEqual({
			titles: [
				{
					titleNumber: 1234,
					name: "THE THIRD MAN",
					alternativeTitle: "Der dritte Mann",
					yearMade: 1949,
				},
			],
			people: [],
		});
	});

	test("lists a Title found by its alternative spellings among those found by name, those with the search in them first, the most alike first in each", async () => {
		const shop = await testShop();
		await visibleTitles(shop, [
			{ title_number: 1001, name: "CITIZEN KANE" },
			{ title_number: 1002, name: "ZULU", alternative_spellings: "kane" },
			{ title_number: 1003, name: "KANAL" },
		]);

		expect(await titlesFound(shop, "kane")).toEqual([1002, 1001, 1003]);
	});

	test("finds a Title with the search in it however many names without it are more alike", async () => {
		const shop = await testShop();
		await visibleTitles(shop, [
			{ title_number: 1001, name: "THE MAN WHO SHOT LIBERTY VALANCE" },
			// Each more alike than it, but not alike enough.
			{ title_number: 1002, name: "LIBBY" },
			{ title_number: 1003, name: "LIBRA" },
			{ title_number: 1004, name: "LIBYA" },
			{ title_number: 1005, name: "LIBERATED WOMEN" },
			{ title_number: 1006, name: "LIBIDO" },
		]);

		expect(await titlesFound(shop, "liberty")).toEqual([1001]);
	});

	test("lists at most 5 Titles, those with the search in them first, the most alike first in each", async () => {
		const shop = await testShop();
		await visibleTitles(shop, [
			{ title_number: 1001, name: "THE KANE MUTINY" },
			{ title_number: 1002, name: "KANSAS" },
			{ title_number: 1003, name: "KANE" },
			{ title_number: 1004, name: "KANAL" },
			{ title_number: 1005, name: "CITIZEN KANE" },
			{ title_number: 1006, name: "KANES" },
			{ title_number: 1007, name: "HURRICANE" },
		]);

		expect(await titlesFound(shop, "kane")).toEqual([
			1003, 1006, 1005, 1001, 1004,
		]);
	});

	test("lists a Title with the search in it before one more alike without", async () => {
		const shop = await testShop();
		await visibleTitles(shop, [
			{ title_number: 1001, name: "KANAL" },
			{ title_number: 1002, name: "THE KANE MUTINY" },
		]);

		expect(await titlesFound(shop, "kane")).toEqual([1002, 1001]);
	});

	test("lists only Titles that are publicly visible, one whose every Copy is Out among them", async () => {
		const shop = await testShop();
		const out = await shop.title({ title_number: 1001, name: "KANE" });
		await shop.rental(await shop.member(), await shop.copy({ title: out }));
		await shop.title({ title_number: 1002, name: "KANE" });
		const hidden = await shop.title({ title_number: 1003, name: "KANE" });
		await shop.copy({ title: hidden, hidden: true });
		const retired = await shop.title({
			title_number: 1004,
			name: "CITIZEN",
			alternative_title: "KANE",
		});
		await shop.copy({ title: retired, state: "retired" });

		expect(await titlesFound(shop, "kane")).toEqual([1001]);
	});

	test("lists a publicly visible Title however many more alike aren't", async () => {
		const shop = await testShop();
		for (const title_number of [1001, 1002, 1003, 1004, 1005]) {
			const title = await shop.title({ title_number, name: "KANE" });
			await shop.copy({ title, hidden: true });
		}
		await visibleTitles(shop, [{ title_number: 1006, name: "CITIZEN KANE" }]);

		expect(await titlesFound(shop, "kane")).toEqual([1006]);
	});

	test("finds a Person by their name, forgiving a small misspelling", async () => {
		const shop = await testShop();
		const welles = await shop.person({ forenames: "ORSON", surname: "WELLES" });
		const title = await shop.title({ name: "CITIZEN KANE" });
		await shop.copy({ title });
		await shop.credit(title, welles);

		expect(
			await shop.callAsVisitor(() =>
				searchCatalogue({ data: { query: "orson wells" } }),
			),
		).toEqual({
			titles: [],
			people: [{ personId: welles.id, name: "ORSON WELLES" }],
		});
	});

	test("lists at most 5 People, those with the search in their name first, the most alike first in each, whichever names they have", async () => {
		const shop = await testShop();
		const title = await shop.title({ name: "ZULU" });
		await shop.copy({ title });
		for (const [forenames, surname] of [
			["MICHAEL", "CAINEY"],
			["MICHAEL", "CAINE"],
			[null, "CAIN"],
			["JAMES", "CAAN"],
			[null, "CAINE"],
			["HOWARD", "CAINE"],
			[null, "CAINES"],
		]) {
			await shop.credit(title, await shop.person({ forenames, surname }));
		}

		const found = await shop.callAsVisitor(() =>
			searchCatalogue({ data: { query: "caine" } }),
		);

		expect(found.people.map(({ name }) => name)).toEqual([
			"CAINE",
			"CAINES",
			"HOWARD CAINE",
			"MICHAEL CAINE",
			"MICHAEL CAINEY",
		]);
	});

	test("lists only People credited on a publicly visible Title", async () => {
		const shop = await testShop();
		const visible = await shop.title();
		await shop.copy({ title: visible });
		const hidden = await shop.title();
		await shop.copy({ title: hidden, hidden: true });
		const onBoth = await shop.person({
			forenames: "MICHAEL",
			surname: "CAINE",
		});
		await shop.credit(hidden, onBoth);
		await shop.credit(visible, onBoth);
		await shop.credit(
			hidden,
			await shop.person({ forenames: "MICHAEL", surname: "CAINE" }),
		);
		await shop.person({ forenames: "MICHAEL", surname: "CAINE" });

		const found = await shop.callAsVisitor(() =>
			searchCatalogue({ data: { query: "michael caine" } }),
		);

		expect(found.people).toEqual([
			{ personId: onBoth.id, name: "MICHAEL CAINE" },
		]);
	});

	test("lists a Person credited on a publicly visible Title however many more alike aren't", async () => {
		const shop = await testShop();
		for (let n = 0; n < 5; n++) {
			await shop.person({ forenames: "MICHAEL", surname: "CAINE" });
		}
		const title = await shop.title();
		await shop.copy({ title });
		const credited = await shop.person({
			forenames: "MICHAEL",
			surname: "CAINES",
		});
		await shop.credit(title, credited);

		const found = await shop.callAsVisitor(() =>
			searchCatalogue({ data: { query: "michael caine" } }),
		);

		expect(found.people).toEqual([
			{ personId: credited.id, name: "MICHAEL CAINES" },
		]);
	});

	test("takes % and _ in a search as themselves", async () => {
		const shop = await testShop();
		await visibleTitles(shop, [
			{ title_number: 1001, name: "100% WOLF" },
			{ title_number: 1002, name: "1001 NIGHTS" },
			{ title_number: 1003, name: "HURRICANE" },
		]);
		expect(await titlesFound(shop, "0%")).toEqual([1001]);
		expect(await titlesFound(shop, "c_ne")).toEqual([]);
	});

	test("finds nothing with a search under 2 characters, spaces aside", async () => {
		const shop = await testShop();
		const title = await shop.title({ name: "M" });
		await shop.copy({ title });
		await shop.credit(
			title,
			await shop.person({ forenames: null, surname: "M" }),
		);

		expect(
			await shop.callAsVisitor(() =>
				searchCatalogue({ data: { query: " m " } }),
			),
		).toEqual({ titles: [], people: [] });
	});

	test("refuses a search longer than 100 characters", async () => {
		const shop = await testShop();

		await expect(
			shop.callAsVisitor(() =>
				searchCatalogue({ data: { query: "m".repeat(101) } }),
			),
		).rejects.toThrow();
	});
});
