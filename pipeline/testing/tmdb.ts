import type {
  Clock,
  TmdbClient,
  TmdbFilm,
  TmdbSearchPage,
  TmdbSeries,
} from "../tmdb";

/**
 * Synthetic TMDB search results, shaped as TMDB's API returns them. Nothing here comes from TMDB.
 */

export function tmdbFilm(
  row: Partial<TmdbFilm> & { id: number; title: string; release_date: string }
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

export function tmdbSeries(
  row: Partial<TmdbSeries> & {
    id: number;
    name: string;
    first_air_date: string;
  }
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

/** The first of `pages` pages of results, of 20 each. */
export function firstPage<T>(results: T[], pages = 1): TmdbSearchPage<T> {
  return {
    page: 1,
    results,
    total_pages: pages,
    total_results: pages === 1 ? results.length : pages * 20,
  };
}

/** A recorded answer: the first page of results, or all of them if they fit on one. */
type Answer<T> = T[] | TmdbSearchPage<T>;

/**
 * What TMDB answers each search with, by what was searched for: the query, followed by
 * " in <year>" for a search within a year. A search not listed finds nothing.
 */
export interface RecordedSearches {
  films?: Record<string, Answer<TmdbFilm>>;
  tv?: Record<string, Answer<TmdbSeries>>;
}

/** A TMDB client answering with recorded results, noting every search, e.g. "films: HAMLET". */
export interface FakeTmdb extends TmdbClient {
  searches: string[];
}

function answer<T>(
  answers: Record<string, Answer<T>> | undefined,
  searched: string
) {
  const found = answers?.[searched] ?? [];
  return Array.isArray(found) ? firstPage(found) : found;
}

/**
 * A fake TMDB client. `beforeSearch` runs before each search is answered, with the searches so far
 * including this one, e.g. to fail a search part-way through a run.
 */
export function fakeTmdb(
  recorded: RecordedSearches,
  beforeSearch: (searches: string[]) => void = () => undefined
): FakeTmdb {
  const searches: string[] = [];
  return {
    searches,
    async searchFilms(query, year) {
      const searched = year === undefined ? query : `${query} in ${year}`;
      searches.push(`films: ${searched}`);
      beforeSearch(searches);
      return answer(recorded.films, searched);
    },
    async searchTv(query, year) {
      const searched = year === undefined ? query : `${query} in ${year}`;
      searches.push(`tv: ${searched}`);
      beforeSearch(searches);
      return answer(recorded.tv, searched);
    },
  };
}

/** A clock whose time only passes when something sleeps, which it does at once. */
export function fakeClock(): Clock {
  let now = 0;
  return {
    now: () => now,
    sleep: async (ms) => {
      now += ms;
    },
  };
}
