import {
	type TmdbCastCredit,
	type TmdbClient,
	type TmdbCountryReleases,
	type TmdbCrewCredit,
	type TmdbFilm,
	type TmdbFilmDetails,
	type TmdbSearchPage,
	type TmdbSeries,
	type TmdbSeriesDetails,
	TmdbUnavailable,
} from "#/admin/server/tmdb";

/**
 * Synthetic TMDB results, shaped as TMDB's API returns them, as the pipeline's seeder tests have
 * them. Nothing here comes from TMDB.
 */

/** A film as TMDB's film search lists it, made up but for what's given. */
export function tmdbFilm(
	row: Partial<TmdbFilm> & { id: number; title: string; release_date: string },
): TmdbFilm {
	return {
		adult: false,
		backdrop_path: `/backdrop-${row.id}.jpg`,
		genre_ids: [18],
		original_language: "en",
		original_title: row.title,
		overview: "",
		popularity: 12.5,
		poster_path: `/poster-${row.id}.jpg`,
		video: false,
		vote_average: 7.5,
		vote_count: 1000,
		...row,
	};
}

/** A TV series as TMDB's TV search lists it, made up but for what's given. */
export function tmdbSeries(
	row: Partial<TmdbSeries> & {
		id: number;
		name: string;
		first_air_date: string;
	},
): TmdbSeries {
	return {
		adult: false,
		backdrop_path: `/backdrop-${row.id}.jpg`,
		genre_ids: [35],
		origin_country: ["GB"],
		original_language: "en",
		original_name: row.name,
		overview: "",
		popularity: 8.25,
		poster_path: `/poster-${row.id}.jpg`,
		vote_average: 8,
		vote_count: 500,
		...row,
	};
}

/**
 * A film's details, made in no country, crediting no one, released nowhere and with no running
 * time unless given origin countries, credits, releases and a `runtime`.
 */
export function tmdbFilmDetails(
	row: Partial<TmdbFilmDetails> & {
		id: number;
		title: string;
		release_date: string;
	},
): TmdbFilmDetails {
	return {
		original_language: "en",
		overview: "",
		poster_path: `/poster-${row.id}.jpg`,
		origin_country: [],
		runtime: 0,
		credits: { cast: [], crew: [] },
		release_dates: { results: [] },
		...row,
	};
}

/**
 * A TV series' details, made in no country, crediting no one and rated nowhere unless given origin
 * countries, credits and ratings.
 */
export function tmdbSeriesDetails(
	row: Partial<TmdbSeriesDetails> & {
		id: number;
		name: string;
		first_air_date: string;
	},
): TmdbSeriesDetails {
	return {
		original_language: "en",
		overview: "",
		poster_path: `/poster-${row.id}.jpg`,
		origin_country: [],
		credits: { cast: [], crew: [] },
		content_ratings: { results: [] },
		...row,
	};
}

/**
 * A film's releases in the country with this ISO 3166-1 code, e.g. GB: each its certificate, its
 * TMDB release type (5 for physical) and its day, as YYYY-MM-DD.
 */
export function tmdbReleases(
	country: string,
	releases: [certification: string, type: number, day: string][],
): TmdbCountryReleases {
	return {
		iso_3166_1: country,
		release_dates: releases.map(([certification, type, day]) => ({
			certification,
			descriptors: [],
			iso_639_1: "",
			note: "",
			release_date: `${day}T00:00:00.000Z`,
			type,
		})),
	};
}

let people = 0;

/** A cast of these people, billed in the order given. */
export function tmdbCast(names: string[]): TmdbCastCredit[] {
	return names.map((name, order) => ({
		id: 900_000 + ++people,
		name,
		character: `Character ${order + 1}`,
		order,
		known_for_department: "Acting",
	}));
}

/** A crew credit for someone who did this job, as TMDB calls them. */
export function tmdbCrewCredit(name: string, job: string): TmdbCrewCredit {
	return {
		id: 900_000 + ++people,
		name,
		job,
		department: job === "Director" ? "Directing" : "Crew",
	};
}

/** What TMDB answers with. */
export type RecordedTmdb = {
	/**
	 * What each film search finds, by what was searched for: the query, followed by " in <year>"
	 * for a search within a year. A search not listed finds nothing.
	 */
	films?: Record<string, TmdbFilm[]>;
	/** What each TV search finds, as `films` does. */
	tv?: Record<string, TmdbSeries[]>;
	/** The films TMDB has details of. */
	filmDetails?: TmdbFilmDetails[];
	/** The TV series TMDB has details of. */
	seriesDetails?: TmdbSeriesDetails[];
};

/** The first page of results, holding all of them. */
function onePage<T>(results: T[]): TmdbSearchPage<T> {
	return { page: 1, results, total_pages: 1, total_results: results.length };
}

/**
 * A fake TMDB client, answering with recorded results. Asked for the details of a film or series
 * it has none of, it fails as TMDB's API does.
 */
export function fakeTmdb(recorded: RecordedTmdb = {}): TmdbClient {
	const searched = (query: string, year?: number) =>
		year === undefined ? query : `${query} in ${year}`;
	const details = async <T extends { id: number }>(
		all: T[] | undefined,
		id: number,
	): Promise<T> => {
		const found = all?.find((one) => one.id === id);
		if (!found) {
			throw new Error("TMDB answered 404 Not Found");
		}
		return found;
	};
	return {
		searchFilms: async (query, year) =>
			onePage(recorded.films?.[searched(query, year)] ?? []),
		searchTv: async (query, year) =>
			onePage(recorded.tv?.[searched(query, year)] ?? []),
		film: (id) => details(recorded.filmDetails, id),
		series: (id) => details(recorded.seriesDetails, id),
	};
}

/** A TMDB client that never answers, as when TMDB is down. */
export function unansweringTmdb(): TmdbClient {
	const fail = async (): Promise<never> => {
		throw new TmdbUnavailable("TMDB answered 503 Service Unavailable");
	};
	return { searchFilms: fail, searchTv: fail, film: fail, series: fail };
}
