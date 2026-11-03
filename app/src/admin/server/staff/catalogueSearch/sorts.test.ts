import { describe, expect, test } from "vitest";
import type { SearchSort } from "#/admin/lib/catalogueSearch";
import { rowsListed } from "#/admin/testing/catalogueSearch";
import { type TestShop, testShop } from "#/admin/testing/shop";
import { searchTitles } from "../catalogueSearch";

/**
 * The rows of the British Titles, as `rowsListed` gives them, sorted this way: the Titles a test
 * makes are British unless it says otherwise, so this lists them all.
 */
async function britishTitlesSorted(
	shop: TestShop,
	sort: SearchSort,
): Promise<[number, string | null][]> {
	return rowsListed(
		await shop.call(() =>
			searchTitles({
				data: { words: "", filters: { countryCode: "GB" }, sort },
			}),
		),
	);
}

describe("sorting by Title", () => {
	/**
	 * Titles whose names sort apart from their Title numbers, whatever the case and accents, two of
	 * them alike, one on two Formats.
	 */
	async function titles(shop: TestShop) {
		await shop.title({ title_number: 1005, name: "Être et avoir" });
		await shop.title({
			title_number: 1004,
			name: "The Birds",
			sort_title: "Birds, The",
		});
		await shop.title({ title_number: 1003, name: "alien" });
		const laterCrash = await shop.title({ title_number: 2001, name: "Crash" });
		await shop.release(laterCrash, "DVD");
		await shop.release(laterCrash, "BR");
		const crash = await shop.title({ title_number: 1001, name: "Crash" });
		await shop.release(crash, "DVD");
	}

	test("sorts A to Z by default, by sort title or else name, Titles alike by Title number, then Format", async () => {
		const shop = await testShop();
		await titles(shop);

		const found = await shop.call(() =>
			searchTitles({ data: { words: "", filters: { countryCode: "GB" } } }),
		);

		expect(rowsListed(found)).toEqual([
			[1003, null],
			[1004, null],
			[1001, "DVD"],
			[2001, "BR"],
			[2001, "DVD"],
			[1005, null],
		]);
	});

	test("sorts Z to A, Titles alike still by Title number, then Format", async () => {
		const shop = await testShop();
		await titles(shop);

		expect(
			await britishTitlesSorted(shop, { column: "title", order: "desc" }),
		).toEqual([
			[1005, null],
			[1001, "DVD"],
			[2001, "BR"],
			[2001, "DVD"],
			[1004, null],
			[1003, null],
		]);
	});
});

describe("sorting by Title number", () => {
	/** Titles whose numbers sort apart from their names, one on two Formats. */
	async function titles(shop: TestShop) {
		await shop.title({ title_number: 3001, name: "Brazil" });
		const zulu = await shop.title({ title_number: 1001, name: "Zulu" });
		await shop.release(zulu, "DVD");
		await shop.release(zulu, "BR");
		await shop.title({ title_number: 2001, name: "Alien" });
	}

	test.each<[string, SearchSort, [number, string | null][]]>([
		[
			"lowest first",
			{ column: "titleNumber", order: "asc" },
			[
				[1001, "BR"],
				[1001, "DVD"],
				[2001, null],
				[3001, null],
			],
		],
		[
			"highest first, a Title's Releases still by Format",
			{ column: "titleNumber", order: "desc" },
			[
				[3001, null],
				[2001, null],
				[1001, "BR"],
				[1001, "DVD"],
			],
		],
	])("sorts %s", async (_, sort, rows) => {
		const shop = await testShop();
		await titles(shop);

		expect(await britishTitlesSorted(shop, sort)).toEqual(rows);
	});
});

describe("sorting by Format", () => {
	/**
	 * Releases on every kind of Format: a family's, one family's two, a family's of its own, and
	 * two none of the families holds, named to sort before the families' by name, on Titles whose
	 * names sort apart from their Title numbers, and a Title with no Release.
	 */
	async function titles(shop: TestShop) {
		await shop.format("DVD", "DVD Only");
		await shop.format("BR", "Blu-ray");
		await shop.format("3D", "Blu-ray 3D");
		await shop.format("VHS", "VHS Format");
		await shop.format("VHW", "VHS Widescreen");
		await shop.format("4K", "4K");
		await shop.format("FOO", "For Sale");
		await shop.format("BET", "Betamax");
		await shop.format("UMD", "UMD");
		await shop.title({ title_number: 1001, name: "Dune" });
		const casablanca = await shop.title({
			title_number: 1002,
			name: "Casablanca",
		});
		await shop.release(casablanca, "FOO");
		const brazil = await shop.title({ title_number: 1003, name: "Brazil" });
		for (const format of ["UMD", "4K", "VHS", "3D", "DVD"]) {
			await shop.release(brazil, format);
		}
		const alien = await shop.title({ title_number: 1004, name: "Alien" });
		for (const format of ["BET", "VHW", "BR", "DVD"]) {
			await shop.release(alien, format);
		}
	}

	test("sorts by Format family in the filter's order, then by Format, a Format none holds a family of its own after them, and a Title with no Release last", async () => {
		const shop = await testShop();
		await titles(shop);

		expect(
			await britishTitlesSorted(shop, { column: "format", order: "asc" }),
		).toEqual([
			[1004, "DVD"],
			[1003, "DVD"],
			[1004, "BR"],
			[1003, "3D"],
			[1003, "VHS"],
			[1004, "VHW"],
			[1003, "4K"],
			[1002, "FOO"],
			[1004, "BET"],
			[1003, "UMD"],
			[1001, null],
		]);
	});

	test("sorts the other way, Releases on one Format still in Title order, and a Title with no Release still last", async () => {
		const shop = await testShop();
		await titles(shop);

		expect(
			await britishTitlesSorted(shop, { column: "format", order: "desc" }),
		).toEqual([
			[1003, "UMD"],
			[1004, "BET"],
			[1002, "FOO"],
			[1003, "4K"],
			[1004, "VHW"],
			[1003, "VHS"],
			[1003, "3D"],
			[1004, "BR"],
			[1004, "DVD"],
			[1003, "DVD"],
			[1001, null],
		]);
	});
});

describe("sorting by Year", () => {
	/**
	 * Titles whose years sort apart from their names and Title numbers, two made the same year, one
	 * on two Formats, and two of no known year.
	 */
	async function titles(shop: TestShop) {
		await shop.title({ title_number: 1001, name: "Dune", year_made: null });
		await shop.title({ title_number: 1002, name: "Mad Max", year_made: 1979 });
		await shop.title({
			title_number: 1003,
			name: "Casablanca",
			year_made: 1942,
		});
		await shop.title({ title_number: 1004, name: "Akira", year_made: null });
		const brazil = await shop.title({
			title_number: 1005,
			name: "Brazil",
			year_made: 1985,
		});
		await shop.release(brazil, "DVD");
		await shop.release(brazil, "BR");
		await shop.title({ title_number: 1006, name: "Alien", year_made: 1979 });
	}

	test.each<[string, SearchSort, [number, string | null][]]>([
		[
			"newest first",
			{ column: "year", order: "desc" },
			[
				[1005, "BR"],
				[1005, "DVD"],
				[1006, null],
				[1002, null],
				[1003, null],
				[1004, null],
				[1001, null],
			],
		],
		[
			"oldest first",
			{ column: "year", order: "asc" },
			[
				[1003, null],
				[1006, null],
				[1002, null],
				[1005, "BR"],
				[1005, "DVD"],
				[1004, null],
				[1001, null],
			],
		],
	])("sorts %s, Titles of one year in Title order, and those of no known year last", async (_, sort, rows) => {
		const shop = await testShop();
		await titles(shop);

		expect(await britishTitlesSorted(shop, sort)).toEqual(rows);
	});
});

describe("sorting by Certificate", () => {
	/**
	 * A Title with each Certificate, named and numbered so neither sorts them in the glossary's
	 * order, as their codes don't either, two with the same one, and one with none.
	 */
	async function titles(shop: TestShop) {
		const certificates: [number, string, string | null][] = [
			[1001, "Alien", "18"],
			[1002, "Babe", "U"],
			[1003, "Casper", "PG"],
			[1004, "Dumbo", "UC"],
			[1005, "Eclipse", "E"],
			[1006, "Gremlins", "15"],
			[1007, "Fargo", "15"],
			[1008, "Hook", "12"],
			[1009, "Ivan", null],
		];
		for (const [title_number, name, certification_code] of certificates) {
			await shop.title({ title_number, name, certification_code });
		}
	}

	test.each<[string, SearchSort, number[]]>([
		[
			"U, Uc, PG, 12, 15, 18, E",
			{ column: "certificate", order: "asc" },
			[1002, 1004, 1003, 1008, 1007, 1006, 1001, 1005, 1009],
		],
		[
			"E, 18, 15, 12, PG, Uc, U",
			{ column: "certificate", order: "desc" },
			[1005, 1001, 1007, 1006, 1008, 1003, 1004, 1002, 1009],
		],
	])("sorts %s, Titles with one in Title order, and a Title with none last", async (_, sort, titleNumbers) => {
		const shop = await testShop();
		await titles(shop);

		expect(
			(await britishTitlesSorted(shop, sort)).map(
				([titleNumber]) => titleNumber,
			),
		).toEqual(titleNumbers);
	});
});

describe("sorting by Stars", () => {
	/**
	 * Titles whose Star ratings sort apart from their names and Title numbers, two the same, and one
	 * with none.
	 */
	async function titles(shop: TestShop) {
		const starRatings: [number, string, number | null][] = [
			[1001, "Eraserhead", null],
			[1002, "Dune", 1],
			[1003, "Casablanca", 5],
			[1004, "Brazil", 3],
			[1005, "Alien", 5],
		];
		for (const [title_number, name, rating] of starRatings) {
			await shop.title({ title_number, name, rating });
		}
	}

	test.each<[string, SearchSort, number[]]>([
		[
			"best first",
			{ column: "stars", order: "desc" },
			[1005, 1003, 1004, 1002, 1001],
		],
		[
			"worst first",
			{ column: "stars", order: "asc" },
			[1002, 1004, 1005, 1003, 1001],
		],
	])("sorts %s, Titles with the same in Title order, and a Title with none last", async (_, sort, titleNumbers) => {
		const shop = await testShop();
		await titles(shop);

		expect(
			(await britishTitlesSorted(shop, sort)).map(
				([titleNumber]) => titleNumber,
			),
		).toEqual(titleNumbers);
	});
});

describe("sorting by Rentals", () => {
	/** Titles whose all-time rental counts sort apart from their names and Title numbers, two the same. */
	async function titles(shop: TestShop) {
		const counts: [number, string, number][] = [
			[1001, "Dune", 0],
			[1002, "Casablanca", 57],
			[1003, "Brazil", 3],
			[1004, "Alien", 57],
		];
		for (const [title_number, name, all_time_rental_count] of counts) {
			await shop.title({ title_number, name, all_time_rental_count });
		}
	}

	test.each<[string, SearchSort, number[]]>([
		[
			"most rented first",
			{ column: "rentals", order: "desc" },
			[1004, 1002, 1003, 1001],
		],
		[
			"least rented first",
			{ column: "rentals", order: "asc" },
			[1001, 1003, 1004, 1002],
		],
	])("sorts %s, Titles rented as often in Title order", async (_, sort, titleNumbers) => {
		const shop = await testShop();
		await titles(shop);

		expect(
			(await britishTitlesSorted(shop, sort)).map(
				([titleNumber]) => titleNumber,
			),
		).toEqual(titleNumbers);
	});
});

describe("rows that sort alike", () => {
	test.each<[string, SearchSort["order"]]>([
		["newest first", "desc"],
		["oldest first", "asc"],
	])("follow Title order, then Title number, then Format, by Year %s", async (_, order) => {
		const shop = await testShop();
		const laterCrash = await shop.title({
			title_number: 2001,
			name: "Crash",
			year_made: 1996,
		});
		await shop.release(laterCrash, "DVD");
		await shop.release(laterCrash, "BR");
		const crash = await shop.title({
			title_number: 1001,
			name: "Crash",
			year_made: 1996,
		});
		await shop.release(crash, "DVD");
		await shop.title({ title_number: 3001, name: "Fargo", year_made: 1996 });
		await shop.title({
			title_number: 4001,
			name: "The English Patient",
			sort_title: "English Patient, The",
			year_made: 1996,
		});

		expect(await britishTitlesSorted(shop, { column: "year", order })).toEqual([
			[1001, "DVD"],
			[2001, "BR"],
			[2001, "DVD"],
			[4001, null],
			[3001, null],
		]);
	});
});

describe("a sort alongside a search", () => {
	test("sorts the Titles words find", async () => {
		const shop = await testShop();
		await shop.title({ title_number: 1001, name: "Alien", year_made: 1979 });
		await shop.title({ title_number: 1002, name: "Aliens", year_made: 1986 });
		await shop.title({ title_number: 1003, name: "Brazil", year_made: 1985 });

		const found = await shop.call(() =>
			searchTitles({
				data: { words: "alien", sort: { column: "year", order: "desc" } },
			}),
		);

		expect(rowsListed(found)).toEqual([
			[1002, null],
			[1001, null],
		]);
	});

	test("sorts the Titles the filters keep", async () => {
		const shop = await testShop();
		const drama = await shop.category("Drama");
		await shop.title(
			{ title_number: 1001, name: "Casablanca", rating: 5 },
			{ categories: ["Drama"] },
		);
		await shop.title(
			{ title_number: 1002, name: "Brazil", rating: 4 },
			{ categories: ["Drama"] },
		);
		await shop.title({ title_number: 1003, name: "Alien", rating: 5 });

		const found = await shop.call(() =>
			searchTitles({
				data: {
					words: "",
					filters: { categoryIds: [drama.id] },
					sort: { column: "stars", order: "desc" },
				},
			}),
		);

		expect(rowsListed(found)).toEqual([
			[1001, null],
			[1002, null],
		]);
	});

	test("sorts a Person's Titles", async () => {
		const shop = await testShop();
		const person = await shop.person();
		const alien = await shop.title({
			title_number: 1001,
			name: "Alien",
			year_made: 1979,
		});
		await shop.credit(alien, person);
		const brazil = await shop.title({
			title_number: 1002,
			name: "Brazil",
			year_made: 1985,
		});
		await shop.credit(brazil, person);
		await shop.title({
			title_number: 1003,
			name: "Casablanca",
			year_made: 1999,
		});

		const found = await shop.call(() =>
			searchTitles({
				data: {
					personId: person.id,
					sort: { column: "year", order: "desc" },
				},
			}),
		);

		expect(rowsListed(found)).toEqual([
			[1002, null],
			[1001, null],
		]);
	});
});
