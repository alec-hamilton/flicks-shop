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
  /** The most searches it was answering at once. */
  mostAtOnce: number;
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
 * including this one, e.g. to fail a search part-way through a run. Each answer takes a turn of
 * the event loop, as a real one takes time, so searches made at once overlap.
 */
export function fakeTmdb(
  recorded: RecordedSearches,
  beforeSearch: (searches: string[]) => void = () => undefined
): FakeTmdb {
  let atOnce = 0;
  const fake: FakeTmdb = {
    searches: [],
    mostAtOnce: 0,
    searchFilms: (query, year) =>
      search(`films: ${searched(query, year)}`, () =>
        answer(recorded.films, searched(query, year))
      ),
    searchTv: (query, year) =>
      search(`tv: ${searched(query, year)}`, () =>
        answer(recorded.tv, searched(query, year))
      ),
  };
  function searched(query: string, year?: number): string {
    return year === undefined ? query : `${query} in ${year}`;
  }
  async function search<T>(note: string, found: () => T): Promise<T> {
    fake.searches.push(note);
    beforeSearch(fake.searches);
    atOnce++;
    fake.mostAtOnce = Math.max(fake.mostAtOnce, atOnce);
    try {
      await new Promise((resolve) => setImmediate(resolve));
      return found();
    } finally {
      atOnce--;
    }
  }
  return fake;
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
