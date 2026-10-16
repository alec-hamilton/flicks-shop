import { describe, expect, test } from "vitest";
import type { TmdbCandidate } from "#/server/staff/tmdbLookup.server";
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

/** What TMDB has for The Third Man beyond its search result, as the shop has it. */
const thirdManDetails = {
	certification: { code: "PG", description: "Parental guidance" },
	country: { code: "GB", description: "BRITAIN" },
};

/** What TMDB has for a film beyond its search result, where the shop has none of it. */
const noDetails = { certification: null, country: null };

/** The Title form as Staff filled it in to search: just the name. */
const searched: PickedFields = {
	name: "third man",
	yearMade: "",
	certificationCode: "",
	review: "",
	mainLanguageCode: "",
	countryCode: "",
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

	test("fills a blank Certificate, review, main Language and Country with TMDB's UK certificate, overview, original language and country of origin", () => {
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
			countryCode: "GB",
			offers: {
				certification: null,
				review: null,
				mainLanguage: null,
				country: null,
			},
		});
	});

	test("keeps the Certificate, review, main Language and Country Staff have, offering TMDB's in their place", () => {
		expect(
			pickTmdbCandidate(
				{
					...searched,
					certificationCode: "12",
					review: "The shop's own review.",
					mainLanguageCode: "DE",
					countryCode: "AT",
				},
				thirdMan,
				thirdManDetails,
			),
		).toMatchObject({
			certificationCode: "12",
			review: "The shop's own review.",
			mainLanguageCode: "DE",
			countryCode: "AT",
			offers: {
				certification: { code: "PG", description: "Parental guidance" },
				review: "Holly Martins arrives in post-war Vienna.",
				mainLanguage: { code: "GB", description: "English" },
				country: { code: "GB", description: "BRITAIN" },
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
					countryCode: "GB",
				},
				thirdMan,
				thirdManDetails,
			),
		).toMatchObject({
			offers: {
				certification: null,
				review: null,
				mainLanguage: null,
				country: null,
			},
		});
	});

	test("leaves what TMDB doesn't have as it was", () => {
		expect(
			pickTmdbCandidate(
				{ ...searched, mainLanguageCode: "DE", countryCode: "AT" },
				{ ...thirdMan, year: null, overview: null, mainLanguage: null },
				noDetails,
			),
		).toEqual({
			tmdbMatch: { mediaType: "movie", tmdbId: 1092 },
			name: "The Third Man",
			yearMade: "",
			certificationCode: "",
			review: "",
			mainLanguageCode: "DE",
			countryCode: "AT",
			offers: {
				certification: null,
				review: null,
				mainLanguage: null,
				country: null,
			},
		});
	});
});
