/**
 * TMDB's API, as the TMDB lookup on the Title form uses it: searches of its films and TV series,
 * as the pipeline's seeder makes them, and a film's or series' details with its credits. Staff
 * code talks to TMDB only through `TmdbClient`, so tests can answer with recorded results. Only
 * server code holds the token.
 */

/** A film as TMDB's film search lists it. */
export type TmdbFilm = {
	adult: boolean;
	backdrop_path: string | null;
	genre_ids: number[];
	id: number;
	original_language: string;
	original_title: string;
	overview: string;
	popularity: number;
	poster_path: string | null;
	/** YYYY-MM-DD, or empty when TMDB doesn't know it. */
	release_date: string;
	title: string;
	video: boolean;
	vote_average: number;
	vote_count: number;
};

/** A TV series as TMDB's TV search lists it. */
export type TmdbSeries = {
	adult: boolean;
	backdrop_path: string | null;
	/** YYYY-MM-DD, or empty when TMDB doesn't know it. */
	first_air_date: string;
	genre_ids: number[];
	id: number;
	name: string;
	origin_country: string[];
	original_language: string;
	original_name: string;
	overview: string;
	popularity: number;
	poster_path: string | null;
	vote_average: number;
	vote_count: number;
};

/** One page of a TMDB search's results. */
export type TmdbSearchPage<T> = {
	page: number;
	results: T[];
	total_pages: number;
	total_results: number;
};

/** Someone's credit in a film's or series' cast, as TMDB has it. */
export type TmdbCastCredit = {
	id: number;
	name: string;
	character: string;
	/** Their place in the billing, 0 first. */
	order: number;
	known_for_department: string;
};

/** Someone's credit in a film's or series' crew: one for each of their jobs, as TMDB calls them. */
export type TmdbCrewCredit = {
	id: number;
	name: string;
	/** Such as Director or Screenplay. */
	job: string;
	department: string;
};

/** Who TMDB credits on a film or series. */
export type TmdbCredits = {
	cast: TmdbCastCredit[];
	crew: TmdbCrewCredit[];
};

/** A film's details as TMDB has them, with its credits: the part of them the lookup knows. */
export type TmdbFilmDetails = {
	id: number;
	title: string;
	original_language: string;
	overview: string;
	poster_path: string | null;
	/** YYYY-MM-DD, or empty when TMDB doesn't know it. */
	release_date: string;
	credits: TmdbCredits;
};

/** A TV series' details as TMDB has them, with its credits: the part of them the lookup knows. */
export type TmdbSeriesDetails = {
	id: number;
	name: string;
	original_language: string;
	overview: string;
	poster_path: string | null;
	/** YYYY-MM-DD, or empty when TMDB doesn't know it. */
	first_air_date: string;
	credits: TmdbCredits;
};

/**
 * Each search finds the first page of what could be called `query`, made in `year` if given.
 * Every call throws `TmdbUnavailable` when TMDB doesn't answer.
 */
export type TmdbClient = {
	searchFilms(query: string, year?: number): Promise<TmdbSearchPage<TmdbFilm>>;
	searchTv(query: string, year?: number): Promise<TmdbSearchPage<TmdbSeries>>;
	/** The film with this TMDB ID. */
	film(id: number): Promise<TmdbFilmDetails>;
	/** The TV series with this TMDB ID. */
	series(id: number): Promise<TmdbSeriesDetails>;
};

/**
 * What a client throws when TMDB doesn't answer: a call times out, fails, meets a 5xx, or TMDB
 * says too many requests.
 */
export class TmdbUnavailable extends Error {}

const apiUrl = "https://api.themoviedb.org/3";

/** How long a call may take before it fails, while Staff wait at the counter. */
const timeoutMs = 10_000;

/**
 * TMDB's API over HTTP, with an API Read Access Token: TMDB_READ_ACCESS_TOKEN, a Worker secret,
 * or in `.dev.vars` in development. Names come in British English where TMDB has them, as the
 * shop names its Titles.
 */
export class TmdbHttpClient implements TmdbClient {
	constructor(private readonly token: string | undefined) {}

	searchFilms(query: string, year?: number) {
		return this.get<TmdbSearchPage<TmdbFilm>>("search/movie", {
			query,
			include_adult: "false",
			page: "1",
			...(year === undefined ? {} : { year: String(year) }),
		});
	}

	searchTv(query: string, year?: number) {
		return this.get<TmdbSearchPage<TmdbSeries>>("search/tv", {
			query,
			include_adult: "false",
			page: "1",
			...(year === undefined ? {} : { first_air_date_year: String(year) }),
		});
	}

	film(id: number) {
		return this.get<TmdbFilmDetails>(`movie/${id}`, {
			append_to_response: "credits",
		});
	}

	series(id: number) {
		return this.get<TmdbSeriesDetails>(`tv/${id}`, {
			append_to_response: "credits",
		});
	}

	private async get<T>(
		path: string,
		query: Record<string, string>,
	): Promise<T> {
		if (!this.token) {
			throw new Error(
				"TMDB_READ_ACCESS_TOKEN isn't set: put it in app/.dev.vars, or set it as the Worker's secret.",
			);
		}
		const url = new URL(`${apiUrl}/${path}`);
		url.search = new URLSearchParams({
			...query,
			language: "en-GB",
		}).toString();
		let response: Response;
		try {
			response = await fetch(url, {
				headers: {
					accept: "application/json",
					authorization: `Bearer ${this.token}`,
				},
				signal: AbortSignal.timeout(timeoutMs),
			});
		} catch (error) {
			// Timed out, or the network failed.
			throw new TmdbUnavailable((error as Error).message, { cause: error });
		}
		if (response.status >= 500 || response.status === 429) {
			throw new TmdbUnavailable(
				`TMDB answered ${response.status} ${response.statusText}`,
			);
		}
		if (!response.ok) {
			throw new Error(
				`TMDB answered ${response.status} ${response.statusText}`,
			);
		}
		return (await response.json()) as T;
	}
}
