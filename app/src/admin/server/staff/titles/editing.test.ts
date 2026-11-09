import { describe, expect, test } from "vitest";
import { type TestShop, testShop } from "#/admin/testing/shop";
import { choices, titleDetails } from "#/admin/testing/titles";
import { searchTitles } from "../catalogueSearch";
import { titlePage, updateTitle } from "../titles";

describe("editing a Title", () => {
	/**
	 * The Third Man as it was imported, its details as legacy had them: in Drama, then War, but not
	 * Film noir. Returns Film noir and Drama.
	 */
	async function importedThirdMan(shop: TestShop) {
		await shop.certification("12", "12");
		await shop.certification("PG", "Parental guidance");
		await shop.language("GB", "English");
		await shop.language("DE", "German");
		const filmNoir = await shop.category("Film noir");
		await shop.category("War");
		const drama = await shop.category("Drama");
		await shop.country("GB", "Britain");
		await shop.title(
			{
				title_number: 1866,
				name: "THE THIRD MAN",
				alternative_title: "DER DRITTE MANN",
				sort_title: "THIRD MAN, THE",
				alternative_spellings: "3rd man",
				certification_code: "PG",
				year_made: 1948,
				rating: 4,
				description: "An imported review.",
				// Its DVD's, which plays 4% fast.
				running_time_minutes: 100,
			},
			{
				mainLanguage: "GB",
				otherLanguages: ["DE"],
				categories: ["Drama", "War"],
				countries: ["GB"],
			},
		);
		return { filmNoir, drama };
	}

	test("changes everything on its form, and keeps its Title number", async () => {
		const shop = await testShop();
		const { filmNoir, drama } = await importedThirdMan(shop);
		await shop.country("AT", "Austria");

		const updated = await shop.call(() =>
			updateTitle({
				data: {
					titleNumber: 1866,
					name: "The Third Man",
					alternativeTitle: "Der dritte Mann",
					alternativeSpellings: "3rd man\nthird mann",
					yearMade: 1949,
					certificationCode: "12",
					rating: 5,
					review: "Holly Martins arrives in post-war Vienna.",
					runningTimeMinutes: 104,
					mainLanguageCode: "GB",
					categoryIds: [filmNoir.id, drama.id],
					countryCodes: ["AT"],
					tmdbMatch: null,
				},
			}),
		);

		expect(updated).toEqual({ updated: true });
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toEqual({
			titleNumber: 1866,
			name: "The Third Man",
			sortTitle: "Third Man, The",
			alternativeTitle: "Der dritte Mann",
			yearMade: 1949,
			certification: { code: "12", description: "12" },
			rating: 5,
			review: "Holly Martins arrives in post-war Vienna.",
			runningTimeMinutes: 104,
			mainLanguage: { code: "GB", description: "English" },
			otherLanguages: [{ code: "DE", description: "German" }],
			categories: [
				{ id: filmNoir.id, name: "Film noir" },
				{ id: drama.id, name: "Drama" },
			],
			countries: [{ code: "AT", description: "Austria" }],
			alternativeSpellings: "3rd man\nthird mann",
			addedDate: null,
			tmdbMatch: null,
			posterPath: null,
			credits: [],
			releases: [],
			featured: false,
		});
	});

	test("clears its alternative title and spellings when their boxes are left blank", async () => {
		const shop = await testShop();
		await importedThirdMan(shop);

		await shop.call(() =>
			updateTitle({
				data: {
					...titleDetails,
					titleNumber: 1866,
					alternativeTitle: " ",
					alternativeSpellings: "",
				},
			}),
		);

		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({ alternativeTitle: null, alternativeSpellings: null });
	});

	test("trims what's typed", async () => {
		const shop = await testShop();
		await importedThirdMan(shop);

		await shop.call(() =>
			updateTitle({
				data: {
					...titleDetails,
					titleNumber: 1866,
					name: " The Third Man\n",
					review: " \n Holly Martins arrives in post-war Vienna.\n ",
				},
			}),
		);

		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({
			name: "The Third Man",
			review: "Holly Martins arrives in post-war Vienna.",
		});
	});

	test("missing details since it was imported, needs them before it saves, then has them", async () => {
		const shop = await testShop();
		await choices(shop);
		await shop.title(
			{
				title_number: 1866,
				name: "THE THIRD MAN",
				year_made: null,
				certification_code: null,
				rating: null,
				description: null,
			},
			{ countries: ["GB"] },
		);
		// As the form had it, if it didn't check.
		const asImported = {
			...titleDetails,
			titleNumber: 1866,
			name: "THE THIRD MAN",
			yearMade: null,
			certificationCode: null,
			rating: null,
			review: "",
			mainLanguageCode: null,
			categoryIds: [],
		} as unknown as Parameters<typeof updateTitle>[0]["data"];

		await expect(
			shop.call(() => updateTitle({ data: asImported })),
		).rejects.toThrow();
		const updated = await shop.call(() =>
			updateTitle({
				data: { ...titleDetails, titleNumber: 1866, name: "The Third Man" },
			}),
		);

		expect(updated).toEqual({ updated: true });
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({
			name: "The Third Man",
			yearMade: 1949,
			certification: { code: "PG" },
			rating: 3,
			review: "A made-up Review.",
			mainLanguage: { code: "GB" },
			categories: [{ name: "Drama" }],
		});
	});

	test("with no running time since it was imported, needs a whole number of minutes from 1 up before it saves", async () => {
		const shop = await testShop();
		await choices(shop);
		await shop.title({ title_number: 1866, running_time_minutes: null });
		const edit = (runningTimeMinutes: unknown) =>
			shop.call(() =>
				updateTitle({
					data: {
						...titleDetails,
						titleNumber: 1866,
						runningTimeMinutes,
					} as Parameters<typeof updateTitle>[0]["data"],
				}),
			);

		for (const refused of [null, 0, -104, 104.5, "104", 3_000_000_000]) {
			await expect(edit(refused)).rejects.toThrow();
		}
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({ runningTimeMinutes: null });
		// A disc holding a whole series runs for hours.
		expect(await edit(625)).toEqual({ updated: true });
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({ runningTimeMinutes: 625 });
	});

	test("makes it made in as many Countries as Staff choose", async () => {
		const shop = await testShop();
		await importedThirdMan(shop);
		for (const [code, description] of [
			["AT", "Austria"],
			["DE", "Germany"],
			["IT", "Italy"],
			["US", "America"],
		] as const) {
			await shop.country(code, description);
		}

		const updated = await shop.call(() =>
			updateTitle({
				data: {
					...titleDetails,
					titleNumber: 1866,
					countryCodes: ["US", "GB", "AT", "IT", "DE"],
				},
			}),
		);

		expect(updated).toEqual({ updated: true });
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({
			countries: [
				{ code: "US", description: "America" },
				{ code: "AT", description: "Austria" },
				{ code: "GB", description: "Britain" },
				{ code: "DE", description: "Germany" },
				{ code: "IT", description: "Italy" },
			],
		});
	});

	test("changing its main Language keeps its other Languages", async () => {
		const shop = await testShop();
		await importedThirdMan(shop);
		await shop.language("IT", "Italian");

		await shop.call(() =>
			updateTitle({
				data: {
					...titleDetails,
					titleNumber: 1866,
					mainLanguageCode: "IT",
				},
			}),
		);

		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({
			mainLanguage: { code: "IT", description: "Italian" },
			otherLanguages: [{ code: "DE", description: "German" }],
		});
	});

	test("making one of its other Languages its main one replaces its main Language", async () => {
		const shop = await testShop();
		await importedThirdMan(shop);

		await shop.call(() =>
			updateTitle({
				data: {
					...titleDetails,
					titleNumber: 1866,
					mainLanguageCode: "DE",
				},
			}),
		);

		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({
			mainLanguage: { code: "DE", description: "German" },
			otherLanguages: [],
		});
	});

	test.each([
		["with no name", { name: " " }],
		["with no year made", { yearMade: null }],
		["made before 1880", { yearMade: 1879 }],
		["with no Certificate", { certificationCode: null }],
		["with no Star rating", { rating: null }],
		["with more than 5 stars", { rating: 6 }],
		["with a Review of only spaces", { review: " \n " }],
		// Spoken in German too, so it once needed a main Language only then.
		["with no main Language", { mainLanguageCode: null }],
		["in no Category", { categoryIds: [] }],
		// War, the second Category in the test's database.
		["in a Category twice", { categoryIds: [2, 2] }],
		["made in no Country", { countryCodes: [] }],
	])("refuses details %s, changing nothing", async (_, refused) => {
		const shop = await testShop();
		await importedThirdMan(shop);
		// As a browser could send it, whatever the types say.
		const details = {
			...titleDetails,
			titleNumber: 1866,
			...refused,
		} as Parameters<typeof updateTitle>[0]["data"];

		await expect(
			shop.call(() => updateTitle({ data: details })),
		).rejects.toThrow();

		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({
			name: "THE THIRD MAN",
			yearMade: 1948,
			certification: { code: "PG" },
			rating: 4,
			review: "An imported review.",
			mainLanguage: { code: "GB" },
			otherLanguages: [{ code: "DE" }],
			categories: [{ name: "Drama" }, { name: "War" }],
			countries: [{ code: "GB", description: "Britain" }],
		});
	});

	test("changes no Title for a Title number no Title has", async () => {
		const shop = await testShop();
		await choices(shop);
		await shop.title({ title_number: 1866, name: "Made-Up Film" });

		const updated = await shop.call(() =>
			updateTitle({
				data: { ...titleDetails, titleNumber: 1867, name: "The Third Man" },
			}),
		);

		expect(updated).toEqual({ updated: false, reason: "noSuchTitle" });
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1867 } })),
		).toBeNull();
		expect(
			await shop.call(() => searchTitles({ data: { words: "third man" } })),
		).toEqual({ found: "none" });
	});
});
