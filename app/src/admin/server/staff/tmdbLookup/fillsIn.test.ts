import { describe, expect, test } from "vitest";
import { type TestShop, testShop } from "#/admin/testing/shop";
import {
	fakeTmdb,
	tmdbFilmDetails,
	tmdbReleases,
	tmdbSeriesDetails,
	unansweringTmdb,
} from "#/admin/testing/tmdb";
import { tmdbPickDetails } from "../titles";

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

describe("the running time picking a TMDB match fills in", () => {
	/** The running time picking this film fills in, as Staff would be offered it. */
	async function runningTimeOf(shop: TestShop, runtime: number | null) {
		const film = tmdbFilmDetails({
			id: 1092,
			title: "The Third Man",
			release_date: "1949-09-02",
			runtime,
		});
		return await shop.call(
			() =>
				tmdbPickDetails({
					data: { tmdbMatch: { mediaType: "movie", tmdbId: 1092 } },
				}),
			{ tmdb: fakeTmdb({ filmDetails: [film] }) },
		);
	}

	test("is how long TMDB says a film runs, in minutes", async () => {
		const shop = await testShop();

		expect(await runningTimeOf(shop, 104)).toMatchObject({
			answered: true,
			runningTimeMinutes: 104,
		});
	});

	// TMDB gives 0 for a film it has no runtime for, and sometimes nothing.
	test.each([
		0,
		null,
	])("is none for a film whose TMDB `runtime` is %s", async (runtime) => {
		const shop = await testShop();

		expect(await runningTimeOf(shop, runtime)).toMatchObject({
			answered: true,
			runningTimeMinutes: null,
		});
	});

	test("is none for a TV series, as TMDB knows only how long its episodes run, not a disc", async () => {
		const shop = await testShop();
		const series = tmdbSeriesDetails({
			id: 1399,
			name: "Made-Up Series",
			first_air_date: "2011-04-17",
		});

		const details = await shop.call(
			() =>
				tmdbPickDetails({
					data: { tmdbMatch: { mediaType: "tv", tmdbId: 1399 } },
				}),
			{ tmdb: fakeTmdb({ seriesDetails: [series] }) },
		);

		expect(details).toMatchObject({ answered: true, runningTimeMinutes: null });
	});
});
