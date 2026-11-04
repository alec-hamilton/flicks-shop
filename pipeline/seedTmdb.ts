import { rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ClientBase } from "pg";
import {
  readTmdbDecisions,
  readTmdbMatches,
  type InvalidOverride,
  type TmdbDecision,
} from "./overrides";
import type { WrittenReviewList } from "./reconciliation";
import {
  formatCount,
  formatInvalidOverride,
  formatQuantity,
  formatReviewList,
  makeRunFolder,
} from "./report";
import {
  reviewListPath,
  uncertainTmdbMatches,
  writeReviewList,
} from "./reviewLists";
import {
  rateLimited,
  type Clock,
  type TmdbClient,
  type TmdbFilm,
  type TmdbSeries,
} from "./tmdb";
import {
  formatTmdbMatches,
  tmdbMatchesFile,
  tmdbMatchStatuses,
  type TmdbCandidate,
  type TmdbEntry,
  type TmdbMatch,
  type TmdbMatchStatus,
} from "./tmdbMatches";

/** A Title in the clean catalogue, as the seeder searches for it. */
export interface CatalogueTitle {
  titleNumber: number;
  name: string;
  alternativeTitle: string | null;
  yearMade: number | null;
}

/** Every Title in the local clean catalogue, by Title number. */
export async function catalogueTitles(
  client: ClientBase
): Promise<CatalogueTitle[]> {
  const { rows } = await client.query(
    `select title_number as "titleNumber", name, alternative_title as "alternativeTitle",
            year_made as "yearMade"
       from public.title
      order by title_number`
  );
  return rows;
}

/** At most this many candidates go on the list for a Title. */
const candidateLimit = 5;

/** A name ignoring case, accents, spacing, punctuation and a leading The, A or An. */
function normalised(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/^(the|a|an)\s+/, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

/** The year of a TMDB date, YYYY-MM-DD, or null for an empty one. */
function yearOf(date: string): number | null {
  return /^\d{4}/.test(date) ? Number(date.slice(0, 4)) : null;
}

function filmCandidate(film: TmdbFilm): TmdbCandidate {
  return {
    media_type: "movie",
    id: film.id,
    title: film.title,
    original_title: film.original_title,
    year: yearOf(film.release_date),
    poster_path: film.poster_path,
    original_language: film.original_language,
    vote_count: film.vote_count,
  };
}

function seriesCandidate(series: TmdbSeries): TmdbCandidate {
  return {
    media_type: "tv",
    id: series.id,
    title: series.name,
    original_title: series.original_name,
    year: yearOf(series.first_air_date),
    poster_path: series.poster_path,
    original_language: series.original_language,
    vote_count: series.vote_count,
  };
}

/** How many years TMDB's year for a Title may differ from the shop's year made. */
const yearWindow = 2;

/**
 * Whether a candidate's year is within `yearWindow` of the Title's year made. Any year could be
 * that of a Title with none. One with no year, mostly a stub on TMDB, can't be filtered by year,
 * so is left out for a Title with one.
 */
function yearCouldMatch(
  candidate: TmdbCandidate,
  title: CatalogueTitle
): boolean {
  return (
    title.yearMade === null ||
    (candidate.year !== null &&
      Math.abs(candidate.year - title.yearMade) <= yearWindow)
  );
}

/** Whether a candidate is called `query`, in either of its titles. */
function titleMatches(candidate: TmdbCandidate, query: string): boolean {
  return [candidate.title, candidate.original_title].some(
    (t) => normalised(t) === normalised(query)
  );
}

/** A candidate as the TMDB override file records a Title's match to it. */
function entryOf({
  media_type,
  id,
  poster_path,
  original_language,
}: TmdbCandidate): TmdbEntry {
  return { media_type, id, poster_path, original_language };
}

/**
 * Among several candidates with a Title's name, one is still confident when TMDB has at least
 * this many votes for it, and this many times as many as for any of the others.
 */
const dominantVotes = 10;

/**
 * The candidate with a Title's name the seeder is confident of, if any: the only one, or the one
 * with `dominantVotes` votes and `dominantVotes` times any other's. A remake of a famous film, or a
 * stub of one on TMDB, rarely has a tenth of its votes.
 */
function confidentOf(called: TmdbCandidate[]): TmdbCandidate | null {
  if (called.length === 1) {
    return called[0];
  }
  const [top, ...rest] = [...called].sort(
    (a, b) => b.vote_count - a.vote_count
  );
  return top &&
    top.vote_count >= dominantVotes &&
    rest.every((c) => top.vote_count >= dominantVotes * c.vote_count)
    ? top
    : null;
}

/**
 * A name of a Title as TMDB might have it: without a note in brackets at the end, such as
 * "(ORIGINAL)" or "(1930)", and with an article at the end, as in "DEAD LANDS, THE", put first.
 */
function searchable(name: string): string {
  const withoutNote = name.replace(/\s*\([^()]*\)\s*$/, "").trim() || name;
  const articleLast = /^(.+?),\s*(the|a|an)$/i.exec(withoutNote);
  return articleLast ? `${articleLast[2]} ${articleLast[1]}` : withoutNote;
}

/**
 * The series a TV episode disc is of: the name before a series, season, disc, volume, part or
 * episode number, as in "FRIENDS SERIES 6 EPS 17-20" or "GORMENGHAST PT.1", or before a season
 * and episode number, as in "STAR TREK VOYAGER 4.4". Null for a name with none.
 */
function seriesOf(name: string): string | null {
  const numbered =
    /^(.+?)[\s:;,(-]+(?:series|season|disc|disk|vol(?:ume)?|part|pt|eps?|episodes?)\b[\s.]*(?:\d+|[ivx]+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i.exec(
      name
    ) ?? /^(.+?)\s+\d+\.\d+$/.exec(name);
  return numbered ? searchable(numbered[1].trim()) : null;
}

/**
 * Whether a TV series could be the one a disc made in the Title's year made is of: it started
 * by then, or a year after, as the shop and TMDB may date a series' start differently.
 */
function startedBy(series: TmdbCandidate, title: CatalogueTitle): boolean {
  return (
    title.yearMade === null ||
    (series.year !== null && series.year <= title.yearMade + 1)
  );
}

/** What to search for a Title by: its name, then its alternative title if that is different. */
function queries(title: CatalogueTitle): string[] {
  const name = searchable(title.name);
  const alternativeTitle = title.alternativeTitle && searchable(title.alternativeTitle);
  return alternativeTitle && normalised(alternativeTitle) !== normalised(name)
    ? [name, alternativeTitle]
    : [name];
}

/** Adds to a list the candidates it doesn't already have, in order. */
function addNew(list: TmdbCandidate[], more: TmdbCandidate[]): void {
  for (const c of more) {
    if (!list.some((d) => d.media_type === c.media_type && d.id === c.id)) {
      list.push(c);
    }
  }
}

/**
 * TMDB's films and TV series that could be called `query`: the first page of each. Where TMDB has
 * more pages, and the Title has a year made, the first page within that year as well, since a
 * Title with a common name may be on none of the first.
 */
async function find(
  query: string,
  { yearMade }: CatalogueTitle,
  tmdb: TmdbClient
): Promise<TmdbCandidate[]> {
  const films = await tmdb.searchFilms(query);
  const series = await tmdb.searchTv(query);
  const found = [
    ...films.results.map(filmCandidate),
    ...series.results.map(seriesCandidate),
  ];
  if (yearMade !== null && films.total_pages > 1) {
    const inYear = await tmdb.searchFilms(query, yearMade);
    addNew(found, inYear.results.map(filmCandidate));
  }
  if (yearMade !== null && series.total_pages > 1) {
    const inYear = await tmdb.searchTv(query, yearMade);
    addNew(found, inYear.results.map(seriesCandidate));
  }
  return found;
}

/**
 * Searches TMDB's films and TV for a Title, by each of its queries in turn, keeping what it finds
 * with a year that could be the Title's. The match is confident when, across the searches so far,
 * the Title has a year made and the candidates called what was searched for, once normalised,
 * have one it is confident of (`confidentOf`). Failing that, a TV episode disc is matched in the
 * same way to its series, among those that started by the disc's year made. Otherwise what the
 * searches found are the candidates, those called what was searched for first.
 */
async function search(
  title: CatalogueTitle,
  tmdb: TmdbClient
): Promise<Pick<TmdbMatch, "status" | "tmdb" | "candidates">> {
  const exact: TmdbCandidate[] = [];
  const others: TmdbCandidate[] = [];
  for (const query of queries(title)) {
    const found = (await find(query, title, tmdb)).filter((c) =>
      yearCouldMatch(c, title)
    );
    const called = found.filter((c) => titleMatches(c, query));
    addNew(exact, called);
    addNew(
      others,
      found.filter((c) => !called.includes(c))
    );
    const confident = title.yearMade === null ? null : confidentOf(exact);
    if (confident) {
      return { status: "automatic", tmdb: entryOf(confident), candidates: [] };
    }
  }
  // A TV episode disc: TMDB has its series, not the disc.
  const series = seriesOf(title.name);
  if (series) {
    const found = (await tmdb.searchTv(series)).results
      .map(seriesCandidate)
      .filter((c) => startedBy(c, title));
    const called = found.filter((c) => titleMatches(c, series));
    addNew(exact, called);
    addNew(
      others,
      found.filter((c) => !called.includes(c))
    );
    const confident = title.yearMade === null ? null : confidentOf(called);
    if (confident) {
      return { status: "automatic", tmdb: entryOf(confident), candidates: [] };
    }
  }
  const candidates: TmdbCandidate[] = [];
  addNew(candidates, [...exact, ...others]);
  if (candidates.length === 0) {
    return { status: "none", tmdb: null, candidates: [] };
  }
  return {
    status: "uncertain",
    tmdb: null,
    candidates: candidates.slice(0, candidateLimit),
  };
}

/** A candidate as a reviewer sees it, numbered, with its TMDB page. */
function describeCandidate(candidate: TmdbCandidate, i: number): string {
  const kind = candidate.media_type === "movie" ? "film" : "TV";
  const year = candidate.year ?? "year unknown";
  const url = `https://www.themoviedb.org/${candidate.media_type}/${candidate.id}`;
  return `${i + 1}. ${candidate.title} (${year}, ${kind}): ${url}`;
}

export interface SeedTmdbOptions {
  /** The Titles in the clean catalogue. */
  titles: CatalogueTitle[];
  tmdb: TmdbClient;
  overridesDir: string;
  runsDir: string;
  /** A filled-in "Uncertain TMDB matches" list, whose decisions to record first. */
  decisionsFile?: string;
  clock: Clock;
  /** Stops the run once it has finished the Titles it is searching for. */
  signal?: AbortSignal;
}

/** How a seeding run went. */
export interface Seeding {
  startedAt: string;
  /**
   * Problems with the TMDB override file or the filled-in list, which stop the run before it
   * records or searches for anything.
   */
  invalidOverrides: InvalidOverride[];
  /** Decisions recorded from the filled-in list. */
  decisionsRecorded: number;
  /** Titles searched for. */
  searched: number;
  /** Why the run stopped before it was done, if a search failed. */
  failure: string | null;
  /** Titles in the catalogue with no decision yet, because the run stopped before them. */
  stillToSearch: number;
  /** Every Title the TMDB override file records, by status. */
  statuses: Record<TmdbMatchStatus, number>;
  /** The run's folder, which it makes unless an override file is invalid. */
  folder: string | null;
  /** The uncertain list, which the run writes into its folder. */
  reviewList: WrittenReviewList | null;
}

/**
 * How a seeding run ended. Stopped, it was asked to before it was done; failed, a search failed
 * or a file it reads is invalid.
 */
function outcome(seeding: Seeding): "PASSED" | "STOPPED" | "FAILED" {
  if (seeding.invalidOverrides.length > 0 || seeding.failure) {
    return "FAILED";
  }
  return seeding.stillToSearch > 0 ? "STOPPED" : "PASSED";
}

/** Whether a seeding run did all it set out to. */
export function seedingPassed(seeding: Seeding): boolean {
  return outcome(seeding) === "PASSED";
}

/** The readable summary of a seeding run. */
export function formatSeedingSummary(seeding: Seeding): string {
  const lines = [
    `TMDB seeding run ${seeding.startedAt}: ${outcome(seeding)}`,
    "",
  ];
  if (seeding.invalidOverrides.length > 0) {
    lines.push(
      "Invalid files",
      ...seeding.invalidOverrides.map(formatInvalidOverride),
      "",
      "Nothing was recorded or searched for. Fix them and run again.",
      ""
    );
    return lines.join("\n");
  }
  if (seeding.decisionsRecorded > 0) {
    lines.push(
      `Recorded ${formatQuantity(seeding.decisionsRecorded, "decision")} ` +
        "from the uncertain list.",
      ""
    );
  }
  lines.push(`Searched TMDB for ${formatQuantity(seeding.searched, "Title")}`);
  if (seeding.failure) {
    lines.push(seeding.failure);
  }
  if (seeding.stillToSearch > 0) {
    lines.push(
      `Stopped with ${formatQuantity(seeding.stillToSearch, "Title")} ` +
        "still to search for. " +
        "Run again to carry on."
    );
  }
  lines.push(
    "",
    `Titles by TMDB match status, in ${tmdbMatchesFile}`,
    ...tmdbMatchStatuses.map(
      (status) => `  ${status}: ${formatCount(seeding.statuses[status])}`
    )
  );
  if (seeding.reviewList) {
    lines.push("", "Review lists", formatReviewList(seeding.reviewList));
  }
  lines.push("");
  return lines.join("\n");
}

/** How many Titles the seeder searches for between saves of the TMDB override file. */
const saveEvery = 100;

/**
 * How many Titles the seeder searches for at once. Each search waits on TMDB for about a quarter
 * of a second, so this many keep it near its rate limit.
 */
const concurrency = 5;

/**
 * Saves the TMDB override file. The new file replaces the old in one step, so the file is whole
 * whenever the run stops. Until then it is a dotfile, which `transform` leaves alone.
 */
async function saveTmdbMatches(
  overridesDir: string,
  matches: Iterable<TmdbMatch>
): Promise<void> {
  const file = path.join(overridesDir, tmdbMatchesFile);
  const saving = path.join(overridesDir, `.${tmdbMatchesFile}.saving`);
  await writeFile(saving, formatTmdbMatches([...matches]));
  await rename(saving, file);
}

/** The problem with a decision about a Title the file records as `match`, if any. */
function decisionProblem(
  { titleNumber, candidate }: TmdbDecision,
  match: TmdbMatch | undefined
): string | null {
  const candidates = match?.candidates.length ?? 0;
  if (candidates === 0) {
    return `Title ${titleNumber} has no TMDB candidates to choose from`;
  }
  if (candidate !== null && candidate > candidates) {
    return `Title ${titleNumber} has candidates 1 to ${candidates}, not ${candidate}`;
  }
  return null;
}

/**
 * A Title's match once a reviewer has decided: confirmed as the candidate they chose, or as none
 * of them.
 */
function decided(match: TmdbMatch, { candidate }: TmdbDecision): TmdbMatch {
  return candidate === null
    ? { ...match, status: "confirmed", tmdb: null }
    : {
        ...match,
        status: "confirmed",
        tmdb: entryOf(match.candidates[candidate - 1]),
      };
}

/** A Title's facts, as the TMDB override file keeps them. */
function facts(
  title: CatalogueTitle
): Pick<TmdbMatch, "titleNumber" | "name" | "alternativeTitle" | "yearMade"> {
  return {
    titleNumber: title.titleNumber,
    name: title.name,
    alternativeTitle: title.alternativeTitle ?? "",
    yearMade: title.yearMade === null ? "" : String(title.yearMade),
  };
}

/** Writes the uncertain list into a run's folder: every uncertain match in the file. */
async function writeUncertainList(
  folder: string,
  matches: TmdbMatch[]
): Promise<WrittenReviewList> {
  const rows = matches
    .filter((m) => m.status === "uncertain")
    .sort((a, b) => a.titleNumber - b.titleNumber)
    .map((m) => ({
      facts: {
        "Title number": m.titleNumber,
        Name: m.name,
        "Alternative title": m.alternativeTitle,
        "Year made": m.yearMade,
        Candidates: m.candidates.map(describeCandidate).join("\n"),
      },
      defaultDecision: "None",
    }));
  await writeReviewList(folder, uncertainTmdbMatches, rows);
  return {
    file: reviewListPath(uncertainTmdbMatches),
    title: uncertainTmdbMatches.title,
    audience: uncertainTmdbMatches.audience,
    rows: rows.length,
  };
}

/**
 * Records a filled-in uncertain list's decisions in the TMDB override file, if given one. Then
 * searches TMDB for every Title in the clean catalogue that the file has no decision for, adds
 * what it finds to the file, several Titles at once, and writes the uncertain list and a summary
 * into a new run folder. Stopped part-way, it keeps what it found, so the next run carries on
 * from there.
 */
export async function seedTmdb({
  titles,
  tmdb,
  overridesDir,
  runsDir,
  decisionsFile,
  clock,
  signal,
}: SeedTmdbOptions): Promise<Seeding> {
  const seeding: Seeding = {
    startedAt: new Date().toISOString(),
    invalidOverrides: [],
    decisionsRecorded: 0,
    searched: 0,
    failure: null,
    stillToSearch: 0,
    statuses: { confirmed: 0, automatic: 0, uncertain: 0, none: 0 },
    folder: null,
    reviewList: null,
  };
  const { matches: recorded, problems } = await readTmdbMatches(overridesDir);
  if (problems.length > 0) {
    return { ...seeding, invalidOverrides: problems };
  }
  const matches = new Map(recorded.map((m) => [m.titleNumber, m]));

  const { decisions, problems: listProblems } = decisionsFile
    ? await readTmdbDecisions(decisionsFile)
    : { decisions: [], problems: [] };
  for (const decision of decisions) {
    const problem = decisionProblem(
      decision,
      matches.get(decision.titleNumber)
    );
    if (problem) {
      listProblems.push({
        file: decisionsFile as string,
        row: decision.row,
        problem,
      });
    }
  }
  if (listProblems.length > 0) {
    listProblems.sort((a, b) => (a.row ?? 0) - (b.row ?? 0));
    return { ...seeding, invalidOverrides: listProblems };
  }
  for (const decision of decisions) {
    const match = matches.get(decision.titleNumber) as TmdbMatch;
    matches.set(decision.titleNumber, decided(match, decision));
  }
  seeding.decisionsRecorded = decisions.length;

  const toSearch = titles.filter((t) => !matches.has(t.titleNumber));
  const limited = rateLimited(tmdb, clock);
  let next = 0;
  // Each save pauses the searches still to start, so the file it writes is no older than it.
  let saving = Promise.resolve();
  /** Searches for one Title after another until there are none left, or the run stops. */
  async function searchInTurn(): Promise<void> {
    for (;;) {
      await saving;
      if (signal?.aborted || seeding.failure || next === toSearch.length) {
        return;
      }
      const title = toSearch[next++];
      try {
        matches.set(title.titleNumber, {
          ...facts(title),
          ...(await search(title, limited)),
        });
      } catch (error) {
        const { message } = error as Error;
        seeding.failure ??= `Searching TMDB for Title ${title.titleNumber} failed: ${message}`;
        return;
      }
      seeding.searched++;
      if (seeding.searched % saveEvery === 0) {
        saving = saveTmdbMatches(overridesDir, matches.values());
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, searchInTurn));
  await saveTmdbMatches(overridesDir, matches.values());
  seeding.stillToSearch = toSearch.length - seeding.searched;
  for (const { status } of matches.values()) {
    seeding.statuses[status]++;
  }

  seeding.folder = await makeRunFolder(runsDir, seeding.startedAt, "seed-tmdb");
  seeding.reviewList = await writeUncertainList(seeding.folder, [
    ...matches.values(),
  ]);
  await writeFile(
    path.join(seeding.folder, "seeding.txt"),
    formatSeedingSummary(seeding)
  );
  return seeding;
}
