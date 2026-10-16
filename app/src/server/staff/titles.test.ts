import { describe, expect, test } from "vitest";
import { type TestShop, testShop } from "#/testing/shop";
import {
	addTitle,
	findTitle,
	suggestedTitleNumber,
	titleFormChoices,
	titlePage,
	updateTitle,
} from "./titles";

/** A new Title's details as the Title form sends them, with nothing filled in but its name. */
const blankDetails = {
	name: "Made-Up Film",
	yearMade: null,
	certificationCode: null,
	rating: null,
	review: "",
	mainLanguageCode: null,
	categoryCodes: [],
	countryCode: null,
	tmdbMatch: null,
};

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

describe("the suggested Title number", () => {
	describe("before any Title is added in the admin", () => {
		test("is one more than the Title in the new-film run whose first Copy was bought most recently", async () => {
			const shop = await testShop();
			const recent = await shop.title({ title_number: 21230 });
			await shop.copy({ title: recent, boughtDate: "2026-09-24" });
			const restocked = await shop.title({ title_number: 21250 });
			await shop.copy({ title: restocked, boughtDate: "2026-09-10" });
			await shop.copy({ title: restocked, boughtDate: "2026-10-10" });
			const older = await shop.title({ title_number: 21240 });
			await shop.copy({ title: older, boughtDate: "2026-08-20" });

			expect(await shop.call(() => suggestedTitleNumber())).toBe(21231);
		});

		test("steps over the old tc records the highest Title number would land on", async () => {
			const shop = await testShop();
			const newest = await shop.title({ title_number: 21236 });
			await shop.copy({ title: newest, boughtDate: "2026-09-26" });
			for (const titleNumber of [21321, 21548, 25144, 25485]) {
				await shop.title({ title_number: titleNumber, name: "tc...made-up" });
			}
			const tc = await shop.title({
				title_number: 25600,
				name: "TC...MADE-UP",
			});
			await shop.copy({ title: tc, boughtDate: "2003-08-14" });

			expect(await shop.call(() => suggestedTitleNumber())).toBe(21237);
		});
	});

	test("skips Title numbers in use", async () => {
		const shop = await testShop();
		const newest = await shop.title({ title_number: 21236 });
		await shop.copy({ title: newest, boughtDate: "2026-09-26" });
		const imported = await shop.title({ title_number: 21237 });
		await shop.copy({ title: imported, boughtDate: "2005-03-01" });
		await shop.title({ title_number: 21238 });
		await shop.mergedTitle(21239, newest);
		await shop.title({ title_number: 21241 });

		expect(await shop.call(() => suggestedTitleNumber())).toBe(21240);
	});

	test("passes over Titles outside the new-film run, 20000 to 29999", async () => {
		const shop = await testShop();
		const newest = await shop.title({ title_number: 21236 });
		await shop.copy({ title: newest, boughtDate: "2026-09-26" });
		const backCatalogue = await shop.title({ title_number: 1950 });
		await shop.copy({ title: backCatalogue, boughtDate: "2026-10-10" });
		const pastTheRun = await shop.title({ title_number: 30001 });
		await shop.copy({ title: pastTheRun, boughtDate: "2026-10-12" });

		expect(await shop.call(() => suggestedTitleNumber())).toBe(21237);
	});

	describe("once Titles are added in the admin", () => {
		test("follows the Title added most recently, whatever Title number Staff gave it", async () => {
			const shop = await testShop();
			const imported = await shop.title({ title_number: 21236 });
			await shop.copy({ title: imported, boughtDate: "2026-10-15" });
			await shop.call(
				() => addTitle({ data: { ...blankDetails, titleNumber: 21400 } }),
				{ now: new Date("2026-10-15T10:00:00+01:00") },
			);
			await shop.call(
				() => addTitle({ data: { ...blankDetails, titleNumber: 21300 } }),
				{ now: new Date("2026-10-15T10:05:00+01:00") },
			);

			expect(await shop.call(() => suggestedTitleNumber())).toBe(21301);
		});

		test("follows the newest in the new-film run, after Staff fill a gap in the back catalogue", async () => {
			const shop = await testShop();
			await shop.call(
				() => addTitle({ data: { ...blankDetails, titleNumber: 21237 } }),
				{ now: new Date("2026-10-15T10:00:00+01:00") },
			);
			await shop.call(
				() => addTitle({ data: { ...blankDetails, titleNumber: 1950 } }),
				{ now: new Date("2026-10-15T10:05:00+01:00") },
			);

			expect(await shop.call(() => suggestedTitleNumber())).toBe(21238);
		});
	});

	test("is 20000 when no Title is in the new-film run", async () => {
		const shop = await testShop();
		await shop.title({ title_number: 1950 });

		expect(await shop.call(() => suggestedTitleNumber())).toBe(20000);
	});
});

test("the Title form offers every Certification, Language, Category and Country, by description", async () => {
	const shop = await testShop();
	await shop.certification("PG", "Parental guidance");
	await shop.certification("15", "15");
	await shop.language("GB", "English");
	await shop.language("CN", "Cantonese");
	await shop.category("THR", "Thriller");
	await shop.category("GRA", null);
	await shop.category("NOIR", "Film noir");
	await shop.country("GB", "Britain");
	await shop.country("AT", "Austria");

	expect(await shop.call(() => titleFormChoices())).toEqual({
		certifications: [
			{ code: "15", description: "15" },
			{ code: "PG", description: "Parental guidance" },
		],
		languages: [
			{ code: "CN", description: "Cantonese" },
			{ code: "GB", description: "English" },
		],
		categories: [
			{ code: "NOIR", description: "Film noir" },
			{ code: "THR", description: "Thriller" },
			{ code: "GRA", description: null },
		],
		countries: [
			{ code: "AT", description: "Austria" },
			{ code: "GB", description: "Britain" },
		],
	});
});

describe("adding a Title", () => {
	test("saves its form fields, its Categories in order, and the day it was added", async () => {
		const shop = await testShop();
		await shop.certification("PG", "Parental guidance");
		await shop.language("GB", "English");
		await shop.category("NOIR", "Film noir");
		await shop.category("THR", "Thriller");
		await shop.category("BRIT", "British");
		await shop.country("GB", "Britain");
		await shop.country("AT", "Austria");

		const added = await shop.call(() =>
			addTitle({
				data: {
					titleNumber: 21237,
					name: "The Third Man",
					yearMade: 1949,
					certificationCode: "PG",
					rating: 5,
					review: "Holly Martins arrives in post-war Vienna.",
					mainLanguageCode: "GB",
					categoryCodes: ["THR", "NOIR", "BRIT"],
					countryCode: "GB",
					tmdbMatch: null,
				},
			}),
		);

		expect(added).toEqual({ added: true, titleNumber: 21237 });
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 21237 } })),
		).toEqual({
			titleNumber: 21237,
			name: "The Third Man",
			sortTitle: "Third Man, The",
			secondTitle: null,
			yearMade: 1949,
			certification: { code: "PG", description: "Parental guidance" },
			rating: 5,
			review: "Holly Martins arrives in post-war Vienna.",
			mainLanguage: { code: "GB", description: "English" },
			otherLanguages: [],
			categories: [
				{ code: "THR", description: "Thriller" },
				{ code: "NOIR", description: "Film noir" },
				{ code: "BRIT", description: "British" },
			],
			countries: [{ code: "GB", description: "Britain" }],
			keywords: null,
			addedDate: "2026-10-15",
			tmdbMatch: null,
			posterPath: null,
			credits: [],
		});
	});

	test("refuses a Title number another Title has, saving nothing", async () => {
		const shop = await testShop();
		await shop.category("THR", "Thriller");
		await shop.title(
			{ title_number: 21237, name: "Made-Up Film" },
			{ categories: ["DRAMA"] },
		);

		const added = await shop.call(() =>
			addTitle({
				data: {
					...blankDetails,
					titleNumber: 21237,
					name: "The Third Man",
					categoryCodes: ["THR"],
				},
			}),
		);

		expect(added).toEqual({ added: false, reason: "titleNumberInUse" });
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 21237 } })),
		).toMatchObject({
			name: "Made-Up Film",
			categories: [{ code: "DRAMA", description: "DRAMA" }],
			addedDate: null,
		});
	});

	test("refuses the Title number of a Title merged into another, which old Copy labels and links still carry", async () => {
		const shop = await testShop();
		const survivor = await shop.title({ title_number: 1866 });
		await shop.mergedTitle(21237, survivor);

		const added = await shop.call(() =>
			addTitle({ data: { ...blankDetails, titleNumber: 21237 } }),
		);

		expect(added).toEqual({ added: false, reason: "titleNumberInUse" });
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 21237 } })),
		).toBeNull();
	});

	test.each([
		["with no name", { name: " " }],
		["with Title number 0", { titleNumber: 0 }],
		["with a Title number below 0", { titleNumber: -21237 }],
		["made before 1880", { yearMade: 1879 }],
		["made after 2100", { yearMade: 2101 }],
		["with no stars", { rating: 0 }],
		["with more than 5 stars", { rating: 6 }],
		["in a Category twice", { categoryCodes: ["THR", "NOIR", "THR"] }],
		[
			"matched on TMDB to neither a film nor a series",
			// As a browser could send it, whatever the types say.
			{ tmdbMatch: { mediaType: "person" as "movie", tmdbId: 1092 } },
		],
		[
			"matched on TMDB to no ID",
			{ tmdbMatch: { mediaType: "movie" as const, tmdbId: 0 } },
		],
	])("refuses a Title %s, saving nothing", async (_, refused) => {
		const shop = await testShop();
		await shop.category("THR");
		await shop.category("NOIR");
		const title = { ...blankDetails, titleNumber: 21237, ...refused };

		await expect(shop.call(() => addTitle({ data: title }))).rejects.toThrow();

		expect(
			await shop.call(() =>
				titlePage({ data: { titleNumber: title.titleNumber } }),
			),
		).toBeNull();
	});

	describe("sorts it", () => {
		test.each([
			["The Third Man", "Third Man, The"],
			["THE THIRD MAN", "THIRD MAN, THE"],
			["A Fistful of Dynamite", "Fistful of Dynamite, A"],
			["An American Werewolf in London", "American Werewolf in London, An"],
			["La Haine", "Haine, La"],
			["Le Samouraï", "Samouraï, Le"],
			["L'Avventura", "Avventura, L'"],
			["L’Atalante", "Atalante, L’"],
			["Les Diaboliques", "Diaboliques, Les"],
			["Das Boot", "Boot, Das"],
			["Der Untergang", "Untergang, Der"],
			["El Topo", "Topo, El"],
			["Il Postino", "Postino, Il"],
			["Un Prophète", "Prophète, Un"],
			["Une Femme est une Femme", "Femme est une Femme, Une"],
		])("named %s as %s, moving its leading article to the end", async (name, sortTitle) => {
			const shop = await testShop();

			await shop.call(() =>
				addTitle({ data: { ...blankDetails, titleNumber: 21237, name } }),
			);

			expect(
				await shop.call(() => titlePage({ data: { titleNumber: 21237 } })),
			).toMatchObject({ name, sortTitle });
		});

		test.each([
			["no article", "Vertigo"],
			["a word that starts like an article", "Thelma & Louise"],
			["another word that starts like an article", "Lady Vengeance"],
			["initials that start like l'", "L.A. Confidential"],
			["an article inside it", "Night of the Hunter"],
		])("named with %s by its name", async (_, name) => {
			const shop = await testShop();

			await shop.call(() =>
				addTitle({ data: { ...blankDetails, titleNumber: 21237, name } }),
			);

			expect(
				await shop.call(() => titlePage({ data: { titleNumber: 21237 } })),
			).toMatchObject({ name, sortTitle: name });
		});

		test("by its name without the spaces typed around it and its article", async () => {
			const shop = await testShop();

			await shop.call(() =>
				addTitle({
					data: {
						...blankDetails,
						titleNumber: 21237,
						name: "  The  Third Man ",
					},
				}),
			);

			expect(
				await shop.call(() => titlePage({ data: { titleNumber: 21237 } })),
			).toMatchObject({ name: "The  Third Man", sortTitle: "Third Man, The" });
		});
	});
});

describe("editing a Title", () => {
	/** The Third Man as it was imported, its details as legacy had them. */
	async function importedThirdMan(shop: TestShop) {
		await shop.certification("12", "12");
		await shop.certification("PG", "Parental guidance");
		await shop.language("GB", "English");
		await shop.language("DE", "German");
		await shop.category("NOIR", "Film noir");
		await shop.category("WAR", "War");
		await shop.category("DRAMA", "Drama");
		await shop.country("GB", "Britain");
		await shop.title(
			{
				title_number: 1866,
				name: "THE THIRD MAN",
				second_title: "DER DRITTE MANN",
				sort_title: "THIRD MAN, THE",
				keywords: "noir vienna",
				certification_code: "PG",
				year_made: 1948,
				rating: 4,
				description: "An imported review.",
			},
			{
				mainLanguage: "GB",
				otherLanguages: ["DE"],
				categories: ["DRAMA", "WAR"],
				countries: ["GB"],
			},
		);
	}

	test("changes everything on its form, and keeps its Title number, second title and keywords", async () => {
		const shop = await testShop();
		await importedThirdMan(shop);
		await shop.country("AT", "Austria");

		const updated = await shop.call(() =>
			updateTitle({
				data: {
					titleNumber: 1866,
					name: "The Third Man",
					yearMade: 1949,
					certificationCode: "12",
					rating: 5,
					review: "Holly Martins arrives in post-war Vienna.",
					mainLanguageCode: "GB",
					categoryCodes: ["NOIR", "DRAMA"],
					countryCode: "AT",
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
			secondTitle: "DER DRITTE MANN",
			yearMade: 1949,
			certification: { code: "12", description: "12" },
			rating: 5,
			review: "Holly Martins arrives in post-war Vienna.",
			mainLanguage: { code: "GB", description: "English" },
			otherLanguages: [{ code: "DE", description: "German" }],
			categories: [
				{ code: "NOIR", description: "Film noir" },
				{ code: "DRAMA", description: "Drama" },
			],
			countries: [{ code: "AT", description: "Austria" }],
			keywords: "noir vienna",
			addedDate: null,
			tmdbMatch: null,
			posterPath: null,
			credits: [],
		});
	});

	test("saves details left blank as none, and trims what's typed", async () => {
		const shop = await testShop();
		await importedThirdMan(shop);

		await shop.call(() =>
			updateTitle({
				data: {
					...blankDetails,
					titleNumber: 1866,
					name: " The Third Man\n",
					review: " \n ",
					mainLanguageCode: "GB",
				},
			}),
		);

		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({
			name: "The Third Man",
			yearMade: null,
			certification: null,
			rating: null,
			review: null,
			categories: [],
		});
	});

	test("with a Country it was made in keeps the other Countries it was made in", async () => {
		const shop = await testShop();
		await shop.title(
			{ title_number: 1866 },
			{ mainLanguage: "GB", countries: ["GB", "AT"] },
		);

		await shop.call(() =>
			updateTitle({
				data: {
					...blankDetails,
					titleNumber: 1866,
					mainLanguageCode: "GB",
					countryCode: "GB",
				},
			}),
		);

		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({
			countries: [
				{ code: "AT", description: "AT" },
				{ code: "GB", description: "GB" },
			],
		});
	});

	test("with another Country makes that the only Country it was made in", async () => {
		const shop = await testShop();
		await shop.country("IT", "Italy");
		await shop.title(
			{ title_number: 1866 },
			{ mainLanguage: "GB", countries: ["GB", "AT"] },
		);

		await shop.call(() =>
			updateTitle({
				data: {
					...blankDetails,
					titleNumber: 1866,
					mainLanguageCode: "GB",
					countryCode: "IT",
				},
			}),
		);

		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({ countries: [{ code: "IT", description: "Italy" }] });
	});

	test("with no Country leaves it made in none", async () => {
		const shop = await testShop();
		await shop.title(
			{ title_number: 1866 },
			{ mainLanguage: "GB", countries: ["GB", "AT"] },
		);

		await shop.call(() =>
			updateTitle({
				data: { ...blankDetails, titleNumber: 1866, mainLanguageCode: "GB" },
			}),
		);

		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({ countries: [] });
	});

	test("changing its main Language keeps its other Languages", async () => {
		const shop = await testShop();
		await importedThirdMan(shop);
		await shop.language("IT", "Italian");

		await shop.call(() =>
			updateTitle({
				data: {
					...blankDetails,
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
					...blankDetails,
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

	test("with no main Language leaves a Title spoken in no other Language with none", async () => {
		const shop = await testShop();
		await shop.title({ title_number: 1866 }, { mainLanguage: "GB" });

		const updated = await shop.call(() =>
			updateTitle({ data: { ...blankDetails, titleNumber: 1866 } }),
		);

		expect(updated).toEqual({ updated: true });
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({ mainLanguage: null, otherLanguages: [] });
	});

	test("refuses to leave a Title spoken in other Languages with no main one, changing nothing", async () => {
		const shop = await testShop();
		await importedThirdMan(shop);

		const updated = await shop.call(() =>
			updateTitle({
				data: {
					...blankDetails,
					titleNumber: 1866,
					name: "The Third Man",
					mainLanguageCode: null,
				},
			}),
		);

		expect(updated).toEqual({ updated: false, reason: "needsMainLanguage" });
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({
			name: "THE THIRD MAN",
			mainLanguage: { code: "GB", description: "English" },
			otherLanguages: [{ code: "DE", description: "German" }],
			categories: [
				{ code: "DRAMA", description: "Drama" },
				{ code: "WAR", description: "War" },
			],
		});
	});

	test.each([
		["with no name", { name: " " }],
		["made before 1880", { yearMade: 1879 }],
		["with more than 5 stars", { rating: 6 }],
		["in a Category twice", { categoryCodes: ["WAR", "WAR"] }],
	])("refuses details %s, changing nothing", async (_, refused) => {
		const shop = await testShop();
		await importedThirdMan(shop);

		await expect(
			shop.call(() =>
				updateTitle({
					data: {
						...blankDetails,
						titleNumber: 1866,
						mainLanguageCode: "GB",
						...refused,
					},
				}),
			),
		).rejects.toThrow();

		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({ name: "THE THIRD MAN", yearMade: 1948, rating: 4 });
	});

	test("changes no Title for a Title number no Title has", async () => {
		const shop = await testShop();
		await shop.title({ title_number: 1866, name: "Made-Up Film" });

		const updated = await shop.call(() =>
			updateTitle({
				data: { ...blankDetails, titleNumber: 1867, name: "The Third Man" },
			}),
		);

		expect(updated).toEqual({ updated: false, reason: "noSuchTitle" });
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1867 } })),
		).toBeNull();
		expect(
			await shop.call(() => findTitle({ data: { query: "third man" } })),
		).toEqual({ found: "none" });
	});
});
