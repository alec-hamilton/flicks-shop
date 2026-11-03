import { describe, expect, test } from "vitest";
import { rowsListed } from "#/admin/testing/catalogueSearch";
import { testShop } from "#/admin/testing/shop";
import { searchFilterChoices, searchTitles } from "../catalogueSearch";

describe("the Categories filter", () => {
	test("keeps the Titles in every Category picked", async () => {
		const shop = await testShop();
		const horror = await shop.category("Horror");
		const comedy = await shop.category("Comedy");
		await shop.title(
			{ title_number: 1001, name: "Shaun of the Dead" },
			{ categories: ["Horror", "Comedy"] },
		);
		await shop.title(
			{ title_number: 1002, name: "The Shining" },
			{ categories: ["Horror"] },
		);
		await shop.title(
			{ title_number: 1003, name: "Hot Fuzz" },
			{ categories: ["Comedy"] },
		);
		await shop.title(
			{ title_number: 1004, name: "Tucker and Dale vs. Evil" },
			{ categories: ["Comedy", "Drama", "Horror"] },
		);

		const found = await shop.call(() =>
			searchTitles({
				data: {
					words: "",
					filters: { categoryIds: [horror.id, comedy.id] },
				},
			}),
		);

		expect(rowsListed(found)).toEqual([
			[1001, null],
			[1004, null],
		]);
	});
	test("keeps the Titles in all of as many as 5 Categories picked", async () => {
		const shop = await testShop();
		const categories = [
			"Drama",
			"Art House",
			"Film in Film",
			"Iran",
			"Recommended",
		];
		const categoryIds: number[] = [];
		for (const name of categories) {
			categoryIds.push((await shop.category(name)).id);
		}
		await shop.title({ title_number: 1001, name: "Close-Up" }, { categories });
		await shop.title(
			{ title_number: 1002, name: "Taste of Cherry" },
			{ categories: categories.slice(0, 4) },
		);

		const found = await shop.call(() =>
			searchTitles({ data: { words: "", filters: { categoryIds } } }),
		);

		expect(rowsListed(found)).toEqual([[1001, null]]);
	});

	test("refuses more than 5 Categories", async () => {
		const shop = await testShop();
		const categoryIds: number[] = [];
		for (const name of ["A", "B", "C", "D", "E", "F"]) {
			categoryIds.push((await shop.category(name)).id);
		}

		await expect(
			shop.call(() =>
				searchTitles({ data: { words: "", filters: { categoryIds } } }),
			),
		).rejects.toThrow();
	});
});

describe("the Country filter", () => {
	test("keeps the Titles made there, whatever else they were made in", async () => {
		const shop = await testShop();
		await shop.title(
			{ title_number: 1001, name: "Taste of Cherry" },
			{ countries: ["IR"] },
		);
		await shop.title(
			{ title_number: 1002, name: "Certified Copy" },
			{ countries: ["FR", "IR", "IT"] },
		);
		await shop.title(
			{ title_number: 1003, name: "Three Colours: Blue" },
			{ countries: ["FR"] },
		);

		const found = await shop.call(() =>
			searchTitles({ data: { words: "", filters: { countryCode: "IR" } } }),
		);

		expect(rowsListed(found)).toEqual([
			[1002, null],
			[1001, null],
		]);
	});
});

describe("the Language filter", () => {
	test("keeps the Titles spoken in it, whether as their main Language or another", async () => {
		const shop = await testShop();
		await shop.title(
			{ title_number: 1001, name: "Amélie" },
			{ mainLanguage: "FRE" },
		);
		await shop.title(
			{ title_number: 1002, name: "Inglourious Basterds" },
			{ mainLanguage: "ENG", otherLanguages: ["GER", "FRE"] },
		);
		await shop.title(
			{ title_number: 1003, name: "Downfall" },
			{ mainLanguage: "GER" },
		);
		await shop.title({ title_number: 1004, name: "Breathless" });

		const found = await shop.call(() =>
			searchTitles({ data: { words: "", filters: { languageCode: "FRE" } } }),
		);

		expect(rowsListed(found)).toEqual([
			[1001, null],
			[1002, null],
		]);
	});
});

describe("the Format family filter", () => {
	test("VHS keeps the Releases on any of the four VHS Formats", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1001 });
		for (const format of ["VHS", "VHO", "VHW", "VHD", "DVD", "BR"]) {
			await shop.release(title, format);
		}

		const found = await shop.call(() =>
			searchTitles({ data: { words: "", filters: { formatFamily: "vhs" } } }),
		);

		expect(rowsListed(found)).toEqual([
			[1001, "VHD"],
			[1001, "VHO"],
			[1001, "VHS"],
			[1001, "VHW"],
		]);
	});

	test("Blu-ray keeps Blu-ray 3D, but not 4K, which a Blu-ray player can't play", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1001 });
		for (const format of ["BR", "3D", "4K", "DVD"]) {
			await shop.release(title, format);
		}

		const found = await shop.call(() =>
			searchTitles({
				data: { words: "", filters: { formatFamily: "blu-ray" } },
			}),
		);

		expect(rowsListed(found)).toEqual([
			[1001, "3D"],
			[1001, "BR"],
		]);
	});

	test.each<[string, string, string[]]>([
		["DVD", "dvd", ["DVD"]],
		["4K", "4k", ["4K"]],
		["Laserdisc", "laserdisc", ["LD"]],
		["Digital Copy", "digital-copy", ["FDA"]],
		["For Sale", "for-sale", ["FOO"]],
	])("%s keeps the Releases on its Formats", async (_, family, formats) => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1001 });
		for (const format of ["DVD", "BR", "4K", "LD", "FDA", "FOO", "VHS"]) {
			await shop.release(title, format);
		}

		const found = await shop.call(() =>
			searchTitles({ data: { words: "", filters: { formatFamily: family } } }),
		);

		expect(rowsListed(found)).toEqual(formats.map((format) => [1001, format]));
	});

	test("a Format in no family is a family of its own, by its code", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1001 });
		await shop.release(title, "BETA");
		await shop.release(title, "VHS");

		const found = await shop.call(() =>
			searchTitles({ data: { words: "", filters: { formatFamily: "BETA" } } }),
		);

		expect(rowsListed(found)).toEqual([[1001, "BETA"]]);
	});

	test("a Format in a family isn't a family of its own", async () => {
		const shop = await testShop();
		const title = await shop.title({ title_number: 1001 });
		await shop.release(title, "VHO");

		const found = await shop.call(() =>
			searchTitles({ data: { words: "", filters: { formatFamily: "VHO" } } }),
		);

		expect(found).toEqual({ found: "none" });
	});

	test("keeps Releases on it whatever their Stock, and never a Title with no Release", async () => {
		const shop = await testShop();
		const member = await shop.member();
		const onTheShelf = await shop.title({ title_number: 1001 });
		await shop.copy({ title: onTheShelf, format: "VHS" });
		const out = await shop.title({ title_number: 1002 });
		await shop.rental(member, await shop.copy({ title: out, format: "VHS" }));
		const damaged = await shop.title({ title_number: 1003 });
		await shop.copy({ title: damaged, format: "VHS", state: "damaged" });
		const noCopies = await shop.title({ title_number: 1004 });
		await shop.release(noCopies, "VHS");
		await shop.title({ title_number: 1005 });

		const found = await shop.call(() =>
			searchTitles({ data: { words: "", filters: { formatFamily: "vhs" } } }),
		);

		expect(rowsListed(found)).toEqual([
			[1001, "VHS"],
			[1002, "VHS"],
			[1003, "VHS"],
			[1004, "VHS"],
		]);
	});
});

describe("the filters together", () => {
	test("keep only what matches every one of them", async () => {
		const shop = await testShop();
		const drama = await shop.category("Drama");
		const links = {
			categories: ["Drama"],
			countries: ["IR"],
			mainLanguage: "FAR",
		};
		const everyFilter = await shop.title(
			{ title_number: 1001, name: "A Separation" },
			links,
		);
		await shop.copy({ title: everyFilter, format: "BR" });
		await shop.copy({ title: everyFilter, format: "DVD" });
		const notInDrama = await shop.title(
			{ title_number: 1002, name: "Close-Up" },
			{ ...links, categories: ["Documentary"] },
		);
		await shop.copy({ title: notInDrama, format: "BR" });
		const notFromIran = await shop.title(
			{ title_number: 1003, name: "Persepolis" },
			{ ...links, countries: ["FR"] },
		);
		await shop.copy({ title: notFromIran, format: "BR" });
		const notInFarsi = await shop.title(
			{ title_number: 1004, name: "The Salesman" },
			{ ...links, mainLanguage: "ENG" },
		);
		await shop.copy({ title: notInFarsi, format: "BR" });
		const noneInStock = await shop.title(
			{ title_number: 1005, name: "About Elly" },
			links,
		);
		await shop.copy({ title: noneInStock, format: "BR", state: "stolen" });

		const found = await shop.call(() =>
			searchTitles({
				data: {
					words: "",
					filters: {
						categoryIds: [drama.id],
						countryCode: "IR",
						languageCode: "FAR",
						formatFamily: "blu-ray",
						stock: "inStock",
					},
				},
			}),
		);

		expect(rowsListed(found)).toEqual([[1001, "BR"]]);
	});

	test("narrow the Titles words find", async () => {
		const shop = await testShop();
		await shop.title(
			{ title_number: 1001, name: "The Third Man" },
			{ countries: ["GB"] },
		);
		await shop.title(
			{ title_number: 1002, name: "Man on Fire" },
			{ countries: ["US"] },
		);
		await shop.title(
			{ title_number: 1003, name: "The Man Who Fell to Earth" },
			{ countries: ["GB"] },
		);
		await shop.title(
			{ title_number: 1004, name: "Brief Encounter" },
			{ countries: ["GB"] },
		);

		const found = await shop.call(() =>
			searchTitles({ data: { words: "man", filters: { countryCode: "GB" } } }),
		);

		expect(rowsListed(found)).toEqual([
			[1003, null],
			[1001, null],
		]);
	});

	test("open the one Title words find among those they keep", async () => {
		const shop = await testShop();
		await shop.title(
			{ title_number: 1001, name: "The Third Man" },
			{ countries: ["GB"] },
		);
		await shop.title(
			{ title_number: 1002, name: "Man on Fire" },
			{ countries: ["US"] },
		);

		const found = await shop.call(() =>
			searchTitles({ data: { words: "man", filters: { countryCode: "GB" } } }),
		);

		expect(found).toEqual({ found: "one", titleNumber: 1001 });
	});

	test("narrow a Person's Titles", async () => {
		const shop = await testShop();
		const statham = await shop.person();
		const member = await shop.member();
		const transporter = await shop.title({
			title_number: 1001,
			name: "The Transporter",
		});
		await shop.copy({ title: transporter, format: "BR" });
		await shop.copy({ title: transporter, format: "DVD" });
		await shop.credit(transporter, statham);
		const crank = await shop.title({ title_number: 1002, name: "Crank" });
		await shop.rental(member, await shop.copy({ title: crank, format: "BR" }));
		await shop.credit(crank, statham);
		const snatch = await shop.title({ title_number: 1003, name: "Snatch" });
		await shop.copy({ title: snatch, format: "3D" });
		await shop.credit(snatch, statham, { role_id: 4 });
		const heat = await shop.title({ title_number: 1004, name: "Heat" });
		await shop.copy({ title: heat, format: "BR" });

		const found = await shop.call(() =>
			searchTitles({
				data: {
					personId: statham.id,
					filters: { formatFamily: "blu-ray", stock: "onTheShelf" },
				},
			}),
		);

		expect(found).toMatchObject({
			found: "personTitles",
			rows: [
				{
					titleNumber: 1003,
					release: { format: { code: "3D" } },
					roles: ["Producer"],
				},
				{
					titleNumber: 1001,
					release: { format: { code: "BR" } },
					roles: ["Star"],
				},
			],
			rowCount: 2,
		});
	});
});

describe("the filters alone, with nothing typed", () => {
	test("list the one Title they keep rather than opening it", async () => {
		const shop = await testShop();
		await shop.title(
			{ title_number: 1001, name: "Taste of Cherry" },
			{ countries: ["IR"] },
		);
		await shop.title({ title_number: 1002 }, { countries: ["FR"] });

		const found = await shop.call(() =>
			searchTitles({ data: { words: "", filters: { countryCode: "IR" } } }),
		);

		expect(found).toMatchObject({
			found: "rows",
			rows: [{ titleNumber: 1001, name: "Taste of Cherry", release: null }],
			rowCount: 1,
		});
	});

	test("find none when they keep nothing", async () => {
		const shop = await testShop();
		await shop.title({}, { countries: ["FR"] });

		const found = await shop.call(() =>
			searchTitles({ data: { words: "", filters: { countryCode: "IR" } } }),
		);

		expect(found).toEqual({ found: "none" });
	});
});

describe("the filter choices", () => {
	test("are the Categories, Countries and Languages by name, and the Format families, then each Format in none, by name", async () => {
		const shop = await testShop();
		const horror = await shop.category("Horror");
		const comedy = await shop.category("Comedy");
		await shop.country("IR", "Iran");
		await shop.country("FR", "France");
		await shop.language("FAR", "Farsi");
		await shop.language("FRE", "French");
		await shop.format("VHO", "VHS Only");
		await shop.format("BR", "Blu-Ray");
		await shop.format("UMD", "Universal Media Disc");
		await shop.format("BETA", "Betamax");

		const choices = await shop.call(() => searchFilterChoices());

		expect(choices).toEqual({
			categories: [
				{ id: comedy.id, name: "Comedy" },
				{ id: horror.id, name: "Horror" },
			],
			countries: [
				{ code: "FR", description: "France" },
				{ code: "IR", description: "Iran" },
			],
			languages: [
				{ code: "FAR", description: "Farsi" },
				{ code: "FRE", description: "French" },
			],
			formatFamilies: [
				{ key: "dvd", name: "DVD" },
				{ key: "blu-ray", name: "Blu-ray" },
				{ key: "vhs", name: "VHS" },
				{ key: "4k", name: "4K" },
				{ key: "laserdisc", name: "Laserdisc" },
				{ key: "digital-copy", name: "Digital Copy" },
				{ key: "for-sale", name: "For Sale" },
				{ key: "BETA", name: "Betamax" },
				{ key: "UMD", name: "Universal Media Disc" },
			],
		});
	});
});
