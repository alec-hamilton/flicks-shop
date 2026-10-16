import { describe, expect, test } from "vitest";
import type { TmdbCandidate } from "#/server/staff/tmdbLookup.server";
import { pickTmdbCandidate } from "./tmdbMatch";

/** The Third Man as a TMDB search finds it. */
const thirdMan: TmdbCandidate = {
	tmdbMatch: { mediaType: "movie", tmdbId: 1092 },
	name: "The Third Man",
	year: 1949,
	posterPath: "/third-man.jpg",
	overview: "Holly Martins arrives in post-war Vienna.",
	mainLanguage: { code: "GB", description: "English" },
};

describe("picking a TMDB candidate on the Title form", () => {
	test("makes it the Title's TMDB match", () => {
		expect(
			pickTmdbCandidate({ review: "", mainLanguageCode: "" }, thirdMan),
		).toMatchObject({ tmdbMatch: { mediaType: "movie", tmdbId: 1092 } });
	});

	test("fills a blank review and main Language with TMDB's overview and original language", () => {
		expect(
			pickTmdbCandidate({ review: " \n", mainLanguageCode: "" }, thirdMan),
		).toMatchObject({
			review: "Holly Martins arrives in post-war Vienna.",
			mainLanguageCode: "GB",
			offers: { review: null, mainLanguage: null },
		});
	});

	test("keeps the review and main Language Staff have, offering TMDB's in their place", () => {
		expect(
			pickTmdbCandidate(
				{ review: "The shop's own review.", mainLanguageCode: "DE" },
				thirdMan,
			),
		).toMatchObject({
			review: "The shop's own review.",
			mainLanguageCode: "DE",
			offers: {
				review: "Holly Martins arrives in post-war Vienna.",
				mainLanguage: { code: "GB", description: "English" },
			},
		});
	});

	test("offers nothing Staff have already", () => {
		expect(
			pickTmdbCandidate(
				{
					review: "Holly Martins arrives in post-war Vienna. ",
					mainLanguageCode: "GB",
				},
				thirdMan,
			),
		).toMatchObject({ offers: { review: null, mainLanguage: null } });
	});

	test("leaves what TMDB doesn't have as it was", () => {
		expect(
			pickTmdbCandidate(
				{ review: "", mainLanguageCode: "DE" },
				{ ...thirdMan, overview: null, mainLanguage: null },
			),
		).toEqual({
			tmdbMatch: { mediaType: "movie", tmdbId: 1092 },
			review: "",
			mainLanguageCode: "DE",
			offers: { review: null, mainLanguage: null },
		});
	});
});
