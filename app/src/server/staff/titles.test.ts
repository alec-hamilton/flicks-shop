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

/**
 * A new Title's details as the Title form sends them, with every one it needs filled in: made in
 * 1949, Certificate PG, 3 stars, a Review, English (GB) as its main Language, in the first
 * Category in the test's database, and made in Britain (GB). The test adds what they pick from
 * (`choices`) unless a Title it adds has them.
 */
const titleDetails = {
	name: "Made-Up Film",
	yearMade: 1949,
	certificationCode: "PG",
	rating: 3,
	review: "A made-up Review.",
	mainLanguageCode: "GB",
	categoryIds: [1],
	countryCodes: ["GB"],
	tmdbMatch: null,
};

/** Adds what `titleDetails` picks from: Certificate PG, English, Drama as Category 1, and Britain. */
async function choices(shop: TestShop) {
	await shop.certification("PG", "Parental guidance");
	await shop.language("GB", "English");
	await shop.category("Drama");
	await shop.country("GB", "Britain");
}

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
			await choices(shop);
			const imported = await shop.title({ title_number: 21236 });
			await shop.copy({ title: imported, boughtDate: "2026-10-15" });
			await shop.call(
				() => addTitle({ data: { ...titleDetails, titleNumber: 21400 } }),
				{ now: new Date("2026-10-15T10:00:00+01:00") },
			);
			await shop.call(
				() => addTitle({ data: { ...titleDetails, titleNumber: 21300 } }),
				{ now: new Date("2026-10-15T10:05:00+01:00") },
			);

			expect(await shop.call(() => suggestedTitleNumber())).toBe(21301);
		});

		test("follows the newest in the new-film run, after Staff fill a gap in the back catalogue", async () => {
			const shop = await testShop();
			await choices(shop);
			await shop.call(
				() => addTitle({ data: { ...titleDetails, titleNumber: 21237 } }),
				{ now: new Date("2026-10-15T10:00:00+01:00") },
			);
			await shop.call(
				() => addTitle({ data: { ...titleDetails, titleNumber: 1950 } }),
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

test("the Title form offers every Certification, Language, Category and Country, by description or name", async () => {
	const shop = await testShop();
	await shop.certification("PG", "Parental guidance");
	await shop.certification("15", "15");
	await shop.language("GB", "English");
	await shop.language("CN", "Cantonese");
	const thriller = await shop.category("Thriller");
	const filmNoir = await shop.category("Film noir");
	await shop.country("GB-WLS", "Wales");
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
			{ id: filmNoir.id, name: "Film noir" },
			{ id: thriller.id, name: "Thriller" },
		],
		countries: [
			{ code: "AT", description: "Austria" },
			{ code: "GB", description: "Britain" },
			{ code: "GB-WLS", description: "Wales" },
		],
	});
});

describe("adding a Title", () => {
	test("saves its form fields, its Categories in order, its Countries, and the day it was added", async () => {
		const shop = await testShop();
		await shop.certification("PG", "Parental guidance");
		await shop.language("GB", "English");
		const filmNoir = await shop.category("Film noir");
		const thriller = await shop.category("Thriller");
		const british = await shop.category("British");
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
					categoryIds: [thriller.id, filmNoir.id, british.id],
					countryCodes: ["GB", "AT"],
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
				{ id: thriller.id, name: "Thriller" },
				{ id: filmNoir.id, name: "Film noir" },
				{ id: british.id, name: "British" },
			],
			countries: [
				{ code: "AT", description: "Austria" },
				{ code: "GB", description: "Britain" },
			],
			keywords: null,
			addedDate: "2026-10-15",
			tmdbMatch: null,
			posterPath: null,
			credits: [],
			releases: [],
		});
	});

	test("refuses a Title number another Title has, saving nothing", async () => {
		const shop = await testShop();
		await choices(shop);
		const thriller = await shop.category("Thriller");
		await shop.title(
			{ title_number: 21237, name: "Made-Up Film" },
			{ categories: ["Drama"] },
		);

		const added = await shop.call(() =>
			addTitle({
				data: {
					...titleDetails,
					titleNumber: 21237,
					name: "The Third Man",
					categoryIds: [thriller.id],
				},
			}),
		);

		expect(added).toEqual({ added: false, reason: "titleNumberInUse" });
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 21237 } })),
		).toMatchObject({
			name: "Made-Up Film",
			categories: [{ name: "Drama" }],
			addedDate: null,
		});
	});

	test("refuses the Title number of a Title merged into another, which old Copy labels and links still carry", async () => {
		const shop = await testShop();
		await choices(shop);
		const survivor = await shop.title({ title_number: 1866 });
		await shop.mergedTitle(21237, survivor);

		const added = await shop.call(() =>
			addTitle({ data: { ...titleDetails, titleNumber: 21237 } }),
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
		["with no year made", { yearMade: null }],
		["made before 1880", { yearMade: 1879 }],
		["made after 2100", { yearMade: 2101 }],
		["made in a year and a half", { yearMade: 1949.5 }],
		["with no Certificate", { certificationCode: null }],
		["with a blank Certificate", { certificationCode: "" }],
		["with no Star rating", { rating: null }],
		["with no stars", { rating: 0 }],
		["with more than 5 stars", { rating: 6 }],
		["with no Review", { review: "" }],
		["with a Review of only spaces", { review: " \n\t " }],
		["with no main Language", { mainLanguageCode: null }],
		["with a blank main Language", { mainLanguageCode: "" }],
		["in no Category", { categoryIds: [] }],
		["in a Category twice", { categoryIds: [1, 2, 1] }],
		["made in no Country", { countryCodes: [] }],
		["made in a Country twice", { countryCodes: ["GB", "GB"] }],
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
		// Numbered 1 and 2, the first Categories in the test's database.
		await choices(shop);
		await shop.category("Film noir");
		// As a browser could send it, whatever the types say.
		const title = {
			...titleDetails,
			titleNumber: 21237,
			...refused,
		} as Parameters<typeof addTitle>[0]["data"];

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
			await choices(shop);

			await shop.call(() =>
				addTitle({ data: { ...titleDetails, titleNumber: 21237, name } }),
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
			await choices(shop);

			await shop.call(() =>
				addTitle({ data: { ...titleDetails, titleNumber: 21237, name } }),
			);

			expect(
				await shop.call(() => titlePage({ data: { titleNumber: 21237 } })),
			).toMatchObject({ name, sortTitle: name });
		});

		test("by its name without the spaces typed around it and its article", async () => {
			const shop = await testShop();
			await choices(shop);

			await shop.call(() =>
				addTitle({
					data: {
						...titleDetails,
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
				categories: ["Drama", "War"],
				countries: ["GB"],
			},
		);
		return { filmNoir, drama };
	}

	test("changes everything on its form, and keeps its Title number, second title and keywords", async () => {
		const shop = await testShop();
		const { filmNoir, drama } = await importedThirdMan(shop);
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
			secondTitle: "DER DRITTE MANN",
			yearMade: 1949,
			certification: { code: "12", description: "12" },
			rating: 5,
			review: "Holly Martins arrives in post-war Vienna.",
			mainLanguage: { code: "GB", description: "English" },
			otherLanguages: [{ code: "DE", description: "German" }],
			categories: [
				{ id: filmNoir.id, name: "Film noir" },
				{ id: drama.id, name: "Drama" },
			],
			countries: [{ code: "AT", description: "Austria" }],
			keywords: "noir vienna",
			addedDate: null,
			tmdbMatch: null,
			posterPath: null,
			credits: [],
			releases: [],
		});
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
			await shop.call(() => findTitle({ data: { query: "third man" } })),
		).toEqual({ found: "none" });
	});
});
