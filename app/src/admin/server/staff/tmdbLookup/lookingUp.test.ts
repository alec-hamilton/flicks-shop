import { describe, expect, test } from "vitest";
import { testShop } from "#/admin/testing/shop";
import {
	fakeTmdb,
	tmdbFilm,
	tmdbSeries,
	unansweringTmdb,
} from "#/admin/testing/tmdb";
import { searchTmdb } from "../titles";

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

	test("lists films TMDB marks adult, as the shop stocks some", async () => {
		const shop = await testShop();
		const tmdb = fakeTmdb({
			films: {
				"The Private Afternoons of Pamela Mann in 1974": [
					tmdbFilm({
						id: 4774,
						title: "The Private Afternoons of Pamela Mann",
						release_date: "1974-01-01",
						adult: true,
					}),
				],
			},
		});

		const found = await shop.call(
			() =>
				searchTmdb({
					data: {
						name: "The Private Afternoons of Pamela Mann",
						yearMade: 1974,
					},
				}),
			{ tmdb },
		);

		expect(found).toMatchObject({
			answered: true,
			candidates: [{ tmdbMatch: { mediaType: "movie", tmdbId: 4774 } }],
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
