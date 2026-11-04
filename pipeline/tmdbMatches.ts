import { formatCsv } from "./csv";
import { tmdbMediaTypes, type TmdbMediaType } from "./tmdb";

/**
 * The TMDB override file: what `seed-tmdb` found on TMDB for each Title it has searched for, and
 * what reviewers decided among the candidates it was unsure of. The seeder writes it to the
 * overrides folder, one row per Title number, and every `transform` checks it
 * (pipeline/overrides.ts).
 */

export const tmdbMatchesFile = "tmdb-matches.csv";

/** A TMDB film or TV series that could be a Title, with TMDB's names for its fields. */
export interface TmdbCandidate {
  media_type: TmdbMediaType;
  id: number;
  title: string;
  original_title: string;
  year: number | null;
  poster_path: string | null;
  original_language: string | null;
  /** How many people have rated it on TMDB. */
  vote_count: number;
}

/** A TMDB film or TV series, as the file records a Title's match. */
export type TmdbEntry = Pick<
  TmdbCandidate,
  "media_type" | "id" | "poster_path" | "original_language"
>;

/**
 * - confirmed: a reviewer chose the match from the candidates, or said none of them is the Title.
 * - automatic: the seeder was confident of the match.
 * - uncertain: the seeder found candidates but couldn't choose; no reviewer has yet.
 * - none: the seeder found nothing.
 */
export const tmdbMatchStatuses = [
  "confirmed",
  "automatic",
  "uncertain",
  "none",
] as const;

export type TmdbMatchStatus = (typeof tmdbMatchStatuses)[number];

/** What the file records about one Title. */
export interface TmdbMatch {
  titleNumber: number;
  /** Facts about the Title as it was searched for, as the file has them. */
  name: string;
  alternativeTitle: string;
  yearMade: string;
  status: TmdbMatchStatus;
  /**
   * The film or series the Title is: for an automatic match, and a confirmed one unless the
   * reviewer said none.
   */
  tmdb: TmdbEntry | null;
  /** What a reviewer chooses from: for an uncertain match, and kept once they have chosen. */
  candidates: TmdbCandidate[];
}

const columns = [
  "Title number",
  "Name",
  "Alternative title",
  "Year made",
  "Status",
  "Media type",
  "TMDB ID",
  "Poster path",
  "Original language",
  "Candidates",
];

/** The facts about each Title: for people, and checked by nobody. */
export const tmdbMatchFacts = ["Name", "Alternative title", "Year made"];

/** The columns the file must have. */
export const tmdbMatchColumns = columns.filter(
  (column) => !tmdbMatchFacts.includes(column)
);

function isCandidate(value: unknown): value is TmdbCandidate {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const c = value as Record<string, unknown>;
  const isTextOrNull = (v: unknown) => v === null || typeof v === "string";
  return (
    tmdbMediaTypes.includes(c.media_type as TmdbMediaType) &&
    Number.isInteger(c.id) &&
    (c.id as number) > 0 &&
    typeof c.title === "string" &&
    typeof c.original_title === "string" &&
    (c.year === null || Number.isInteger(c.year)) &&
    isTextOrNull(c.poster_path) &&
    isTextOrNull(c.original_language) &&
    Number.isInteger(c.vote_count)
  );
}

/** The candidates in a Candidates field, as the file writes them; null if they aren't. */
export function parseCandidates(text: string): TmdbCandidate[] | null {
  if (text.trim() === "") {
    return [];
  }
  let candidates: unknown;
  try {
    candidates = JSON.parse(text);
  } catch {
    return null;
  }
  return Array.isArray(candidates) && candidates.every(isCandidate)
    ? candidates
    : null;
}

/** The file's text: a row per Title, by Title number. */
export function formatTmdbMatches(matches: TmdbMatch[]): string {
  return formatCsv([
    columns,
    ...[...matches]
      .sort((a, b) => a.titleNumber - b.titleNumber)
      .map((m) => [
        String(m.titleNumber),
        m.name,
        m.alternativeTitle,
        m.yearMade,
        m.status,
        m.tmdb?.media_type ?? "",
        m.tmdb ? String(m.tmdb.id) : "",
        m.tmdb?.poster_path ?? "",
        m.tmdb?.original_language ?? "",
        m.candidates.length > 0 ? JSON.stringify(m.candidates) : "",
      ]),
  ]);
}
