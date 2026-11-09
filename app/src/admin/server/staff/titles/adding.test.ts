import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import { choices, titleDetails } from "#/admin/testing/titles";
import {
	addTitle,
	suggestedTitleNumbers,
	titleFormChoices,
	titlePage,
} from "../titles";

describe("the suggested Title numbers", () => {
	describe("for a new Title", () => {
		describe("before any Title is added in the admin", () => {
			test("is one more than the Title in the new-Title run whose first Copy was bought most recently", async () => {
				const shop = await testShop();
				const recent = await shop.title({ title_number: 21230 });
				await shop.copy({ title: recent, boughtDate: "2026-09-24" });
				const restocked = await shop.title({ title_number: 21250 });
				await shop.copy({ title: restocked, boughtDate: "2026-09-10" });
				await shop.copy({ title: restocked, boughtDate: "2026-10-10" });
				const older = await shop.title({ title_number: 21240 });
				await shop.copy({ title: older, boughtDate: "2026-08-20" });

				expect(await shop.call(() => suggestedTitleNumbers())).toMatchObject({
					newTitle: 21231,
				});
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

				expect(await shop.call(() => suggestedTitleNumbers())).toMatchObject({
					newTitle: 21237,
				});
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

			expect(await shop.call(() => suggestedTitleNumbers())).toMatchObject({
				newTitle: 21240,
			});
		});

		test("skips Title numbers the old system used", async () => {
			const shop = await testShop();
			const newest = await shop.title({ title_number: 21236 });
			await shop.copy({ title: newest, boughtDate: "2026-09-26" });
			await shop.usedTitleNumber(21237);
			await shop.usedTitleNumber(21238);

			expect(await shop.call(() => suggestedTitleNumbers())).toMatchObject({
				newTitle: 21239,
			});
		});

		test("passes over Titles outside the new-Title run, 20000 to 29999", async () => {
			const shop = await testShop();
			const newest = await shop.title({ title_number: 21236 });
			await shop.copy({ title: newest, boughtDate: "2026-09-26" });
			const backCatalogue = await shop.title({ title_number: 1950 });
			await shop.copy({ title: backCatalogue, boughtDate: "2026-10-10" });
			const pastTheRun = await shop.title({ title_number: 30001 });
			await shop.copy({ title: pastTheRun, boughtDate: "2026-10-12" });

			expect(await shop.call(() => suggestedTitleNumbers())).toMatchObject({
				newTitle: 21237,
			});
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

				expect(await shop.call(() => suggestedTitleNumbers())).toMatchObject({
					newTitle: 21301,
				});
			});

			test("follows the newest in the new-Title run, after Staff fill a gap in the back catalogue", async () => {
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

				expect(await shop.call(() => suggestedTitleNumbers())).toMatchObject({
					newTitle: 21238,
				});
			});
		});

		test("is 20000 when no Title is in the new-Title run", async () => {
			const shop = await testShop();
			await shop.title({ title_number: 1950 });

			expect(await shop.call(() => suggestedTitleNumbers())).toMatchObject({
				newTitle: 20000,
			});
		});
	});

	describe("for an older Title", () => {
		test("is the lowest number below 20000 that no Title, merged Title or used Title number has", async () => {
			const shop = await testShop();
			const survivor = await shop.title({ title_number: 1 });
			await shop.title({ title_number: 2 });
			await shop.mergedTitle(3, survivor);
			await shop.usedTitleNumber(4);
			await shop.usedTitleNumber(5);
			await shop.title({ title_number: 7 });

			expect(await shop.call(() => suggestedTitleNumbers())).toMatchObject({
				olderTitle: 6,
			});
		});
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
					alternativeTitle: "Der dritte Mann",
					alternativeSpellings: "3rd man\nthird mann",
					yearMade: 1949,
					certificationCode: "PG",
					rating: 5,
					review: "Holly Martins arrives in post-war Vienna.",
					runningTimeMinutes: 104,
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
			alternativeTitle: "Der dritte Mann",
			yearMade: 1949,
			certification: { code: "PG", description: "Parental guidance" },
			rating: 5,
			review: "Holly Martins arrives in post-war Vienna.",
			runningTimeMinutes: 104,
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
			alternativeSpellings: "3rd man\nthird mann",
			addedDate: "2026-10-15",
			tmdbMatch: null,
			posterPath: null,
			credits: [],
			releases: [],
			featured: false,
		});
	});

	test("saves its alternative title and spellings as typed, capitals and accents included, without spaces at either end", async () => {
		const shop = await testShop();
		await choices(shop);

		await shop.call(() =>
			addTitle({
				data: {
					...titleDetails,
					titleNumber: 21237,
					alternativeTitle: " Le Troisième Homme\n",
					alternativeSpellings: " \n3rd man\n  third mann\n ",
				},
			}),
		);

		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 21237 } })),
		).toMatchObject({
			alternativeTitle: "Le Troisième Homme",
			alternativeSpellings: "3rd man\n  third mann",
		});
	});

	test("saves no alternative title or spellings for boxes left blank", async () => {
		const shop = await testShop();
		await choices(shop);

		await shop.call(() =>
			addTitle({
				data: {
					...titleDetails,
					titleNumber: 21237,
					alternativeTitle: "",
					alternativeSpellings: " \n ",
				},
			}),
		);

		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 21237 } })),
		).toMatchObject({ alternativeTitle: null, alternativeSpellings: null });
	});

	test("refuses a running time that isn't a whole number of minutes from 1 up, saving nothing", async () => {
		const shop = await testShop();
		await choices(shop);

		for (const refused of [null, 0, -104, 104.5, "104", 3_000_000_000]) {
			await expect(
				shop.call(() =>
					addTitle({
						data: {
							...titleDetails,
							titleNumber: 21237,
							runningTimeMinutes: refused,
						} as Parameters<typeof addTitle>[0]["data"],
					}),
				),
			).rejects.toThrow();
		}
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 21237 } })),
		).toBeNull();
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

	test("refuses a Title number the old system used, which old discs, Rentals and links may still carry", async () => {
		const shop = await testShop();
		await choices(shop);
		await shop.usedTitleNumber(360);

		const added = await shop.call(() =>
			addTitle({ data: { ...titleDetails, titleNumber: 360 } }),
		);

		expect(added).toEqual({ added: false, reason: "titleNumberUsedBefore" });
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 360 } })),
		).toBeNull();
	});

	test("takes a free Title number below the new-Title run, as an older Title does", async () => {
		const shop = await testShop();
		await choices(shop);
		await shop.usedTitleNumber(360);

		const added = await shop.call(() =>
			addTitle({ data: { ...titleDetails, titleNumber: 361 } }),
		);

		expect(added).toEqual({ added: true, titleNumber: 361 });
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
