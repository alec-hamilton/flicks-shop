/**
 * TMDB's API, as the seeder uses it: searches of its films and of its TV series. The seeder
 * talks to TMDB only through `TmdbClient`, so tests can answer with recorded results.
 */

/** A film as TMDB's film search lists it. */
export interface TmdbFilm {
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
}

/** A TV series as TMDB's TV search lists it. */
export interface TmdbSeries {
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
}

/** One page of a TMDB search's results. */
export interface TmdbSearchPage<T> {
  page: number;
  results: T[];
  total_pages: number;
  total_results: number;
}

/** What TMDB calls its films (movie) and TV series (tv). */
export const tmdbMediaTypes = ["movie", "tv"] as const;

export type TmdbMediaType = (typeof tmdbMediaTypes)[number];

/**
 * Each search finds the first page of what could be called `query`, made in `year` if given.
 * It throws `TmdbTooManyRequests` when TMDB says too many requests.
 */
export interface TmdbClient {
  searchFilms(query: string, year?: number): Promise<TmdbSearchPage<TmdbFilm>>;
  searchTv(query: string, year?: number): Promise<TmdbSearchPage<TmdbSeries>>;
}

/** What a client throws when TMDB says too many requests (HTTP 429). */
export class TmdbTooManyRequests extends Error {
  constructor(readonly retryAfterSeconds: number) {
    super(
      `TMDB said too many requests: try again after ${retryAfterSeconds} seconds`
    );
  }
}

/** What a client throws when TMDB doesn't answer: a search times out, fails or meets a 5xx. */
export class TmdbUnavailable extends Error {}

/** Time, as the seeder waits on it. */
export interface Clock {
  /** Milliseconds since some fixed point. */
  now(): number;
  sleep(ms: number): Promise<void>;
}

export const systemClock: Clock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/**
 * TMDB's rate limit is about 40 requests a second, and may change
 * (developer.themoviedb.org/docs/rate-limiting). The seeder keeps to half that.
 */
const requestsPerSecond = 20;

/**
 * How many times running TMDB may say too many requests, or not answer, before a search gives up.
 */
const maxAttempts = 5;

/** How long to wait after TMDB first doesn't answer a search. It doubles each time after. */
const unavailableWaitMs = 5_000;

/**
 * A client that keeps to TMDB's rate limit: it starts no more than `requestsPerSecond` searches
 * in any second, waiting when it must. When TMDB says too many requests anyway, it waits as long
 * as TMDB asks and searches again, and when TMDB doesn't answer, it waits a while and searches
 * again: up to `maxAttempts` times in all.
 */
export function rateLimited(tmdb: TmdbClient, clock: Clock): TmdbClient {
  /** When each search of the last second started, oldest first. */
  const started: number[] = [];
  async function start(): Promise<void> {
    for (;;) {
      const now = clock.now();
      while (started.length > 0 && started[0] <= now - 1000) {
        started.shift();
      }
      if (started.length < requestsPerSecond) {
        started.push(now);
        return;
      }
      await clock.sleep(started[0] + 1000 - now);
    }
  }
  async function throttled<T>(search: () => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      await start();
      try {
        return await search();
      } catch (error) {
        if (error instanceof TmdbTooManyRequests) {
          if (attempt === maxAttempts) {
            throw new Error(
              `TMDB said too many requests ${maxAttempts} times running`,
              { cause: error }
            );
          }
          await clock.sleep(error.retryAfterSeconds * 1000);
        } else if (error instanceof TmdbUnavailable) {
          if (attempt === maxAttempts) {
            throw new Error(
              `TMDB didn't answer ${maxAttempts} times running: ${error.message}`,
              { cause: error }
            );
          }
          await clock.sleep(unavailableWaitMs * 2 ** (attempt - 1));
        } else {
          throw error;
        }
      }
    }
  }
  return {
    searchFilms: (query, year) =>
      throttled(() => tmdb.searchFilms(query, year)),
    searchTv: (query, year) => throttled(() => tmdb.searchTv(query, year)),
  };
}

const apiUrl = "https://api.themoviedb.org/3";

/** How long a search may take before it fails. */
const timeoutMs = 30_000;

/**
 * TMDB's API over HTTP, with an API Read Access Token. Names come in British English where TMDB
 * has them, as the shop names its Titles.
 */
export class TmdbHttpClient implements TmdbClient {
  constructor(private readonly token: string) {}

  searchFilms(query: string, year?: number): Promise<TmdbSearchPage<TmdbFilm>> {
    return this.search("movie", query, year === undefined ? {} : { year });
  }

  searchTv(query: string, year?: number): Promise<TmdbSearchPage<TmdbSeries>> {
    return this.search(
      "tv",
      query,
      year === undefined ? {} : { first_air_date_year: year }
    );
  }

  private async search<T>(
    mediaType: TmdbMediaType,
    query: string,
    filter: Record<string, number>
  ): Promise<TmdbSearchPage<T>> {
    const url = new URL(`${apiUrl}/search/${mediaType}`);
    url.search = new URLSearchParams({
      query,
      include_adult: "false",
      language: "en-GB",
      page: "1",
      ...Object.fromEntries(
        Object.entries(filter).map(([name, value]) => [name, String(value)])
      ),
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
    if (response.status >= 500) {
      throw new TmdbUnavailable(
        `TMDB answered ${response.status} ${response.statusText}`
      );
    }
    if (response.status === 429) {
      throw new TmdbTooManyRequests(
        Number(response.headers.get("retry-after")) || 10
      );
    }
    if (!response.ok) {
      throw new Error(
        `TMDB answered ${response.status} ${response.statusText}`
      );
    }
    return (await response.json()) as TmdbSearchPage<T>;
  }
}
