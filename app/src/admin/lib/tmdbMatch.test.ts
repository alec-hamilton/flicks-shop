import { describe, expect, test } from "vitest";
import type { TmdbCandidate } from "#/admin/server/staff/tmdbLookup.server";
import { type PickedFields, pickTmdbCandidate } from "./tmdbMatch";

/** The Third Man as a TMDB search finds it. */
const thirdMan: TmdbCandidate = {
	tmdbMatch: { mediaType: "movie", tmdbId: 1092 },
	name: "The Third Man",
	year: 1949,
	posterPath: "/third-man.jpg",
	overview: "Holly Martins arrives in post-war Vienna.",
	mainLanguage: { code: "GB", description: "English" },
};

/** The Certificate TMDB has for The Third Man's UK release. */
const pg = { code: "PG", description: "Parental guidance" };

/**
 * What else TMDB has for The Third Man, as the shop has it: its UK certificate, Countries and
 * running time.
 */
const thirdManDetails = {
	certification: pg,
	countries: [{ code: "GB", description: "Britain" }],
	runningTimeMinutes: 104,
};

/** The Title form as Staff filled it in to search: just the name. */
const searched: PickedFields = {
	name: "third man",
	yearMade: "",
	certificationCode: "",
	review: "",
	mainLanguageCode: "",
	countryCodes: [],
	runningTimeMinutes: "",
};

describe("picking a TMDB candidate on the Title form", () => {
	test("makes it the Title's TMDB match, with TMDB's name and year in place of those searched for", () => {
		expect(
			pickTmdbCandidate(
				{ ...searched, yearMade: "1948" },
				thirdMan,
				thirdManDetails,
			),
		).toMatchObject({
			tmdbMatch: { mediaType: "movie", tmdbId: 1092 },
			name: "The Third Man",
			yearMade: "1949",
		});
	});

	test("keeps the year typed when TMDB doesn't know one", () => {
		expect(
			pickTmdbCandidate(
				{ ...searched, yearMade: "1949" },
				{ ...thirdMan, year: null },
				thirdManDetails,
			),
		).toMatchObject({ yearMade: "1949" });
	});

	test("fills a blank Certificate, review and main Language with TMDB's UK certificate, overview and original language, and no Countries with TMDB's", () => {
		expect(
			pickTmdbCandidate(
				{ ...searched, review: " \n" },
				thirdMan,
				thirdManDetails,
			),
		).toMatchObject({
			certificationCode: "PG",
			review: "Holly Martins arrives in post-war Vienna.",
			mainLanguageCode: "GB",
			countryCodes: ["GB"],
			offers: { certification: null, review: null, mainLanguage: null },
		});
	});

	test("keeps the Certificate, review and main Language Staff have, offering TMDB's in their place, and the Countries they have, offering none", () => {
		expect(
			pickTmdbCandidate(
				{
					...searched,
					certificationCode: "12",
					review: "The shop's own review.",
					mainLanguageCode: "DE",
					// A Welsh Title keeps Wales, though TMDB says Britain.
					countryCodes: ["GB-WLS"],
				},
				thirdMan,
				thirdManDetails,
			),
		).toMatchObject({
			certificationCode: "12",
			review: "The shop's own review.",
			mainLanguageCode: "DE",
			countryCodes: ["GB-WLS"],
			offers: {
				certification: pg,
				review: "Holly Martins arrives in post-war Vienna.",
				mainLanguage: { code: "GB", description: "English" },
			},
		});
	});

	test("offers nothing Staff have already", () => {
		expect(
			pickTmdbCandidate(
				{
					...searched,
					certificationCode: "PG",
					review: "Holly Martins arrives in post-war Vienna. ",
					mainLanguageCode: "GB",
				},
				thirdMan,
				thirdManDetails,
			),
		).toMatchObject({
			offers: { certification: null, review: null, mainLanguage: null },
		});
	});

	test("fills a blank running time with TMDB's", () => {
		expect(
			pickTmdbCandidate(
				{ ...searched, runningTimeMinutes: " " },
				thirdMan,
				thirdManDetails,
			),
		).toMatchObject({
			runningTimeMinutes: "104",
			offers: { runningTime: null },
		});
	});

	test("keeps the running time Staff have, offering TMDB's in its place, unless it's the same", () => {
		expect(
			pickTmdbCandidate(
				// The DVD's, which plays 4% fast.
				{ ...searched, runningTimeMinutes: "100" },
				thirdMan,
				thirdManDetails,
			),
		).toMatchObject({
			runningTimeMinutes: "100",
			offers: { runningTime: 104 },
		});
		expect(
			pickTmdbCandidate(
				{ ...searched, runningTimeMinutes: "104 " },
				thirdMan,
				thirdManDetails,
			),
		).toMatchObject({
			runningTimeMinutes: "104 ",
			offers: { runningTime: null },
		});
	});

	test("leaves what TMDB doesn't have as it was", () => {
		expect(
			pickTmdbCandidate(
				{
					...searched,
					certificationCode: "",
					mainLanguageCode: "DE",
					runningTimeMinutes: "100",
				},
				{ ...thirdMan, year: null, overview: null, mainLanguage: null },
				{ certification: null, countries: [], runningTimeMinutes: null },
			),
		).toEqual({
			tmdbMatch: { mediaType: "movie", tmdbId: 1092 },
			name: "The Third Man",
			yearMade: "",
			certificationCode: "",
			review: "",
			mainLanguageCode: "DE",
			countryCodes: [],
			runningTimeMinutes: "100",
			offers: {
				certification: null,
				review: null,
				mainLanguage: null,
				runningTime: null,
			},
		});
	});
});
