import { describe, expect, test } from "vitest";
import { type TestShop, testShop } from "#/testing/shop";
import {
	fakeTmdb,
	tmdbCast,
	tmdbCrewCredit,
	tmdbFilm,
	tmdbFilmDetails,
	tmdbReleases,
	tmdbSeries,
	tmdbSeriesDetails,
	unansweringTmdb,
} from "#/testing/tmdb";
import type { TmdbCredits } from "../tmdb";
import type { TitlePage } from "./catalogue.server";
import {
	addTitle,
	searchTmdb,
	titlePage,
	tmdbPickDetails,
	updateTitle,
} from "./titles";

/**
 * A new Title's details as the Title form sends them, with every one it needs filled in: made in
 * 1949, Certificate PG, 3 stars, a Review, English (GB) as its main Language, in the first
 * Category in the test's database, and made in Britain (GB). The test adds what they pick from
 * (`choices`).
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
	await shop.language("GB", "English", "en");
	await shop.category("Drama");
	await shop.country("GB", "Britain");
}

/** A Title page's credits as Staff read them: each Role, with the names credited in it. */
function namesByRole(page: TitlePage | null) {
	return page?.credits.map(({ role, people }) => [
		role,
		people.map((person) => person.name),
	]);
}

/** The Third Man as TMDB has it, its cast listed out of billing order. */
const thirdMan = tmdbFilmDetails({
	id: 1092,
	title: "The Third Man",
	release_date: "1949-08-31",
	poster_path: "/third-man.jpg",
	credits: {
		cast: tmdbCast([
			"Joseph Cotten",
			"Alida Valli",
			"Orson Welles",
			"Trevor Howard",
			"Paul Hörbiger",
			"Ernst Deutsch",
			"Erich Ponto",
			"Siegfried Breuer",
			"Geoffrey Keen",
			"Bernard Lee",
		]).reverse(),
		crew: [
			tmdbCrewCredit("Graham Greene", "Screenplay"),
			tmdbCrewCredit("Carol Reed", "Director"),
			tmdbCrewCredit("Robert Krasker", "Director of Photography"),
		],
	},
});

describe("looking a Title up on TMDB", () => {
	test("by name and year lists TMDB's films then its TV series, each with what it would fill in", async () => {
		const shop = await testShop();
		await shop.language("GB", "English", "en");
		await shop.language("DE", "German", "de");
		const tmdb = fakeTmdb({
			films: {
				"The Third Man in 1949": [
					tmdbFilm({
						id: 1092,
						title: "The Third Man",
						release_date: "1949-08-31",
						overview: "Holly Martins arrives in post-war Vienna.",
						original_language: "en",
					}),
					tmdbFilm({
						id: 8077,
						title: "Der dritte Mann",
						release_date: "",
						poster_path: null,
						original_language: "de",
					}),
				],
			},
			tv: {
				"The Third Man in 1949": [
					tmdbSeries({
						id: 5521,
						name: "The Third Man",
						first_air_date: "1949-10-04",
						overview: "Harry Lime's adventures.",
					}),
				],
			},
		});

		const found = await shop.call(
			() => searchTmdb({ data: { name: " The Third Man ", yearMade: 1949 } }),
			{ tmdb },
		);

		expect(found).toEqual({
			answered: true,
			candidates: [
				{
					tmdbMatch: { mediaType: "movie", tmdbId: 1092 },
					name: "The Third Man",
					year: 1949,
					posterPath: "/poster-1092.jpg",
					overview: "Holly Martins arrives in post-war Vienna.",
					mainLanguage: { code: "GB", description: "English" },
				},
				{
					tmdbMatch: { mediaType: "movie", tmdbId: 8077 },
					name: "Der dritte Mann",
					year: null,
					posterPath: null,
					overview: null,
					mainLanguage: { code: "DE", description: "German" },
				},
				{
					tmdbMatch: { mediaType: "tv", tmdbId: 5521 },
					name: "The Third Man",
					year: 1949,
					posterPath: "/poster-5521.jpg",
					overview: "Harry Lime's adventures.",
					mainLanguage: { code: "GB", description: "English" },
				},
			],
		});
	});

	test("by name alone searches every year", async () => {
		const shop = await testShop();
		const tmdb = fakeTmdb({
			films: {
				"The Third Man": [
					tmdbFilm({
						id: 1092,
						title: "The Third Man",
						release_date: "1949-08-31",
					}),
				],
			},
		});

		const found = await shop.call(
			() => searchTmdb({ data: { name: "The Third Man", yearMade: null } }),
			{ tmdb },
		);

		expect(found).toMatchObject({
			answered: true,
			candidates: [{ tmdbMatch: { mediaType: "movie", tmdbId: 1092 } }],
		});
	});

	test.each([
		["no Language has", "ja"],
		["several Languages have", "zh"],
	])("offers no main Language for an original language %s the ISO 639-1 code of", async (_, originalLanguage) => {
		const shop = await testShop();
		await shop.language("GB", "English", "en");
		await shop.language("MAN", "Mandarin", "zh");
		await shop.language("CAN", "Cantonese", "zh");
		const tmdb = fakeTmdb({
			films: {
				"In the Mood for Love": [
					tmdbFilm({
						id: 843,
						title: "In the Mood for Love",
						release_date: "2000-09-29",
						original_language: originalLanguage,
					}),
				],
			},
		});

		const found = await shop.call(
			() =>
				searchTmdb({ data: { name: "In the Mood for Love", yearMade: null } }),
			{ tmdb },
		);

		expect(found).toMatchObject({
			answered: true,
			candidates: [{ mainLanguage: null }],
		});
	});

	test("finds nothing TMDB doesn't list", async () => {
		const shop = await testShop();

		const found = await shop.call(() =>
			searchTmdb({ data: { name: "Made-Up Film", yearMade: 2001 } }),
		);

		expect(found).toEqual({ answered: true, candidates: [] });
	});

	test("says when TMDB doesn't answer", async () => {
		const shop = await testShop();

		const found = await shop.call(
			() => searchTmdb({ data: { name: "The Third Man", yearMade: 1949 } }),
			{ tmdb: unansweringTmdb() },
		);

		expect(found).toEqual({ answered: false });
	});

	test("refuses a search with no name", async () => {
		const shop = await testShop();

		await expect(
			shop.call(() => searchTmdb({ data: { name: " ", yearMade: 1949 } })),
		).rejects.toThrow();
	});
});

describe("saving a Title's TMDB match", () => {
	test("sets its TMDB media type, ID and poster, and credits TMDB's director and its first 8 cast as Stars, in billing order", async () => {
		const shop = await testShop();
		await choices(shop);

		const added = await shop.call(
			() =>
				addTitle({
					data: {
						...titleDetails,
						titleNumber: 21237,
						name: "The Third Man",
						tmdbMatch: { mediaType: "movie", tmdbId: 1092 },
					},
				}),
			{ tmdb: fakeTmdb({ filmDetails: [thirdMan] }) },
		);

		expect(added).toEqual({ added: true, titleNumber: 21237 });
		const page = await shop.call(() =>
			titlePage({ data: { titleNumber: 21237 } }),
		);
		expect(page).toMatchObject({
			tmdbMatch: { mediaType: "movie", tmdbId: 1092 },
			posterPath: "/third-man.jpg",
		});
		expect(namesByRole(page)).toEqual([
			["Director", ["CAROL REED"]],
			[
				"Star",
				[
					"JOSEPH COTTEN",
					"ALIDA VALLI",
					"ORSON WELLES",
					"TREVOR HOWARD",
					"PAUL HÖRBIGER",
					"ERNST DEUTSCH",
					"ERICH PONTO",
					"SIEGFRIED BREUER",
				],
			],
		]);
	});

	test("credits each of TMDB's directors, in TMDB's order", async () => {
		const shop = await testShop();
		await choices(shop);
		const redShoes = tmdbFilmDetails({
			id: 19542,
			title: "The Red Shoes",
			release_date: "1948-09-06",
			credits: {
				cast: [],
				crew: [
					tmdbCrewCredit("Michael Powell", "Director"),
					tmdbCrewCredit("Emeric Pressburger", "Screenplay"),
					tmdbCrewCredit("Emeric Pressburger", "Director"),
				],
			},
		});

		await shop.call(
			() =>
				addTitle({
					data: {
						...titleDetails,
						titleNumber: 21237,
						tmdbMatch: { mediaType: "movie", tmdbId: 19542 },
					},
				}),
			{ tmdb: fakeTmdb({ filmDetails: [redShoes] }) },
		);

		const page = await shop.call(() =>
			titlePage({ data: { titleNumber: 21237 } }),
		);
		expect(namesByRole(page)).toEqual([
			["Director", ["MICHAEL POWELL", "EMERIC PRESSBURGER"]],
		]);
	});

	test("of a TV series credits the series' cast, and takes no poster TMDB doesn't have", async () => {
		const shop = await testShop();
		await choices(shop);
		const series = tmdbSeriesDetails({
			id: 5521,
			name: "The Third Man",
			first_air_date: "1959-10-04",
			poster_path: null,
			credits: { cast: tmdbCast(["Michael Rennie"]), crew: [] },
		});

		await shop.call(
			() =>
				addTitle({
					data: {
						...titleDetails,
						titleNumber: 21237,
						tmdbMatch: { mediaType: "tv", tmdbId: 5521 },
					},
				}),
			{ tmdb: fakeTmdb({ seriesDetails: [series] }) },
		);

		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 21237 } })),
		).toMatchObject({
			tmdbMatch: { mediaType: "tv", tmdbId: 5521 },
			posterPath: null,
			credits: [{ role: "Star", people: [{ name: "MICHAEL RENNIE" }] }],
		});
	});

	test("when TMDB doesn't answer adds nothing, and says so", async () => {
		const shop = await testShop();

		const added = await shop.call(
			() =>
				addTitle({
					data: {
						...titleDetails,
						titleNumber: 21237,
						tmdbMatch: { mediaType: "movie", tmdbId: 1092 },
					},
				}),
			{ tmdb: unansweringTmdb() },
		);

		expect(added).toEqual({ added: false, reason: "tmdbDidNotAnswer" });
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 21237 } })),
		).toBeNull();
	});
});

describe("the People a TMDB match credits", () => {
	/**
	 * Adds a Title with a TMDB match to a film crediting these people, and gives back each of its
	 * credits: its Role and who it credits.
	 */
	async function creditedFromTmdb(
		shop: TestShop,
		credits: TmdbCredits,
		titleNumber = 21237,
	) {
		await choices(shop);
		const film = tmdbFilmDetails({
			id: titleNumber,
			title: "Made-Up Film",
			release_date: "2001-01-01",
			credits,
		});
		await shop.call(
			() =>
				addTitle({
					data: {
						...titleDetails,
						titleNumber,
						tmdbMatch: { mediaType: "movie", tmdbId: titleNumber },
					},
				}),
			{ tmdb: fakeTmdb({ filmDetails: [film] }) },
		);
		const page = await shop.call(() => titlePage({ data: { titleNumber } }));
		return page?.credits.flatMap(({ role, people }) =>
			people.map((person) => ({ role, ...person })),
		);
	}

	test.each([
		["in capitals", { forenames: "CAROL", surname: "REED" }, "Carol Reed"],
		[
			"split another way",
			{ forenames: "GUILLERMO", surname: "DEL TORO" },
			"Guillermo del Toro",
		],
		["with only a surname", { forenames: null, surname: "MADONNA" }, "Madonna"],
	])("are the Person whose forenames and surname together are their name %s, ignoring case", async (_, name, tmdbName) => {
		const shop = await testShop();
		const person = await shop.person(name);

		const credits = await creditedFromTmdb(shop, {
			cast: [],
			crew: [tmdbCrewCredit(tmdbName, "Director")],
		});

		expect(credits).toEqual([
			{
				role: "Director",
				personId: person.id,
				name: tmdbName.toUpperCase(),
			},
		]);
	});

	test("are the first added of several People with that name", async () => {
		const shop = await testShop();
		const first = await shop.person({ forenames: "JOHN", surname: "SMITH" });
		await shop.person({ forenames: "JOHN", surname: "SMITH" });

		const credits = await creditedFromTmdb(shop, {
			cast: [],
			crew: [tmdbCrewCredit("John Smith", "Director")],
		});

		expect(credits).toMatchObject([{ personId: first.id }]);
	});

	test("are each added as a new Person, in capitals, unless one has their name spelt the same", async () => {
		const shop = await testShop();
		const reed = await shop.person({ forenames: "CAROL", surname: "REED" });
		const horbiger = await shop.person({
			forenames: "PAUL",
			surname: "HORBIGER",
		});

		const credits = await creditedFromTmdb(shop, {
			cast: tmdbCast(["Paul Hörbiger", "Joseph Cotten"]),
			crew: [tmdbCrewCredit("Carol Reed", "Director")],
		});

		expect(credits).toEqual([
			{ role: "Director", personId: reed.id, name: "CAROL REED" },
			{ role: "Star", personId: expect.any(Number), name: "PAUL HÖRBIGER" },
			{ role: "Star", personId: expect.any(Number), name: "JOSEPH COTTEN" },
		]);
		const [, hoerbiger, cotten] = credits ?? [];
		expect(
			new Set([reed.id, horbiger.id, hoerbiger?.personId, cotten?.personId])
				.size,
		).toBe(4);
	});

	test("added by one lookup are the same People to the next, so a director's films stay together", async () => {
		const shop = await testShop();
		const crew = [tmdbCrewCredit("Carol Reed", "Director")];

		const [first] =
			(await creditedFromTmdb(shop, { cast: [], crew }, 21237)) ?? [];
		const [second] =
			(await creditedFromTmdb(shop, { cast: [], crew }, 21238)) ?? [];

		expect(second?.personId).toBe(first?.personId);
	});

	test("include one Person who directs and stars, credited in both Roles", async () => {
		const shop = await testShop();

		const credits = await creditedFromTmdb(shop, {
			cast: tmdbCast(["Orson Welles", "Joseph Cotten"]),
			crew: [tmdbCrewCredit("Orson Welles", "Director")],
		});

		const [director, star] = credits ?? [];
		expect(credits?.map(({ role, name }) => [role, name])).toEqual([
			["Director", "ORSON WELLES"],
			["Star", "ORSON WELLES"],
			["Star", "JOSEPH COTTEN"],
		]);
		expect(star?.personId).toBe(director?.personId);
	});

	test("named in the cast and crew in different cases are one new Person", async () => {
		const shop = await testShop();

		const credits = await creditedFromTmdb(shop, {
			cast: tmdbCast(["ORSON WELLES"]),
			crew: [tmdbCrewCredit("Orson Welles", "Director")],
		});

		const [director, star] = credits ?? [];
		expect(star?.personId).toBe(director?.personId);
	});

	test("credit someone TMDB casts more than once a single time, among the first 8 people cast", async () => {
		const shop = await testShop();

		const credits = await creditedFromTmdb(shop, {
			cast: tmdbCast([
				"Peter Sellers",
				"George C. Scott",
				"Peter Sellers",
				"Sterling Hayden",
				"Peter Sellers",
				"Keenan Wynn",
				"Slim Pickens",
				"Peter Bull",
				"James Earl Jones",
				"Tracy Reed",
				"Jack Creley",
			]),
			crew: [],
		});

		expect(credits?.map(({ name }) => name)).toEqual([
			"PETER SELLERS",
			"GEORGE C. SCOTT",
			"STERLING HAYDEN",
			"KEENAN WYNN",
			"SLIM PICKENS",
			"PETER BULL",
			"JAMES EARL JONES",
			"TRACY REED",
		]);
	});
});

describe("changing a Title's TMDB match", () => {
	/** The Third Man as TMDB has its 1959 TV series. */
	const thirdManSeries = tmdbSeriesDetails({
		id: 5521,
		name: "The Third Man",
		first_air_date: "1959-10-04",
		credits: {
			cast: tmdbCast(["Michael Rennie"]),
			crew: [tmdbCrewCredit("Paul Henreid", "Director")],
		},
	});
	const tmdb = fakeTmdb({
		filmDetails: [thirdMan],
		seriesDetails: [thirdManSeries],
	});

	/** The Third Man as it was imported, crediting its director, a star and its writer. */
	async function importedThirdMan(shop: TestShop) {
		await choices(shop);
		const title = await shop.title({
			title_number: 1866,
			name: "THE THIRD MAN",
		});
		await shop.credit(
			title,
			await shop.person({ forenames: "CAROL", surname: "REED" }),
			{ role_id: 1 },
		);
		await shop.credit(
			title,
			await shop.person({ forenames: "JOSEPH", surname: "COTTEN" }),
			{ role_id: 2 },
		);
		await shop.credit(
			title,
			await shop.person({ forenames: "GRAHAM", surname: "GREENE" }),
			{ role_id: 8 },
		);
	}

	/** Saves The Third Man's details, as imported, with this TMDB match. */
	function matching(
		tmdbMatch: { mediaType: "movie" | "tv"; tmdbId: number } | null,
		client = tmdb,
	) {
		return (shop: TestShop) =>
			shop.call(
				() =>
					updateTitle({
						data: {
							...titleDetails,
							titleNumber: 1866,
							name: "THE THIRD MAN",
							tmdbMatch,
						},
					}),
				{ tmdb: client },
			);
	}

	async function creditsOf(shop: TestShop) {
		const page = await shop.call(() =>
			titlePage({ data: { titleNumber: 1866 } }),
		);
		return namesByRole(page);
	}

	test("replaces the credits the old match gave and keeps the shop's, one TMDB also gives included", async () => {
		const shop = await testShop();
		await importedThirdMan(shop);
		await matching({ mediaType: "tv", tmdbId: 5521 })(shop);

		const updated = await matching({ mediaType: "movie", tmdbId: 1092 })(shop);

		expect(updated).toEqual({ updated: true });
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({
			tmdbMatch: { mediaType: "movie", tmdbId: 1092 },
			posterPath: "/third-man.jpg",
		});
		expect(await creditsOf(shop)).toEqual([
			["Director", ["CAROL REED"]],
			[
				"Star",
				[
					"JOSEPH COTTEN",
					"ALIDA VALLI",
					"ORSON WELLES",
					"TREVOR HOWARD",
					"PAUL HÖRBIGER",
					"ERNST DEUTSCH",
					"ERICH PONTO",
					"SIEGFRIED BREUER",
				],
			],
			["Screenplay", ["GRAHAM GREENE"]],
		]);
	});

	test("to none removes the match, its poster and the credits it gave, and keeps the shop's", async () => {
		const shop = await testShop();
		await importedThirdMan(shop);
		await matching({ mediaType: "movie", tmdbId: 1092 })(shop);

		const updated = await matching(null)(shop);

		expect(updated).toEqual({ updated: true });
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({ tmdbMatch: null, posterPath: null });
		expect(await creditsOf(shop)).toEqual([
			["Director", ["CAROL REED"]],
			["Star", ["JOSEPH COTTEN"]],
			["Screenplay", ["GRAHAM GREENE"]],
		]);
	});

	test("refuses when TMDB doesn't answer for the new match, changing nothing", async () => {
		const shop = await testShop();
		await importedThirdMan(shop);
		await matching({ mediaType: "tv", tmdbId: 5521 })(shop);

		const updated = await shop.call(
			() =>
				updateTitle({
					data: {
						...titleDetails,
						titleNumber: 1866,
						name: "The Third Man",
						tmdbMatch: { mediaType: "movie", tmdbId: 1092 },
					},
				}),
			{ tmdb: unansweringTmdb() },
		);

		expect(updated).toEqual({ updated: false, reason: "tmdbDidNotAnswer" });
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({
			name: "THE THIRD MAN",
			tmdbMatch: { mediaType: "tv", tmdbId: 5521 },
		});
		expect(await creditsOf(shop)).toContainEqual([
			"Star",
			["JOSEPH COTTEN", "MICHAEL RENNIE"],
		]);
	});

	test("not at all leaves its poster and credits as they are, without asking TMDB", async () => {
		const shop = await testShop();
		await importedThirdMan(shop);
		await matching({ mediaType: "movie", tmdbId: 1092 })(shop);
		const before = await creditsOf(shop);

		const updated = await shop.call(
			() =>
				updateTitle({
					data: {
						...titleDetails,
						titleNumber: 1866,
						name: "The Third Man",
						tmdbMatch: { mediaType: "movie", tmdbId: 1092 },
					},
				}),
			{ tmdb: unansweringTmdb() },
		);

		expect(updated).toEqual({ updated: true });
		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({ name: "The Third Man", posterPath: "/third-man.jpg" });
		expect(await creditsOf(shop)).toEqual(before);
	});

	test("not at all keeps the poster an imported Title has with no match, from the website", async () => {
		const shop = await testShop();
		await choices(shop);
		await shop.title({ title_number: 1866, tmdb_poster_path: "/website.jpg" });

		await matching(null, unansweringTmdb())(shop);

		expect(
			await shop.call(() => titlePage({ data: { titleNumber: 1866 } })),
		).toMatchObject({ tmdbMatch: null, posterPath: "/website.jpg" });
	});
});

describe("the UK certificate picking a TMDB match fills in", () => {
	/** The Certificates the shop has, as imported. */
	async function shopCertificates(shop: TestShop) {
		for (const code of ["U", "PG", "12", "15", "18"]) {
			await shop.certification(code);
		}
		await shop.certification("UC", "Uc");
	}

	/** The Certificate TMDB has for this film's UK release, as Staff would be offered it. */
	async function certificateOf(
		shop: TestShop,
		releaseDates: ReturnType<typeof tmdbReleases>[],
	) {
		const film = tmdbFilmDetails({
			id: 155,
			title: "The Dark Knight",
			release_date: "2008-07-16",
			release_dates: { results: releaseDates },
		});
		return await shop.call(
			() =>
				tmdbPickDetails({
					data: { tmdbMatch: { mediaType: "movie", tmdbId: 155 } },
				}),
			{ tmdb: fakeTmdb({ filmDetails: [film] }) },
		);
	}

	test("is the one its latest UK physical release has", async () => {
		const shop = await testShop();
		await shopCertificates(shop);

		const certificate = await certificateOf(shop, [
			tmdbReleases("US", [["PG-13", 5, "2008-12-09"]]),
			tmdbReleases("GB", [
				["12A", 3, "2008-07-24"],
				["15", 5, "2008-10-22"],
				["12", 6, "2012-01-01"],
			]),
		]);

		expect(certificate).toMatchObject({
			answered: true,
			certification: { code: "15", description: "15" },
		});
	});

	test("without a physical release is the latest UK release's that has one, a 12A as the 12 it would be on disc", async () => {
		const shop = await testShop();
		await shopCertificates(shop);

		const certificate = await certificateOf(shop, [
			tmdbReleases("GB", [
				["12A", 1, "2010-07-08"],
				["12A", 3, "2010-07-16"],
				["", 3, "2020-08-12"],
			]),
		]);

		expect(certificate).toMatchObject({
			answered: true,
			certification: { code: "12", description: "12" },
		});
	});

	test("matches the shop's Certificate whatever its case", async () => {
		const shop = await testShop();
		await shopCertificates(shop);

		const certificate = await certificateOf(shop, [
			tmdbReleases("GB", [["Uc", 5, "2004-01-01"]]),
		]);

		expect(certificate).toMatchObject({
			answered: true,
			certification: { code: "UC", description: "Uc" },
		});
	});

	test.each([
		["no UK release", [tmdbReleases("US", [["R", 3, "1971-12-19"]])]],
		[
			"only UK releases with none",
			[tmdbReleases("GB", [["", 3, "1971-12-19"]])],
		],
		[
			"a UK certificate the shop has no Certificate for",
			[tmdbReleases("GB", [["X", 3, "1971-12-19"]])],
		],
	])("is none for a film with %s", async (_, releaseDates) => {
		const shop = await testShop();
		await shopCertificates(shop);

		expect(await certificateOf(shop, releaseDates)).toMatchObject({
			answered: true,
			certification: null,
		});
	});

	test("of a TV series is its UK content rating", async () => {
		const shop = await testShop();
		await shopCertificates(shop);
		const series = tmdbSeriesDetails({
			id: 1399,
			name: "Made-Up Series",
			first_air_date: "2011-04-17",
			content_ratings: {
				results: [
					{ iso_3166_1: "US", rating: "TV-MA" },
					{ iso_3166_1: "GB", rating: "18" },
				],
			},
		});

		const certificate = await shop.call(
			() =>
				tmdbPickDetails({
					data: { tmdbMatch: { mediaType: "tv", tmdbId: 1399 } },
				}),
			{ tmdb: fakeTmdb({ seriesDetails: [series] }) },
		);

		expect(certificate).toMatchObject({
			answered: true,
			certification: { code: "18", description: "18" },
		});
	});

	test("says when TMDB doesn't answer", async () => {
		const shop = await testShop();

		const certificate = await shop.call(
			() =>
				tmdbPickDetails({
					data: { tmdbMatch: { mediaType: "movie", tmdbId: 155 } },
				}),
			{ tmdb: unansweringTmdb() },
		);

		expect(certificate).toEqual({ answered: false });
	});
});

describe("the Countries picking a TMDB match fills in", () => {
	/** Some of the Countries the shop has. */
	async function shopCountries(shop: TestShop) {
		await shop.country("GB", "Britain");
		await shop.country("GB-WLS", "Wales");
		await shop.country("AT", "Austria");
		await shop.country("US", "America");
	}

	/** The Countries the shop has for a film made in TMDB's origin countries, by description. */
	async function countriesOf(shop: TestShop, originCountries: string[]) {
		const film = tmdbFilmDetails({
			id: 1092,
			title: "The Third Man",
			release_date: "1949-09-02",
			origin_country: originCountries,
		});
		return await shop.call(
			() =>
				tmdbPickDetails({
					data: { tmdbMatch: { mediaType: "movie", tmdbId: 1092 } },
				}),
			{ tmdb: fakeTmdb({ filmDetails: [film] }) },
		);
	}

	test("are the shop's Countries with a film's origin countries' ISO codes, by description", async () => {
		const shop = await testShop();
		await shopCountries(shop);

		expect(await countriesOf(shop, ["GB", "AT"])).toMatchObject({
			answered: true,
			countries: [
				{ code: "AT", description: "Austria" },
				{ code: "GB", description: "Britain" },
			],
		});
	});

	// CW, Curaçao, stands for a country TMDB lists after the shop's Country list was written.
	test("skip an origin country no Country has", async () => {
		const shop = await testShop();
		await shopCountries(shop);

		expect(await countriesOf(shop, ["CW", "US"])).toMatchObject({
			answered: true,
			countries: [{ code: "US", description: "America" }],
		});
	});

	test.each([
		["no origin countries", []],
		["only origin countries no Country has", ["CW"]],
	])("are none for a film with %s", async (_, originCountries) => {
		const shop = await testShop();
		await shopCountries(shop);

		expect(await countriesOf(shop, originCountries)).toMatchObject({
			answered: true,
			countries: [],
		});
	});

	test("of a TV series are its origin countries'", async () => {
		const shop = await testShop();
		await shopCountries(shop);
		const series = tmdbSeriesDetails({
			id: 1399,
			name: "Made-Up Series",
			first_air_date: "2011-04-17",
			origin_country: ["US", "GB"],
		});

		const details = await shop.call(
			() =>
				tmdbPickDetails({
					data: { tmdbMatch: { mediaType: "tv", tmdbId: 1399 } },
				}),
			{ tmdb: fakeTmdb({ seriesDetails: [series] }) },
		);

		expect(details).toMatchObject({
			answered: true,
			countries: [
				{ code: "US", description: "America" },
				{ code: "GB", description: "Britain" },
			],
		});
	});
});
