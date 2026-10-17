import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { ClientBase } from "pg";
import { CsvError, parseCsv } from "./csv";
import {
  duplicateCredits,
  junkLookingTitles,
  languageDisagreements,
  largeBalances,
  placeholderLookups,
  possibleDuplicatePeople,
  possibleDuplicateTitles,
  reviewListFile,
  shelfChecks,
} from "./reviewLists";
import { tmdbMediaTypes } from "./tmdb";
import {
  parseCandidates,
  tmdbMatchColumns,
  tmdbMatchesFile,
  tmdbMatchStatuses,
  type TmdbEntry,
  type TmdbMatch,
} from "./tmdbMatches";

/**
 * Override files: decisions people make about the catalogue, which every `transform` applies so
 * re-running never loses review work (ADR-0001). They are CSV files in the tracked overrides
 * folder. A filled-in review list is saved there under the file name the run gave it. Member
 * override files are the same for decisions about named Members, in the untracked
 * member-overrides folder instead, so they never go in git.
 *
 * Reading them checks their shape: the columns, each row's values and rows that contradict
 * each other. The transform's steps check what the rows refer to. Any problem fails the run,
 * and the file or row with the problem decides nothing.
 */

/** A row's values, keyed by the column of its temporary table. */
type Values = Record<string, string | number | null>;

/**
 * What one row says: its values, or what is wrong with it. Rows with the same `key` decide the
 * same thing, so they must agree.
 */
type Reading = { values: Values; key?: string } | { problem: string };

/** A CSV file of decisions, as a person saves it. */
interface DecisionFile {
  /** What problems with it call it: for an override file, its name in the overrides folder. */
  file: string;
  /** Columns the file must have. Any others, such as a review list's facts, are ignored. */
  columns: string[];
  /** Reads one row's fields, by column. Null for a row that decides nothing. */
  read(fields: Record<string, string>): Reading | null;
}

interface OverrideFile extends DecisionFile {
  /** The temporary table the transform's steps read the file's rows from. */
  table: string;
  /**
   * That table's columns, after `file` and `row_in_file`, with their SQL types. A column is not
   * null unless its type says null.
   */
  tableColumns: Record<
    string,
    "integer" | "text" | "integer null" | "text null"
  >;
}

const largestInteger = 2 ** 31 - 1;

/** A whole number in a column, as a reviewer wrote it, or what is wrong with it. */
function readWholeNumber(
  column: string,
  text: string
): number | { problem: string } {
  const value = text.trim();
  if (!/^-?\d+$/.test(value) || Math.abs(Number(value)) > largestInteger) {
    return { problem: `${column} "${text}" is not a whole number` };
  }
  return Number(value);
}

/** A Title number as a reviewer wrote it, or what is wrong with it. */
function readTitleNumber(text: string): number | { problem: string } {
  return readWholeNumber("Title number", text);
}

/**
 * Reads a decision on a list of possible duplicates, each row keyed by the number in `column`, a
 * Title number or Person ID: "Keep both", the default, or the number of the one it duplicates. The
 * row's number goes in `tableColumn`, and the decision is written as the transform reads it.
 */
function readDuplicateDecision(
  column: string,
  tableColumn: string,
  noun: string
): DecisionFile["read"] {
  return (fields) => {
    const written = fields.Decision.trim();
    if (written === "") {
      return null;
    }
    const id = readWholeNumber(column, fields[column]);
    if (typeof id !== "number") {
      return id;
    }
    let decision = "Keep both";
    if (written.replace(/\s+/g, " ").toLowerCase() !== "keep both") {
      const duplicateOf = readWholeNumber("Decision", written);
      if (typeof duplicateOf !== "number") {
        return { problem: `Decision "${written}" is not Keep both or a ${column}` };
      }
      if (duplicateOf === id) {
        return { problem: `${noun} ${id} can't duplicate itself` };
      }
      decision = String(duplicateOf);
    }
    return { key: String(id), values: { [tableColumn]: id, decision } };
  };
}

/**
 * Each decision says a Title duplicates another, by the other's Title number, which it is merged
 * into, or keeps them apart: "Keep both", the default.
 */
const titleMergeDecisions: OverrideFile = {
  file: reviewListFile(possibleDuplicateTitles),
  columns: ["Title number", "Decision"],
  table: "override_title_merge_decision",
  // The decision is "Keep both" or the Title number it duplicates.
  tableColumns: { title_number: "integer", decision: "text" },
  read: readDuplicateDecision("Title number", "title_number", "Title"),
};

const junkTitleNames: OverrideFile = {
  file: "junk-title-names.csv",
  columns: ["Name"],
  table: "override_junk_title_name",
  tableColumns: { name: "text" },
  read: (fields) => {
    const name = fields.Name.trim();
    return name === "" ? null : { values: { name } };
  },
};

/** Title numbers, besides 0, that an old-system bug filed Releases and Copies under. */
const bugTitleNumbers: OverrideFile = {
  file: "bug-title-numbers.csv",
  columns: ["Title number"],
  table: "override_bug_title_number",
  tableColumns: { title_number: "integer" },
  read: (fields) => {
    if (fields["Title number"].trim() === "") {
      return null;
    }
    const titleNumber = readTitleNumber(fields["Title number"]);
    return typeof titleNumber === "number"
      ? { values: { title_number: titleNumber } }
      : titleNumber;
  },
};

const junkTitleDecisions: OverrideFile = {
  file: reviewListFile(junkLookingTitles),
  columns: ["Title number", "Decision"],
  table: "override_junk_title_decision",
  tableColumns: { title_number: "integer", decision: "text" },
  read: (fields) => {
    const written = fields.Decision.trim();
    if (written === "") {
      return null;
    }
    const decision = ["Keep", "Drop"].find(
      (d) => d.toLowerCase() === written.toLowerCase()
    );
    if (!decision) {
      return { problem: `Decision "${written}" is not Keep or Drop` };
    }
    const titleNumber = readTitleNumber(fields["Title number"]);
    if (typeof titleNumber !== "number") {
      return titleNumber;
    }
    return {
      key: String(titleNumber),
      values: { title_number: titleNumber, decision },
    };
  },
};

/**
 * Each decision says a person duplicates another, by the other's Person ID, or keeps them apart:
 * "Keep both", the default.
 */
const personDecisions: OverrideFile = {
  file: reviewListFile(possibleDuplicatePeople),
  columns: ["Person ID", "Decision"],
  table: "override_person_decision",
  // The decision is "Keep both" or the Person ID they duplicate.
  tableColumns: { person_id: "integer", decision: "text" },
  read: readDuplicateDecision("Person ID", "person_id", "Person"),
};

/**
 * Each decision names the credit to keep, by its legacy ID, of a group of credits of the same
 * person in the same Title and Role.
 */
const creditDecisions: OverrideFile = {
  file: reviewListFile(duplicateCredits),
  columns: ["Title number", "Person ID", "Role ID", "Decision"],
  table: "override_credit_decision",
  tableColumns: {
    title_number: "integer",
    person_id: "integer",
    role_id: "integer",
    credit_id: "integer",
  },
  read: (fields) => {
    if (fields.Decision.trim() === "") {
      return null;
    }
    const titleNumber = readTitleNumber(fields["Title number"]);
    if (typeof titleNumber !== "number") {
      return titleNumber;
    }
    const personId = readWholeNumber("Person ID", fields["Person ID"]);
    if (typeof personId !== "number") {
      return personId;
    }
    const roleId = readWholeNumber("Role ID", fields["Role ID"]);
    if (typeof roleId !== "number") {
      return roleId;
    }
    const creditId = readWholeNumber("Decision", fields.Decision);
    if (typeof creditId !== "number") {
      return creditId;
    }
    return {
      key: JSON.stringify([titleNumber, personId, roleId]),
      values: {
        title_number: titleNumber,
        person_id: personId,
        role_id: roleId,
        credit_id: creditId,
      },
    };
  },
};

/** Each decision names a Title's main Language, by its legacy code. */
const languageDecisions: OverrideFile = {
  file: reviewListFile(languageDisagreements),
  columns: ["Title number", "Decision"],
  table: "override_language_decision",
  tableColumns: { title_number: "integer", language_code: "text" },
  read: (fields) => {
    // Normalised as the transform normalises Language codes.
    const languageCode = fields.Decision.trim().toUpperCase();
    if (languageCode === "") {
      return null;
    }
    const titleNumber = readTitleNumber(fields["Title number"]);
    if (typeof titleNumber !== "number") {
      return titleNumber;
    }
    return {
      key: String(titleNumber),
      values: { title_number: titleNumber, language_code: languageCode },
    };
  },
};

/**
 * Each row gives a Title a Country it was made in, by the Country's ISO code, beside any legacy
 * gives it. A Title can have several rows, one for each Country.
 */
const countryDecisions: OverrideFile = {
  file: "title-countries.csv",
  columns: ["Title number", "ISO code"],
  table: "override_country_decision",
  tableColumns: { title_number: "integer", country_code: "text" },
  read: (fields) => {
    if (Object.values(fields).every((field) => field.trim() === "")) {
      return null;
    }
    const titleNumber = readTitleNumber(fields["Title number"]);
    if (typeof titleNumber !== "number") {
      return titleNumber;
    }
    // ISO codes are uppercase, as the Country list has them.
    const countryCode = fields["ISO code"].trim().toUpperCase();
    if (countryCode === "") {
      return { problem: "ISO code is blank" };
    }
    return { values: { title_number: titleNumber, country_code: countryCode } };
  },
};

/** The kinds of lookup with placeholders, as the placeholder list names them. */
const placeholderLookupKinds = ["Category", "Role"];

/**
 * A placeholder's legacy code as the transform normalises it: a Category code trimmed and
 * uppercased, a Role ID as a whole number. Or what is wrong with it.
 */
function readPlaceholderCode(
  lookup: string,
  text: string
): string | { problem: string } {
  if (text.trim() === "") {
    return { problem: "Code is blank" };
  }
  if (lookup === "Role") {
    const id = readWholeNumber("Code", text);
    return typeof id === "number" ? String(id) : id;
  }
  return text.trim().toUpperCase();
}

/** Each decision names a placeholder lookup, by its kind and legacy code. */
const placeholderDecisions: OverrideFile = {
  file: reviewListFile(placeholderLookups),
  columns: ["Lookup", "Code", "Decision"],
  table: "override_placeholder_decision",
  tableColumns: { lookup: "text", code: "text", name: "text" },
  read: (fields) => {
    const name = fields.Decision.trim();
    if (name === "") {
      return null;
    }
    const written = fields.Lookup.trim();
    const lookup = placeholderLookupKinds.find(
      (kind) => kind.toLowerCase() === written.toLowerCase()
    );
    if (!lookup) {
      return {
        problem: `Lookup "${written}" is not ${placeholderLookupKinds.join(" or ")}`,
      };
    }
    const code = readPlaceholderCode(lookup, fields.Code);
    if (typeof code !== "string") {
      return code;
    }
    return {
      key: JSON.stringify([lookup, code]),
      values: { lookup, code, name },
    };
  },
};

/** The match a confirmed or automatic row of the TMDB override file records, or what is wrong. */
function readTmdbEntry(
  fields: Record<string, string>
): TmdbEntry | { problem: string } {
  const mediaType = tmdbMediaTypes.find(
    (t) => t === fields["Media type"].trim()
  );
  if (!mediaType) {
    return {
      problem: `Media type "${fields["Media type"]}" is not movie or tv`,
    };
  }
  const id = readWholeNumber("TMDB ID", fields["TMDB ID"]);
  if (typeof id !== "number") {
    return id;
  }
  if (id <= 0) {
    return { problem: `TMDB ID "${fields["TMDB ID"]}" is not positive` };
  }
  const posterPath = fields["Poster path"].trim();
  // A file at the root of TMDB's image server, as public.title.tmdb_poster_path checks.
  if (posterPath !== "" && !/^\/[^/\s]+$/.test(posterPath)) {
    return {
      problem: `Poster path "${fields["Poster path"]}" is not a TMDB poster path`,
    };
  }
  const language = fields["Original language"].trim();
  if (language !== "" && !/^[a-z]{2}$/.test(language)) {
    return {
      problem: `Original language "${fields["Original language"]}" is not a two-letter code`,
    };
  }
  return {
    media_type: mediaType,
    id,
    poster_path: posterPath || null,
    original_language: language || null,
  };
}

/** One row of the TMDB override file, or what is wrong with it. Null for a blank row. */
function readTmdbMatch(
  fields: Record<string, string>
): TmdbMatch | { problem: string } | null {
  if (Object.values(fields).every((field) => field.trim() === "")) {
    return null;
  }
  const titleNumber = readTitleNumber(fields["Title number"]);
  if (typeof titleNumber !== "number") {
    return titleNumber;
  }
  const written = fields.Status.trim();
  const status = tmdbMatchStatuses.find((s) => s === written.toLowerCase());
  if (!status) {
    return {
      problem: `Status "${written}" is not confirmed, automatic, uncertain or none`,
    };
  }
  const candidates = parseCandidates(fields.Candidates);
  if (!candidates) {
    return { problem: "Candidates is not a list of TMDB candidates" };
  }
  const namesOne = [
    "Media type",
    "TMDB ID",
    "Poster path",
    "Original language",
  ].some((column) => fields[column].trim() !== "");
  let tmdb: TmdbEntry | null = null;
  // A confirmed match names none when a reviewer said none of the candidates is the Title.
  if (status === "automatic" || (status === "confirmed" && namesOne)) {
    const entry = readTmdbEntry(fields);
    if ("problem" in entry) {
      return entry;
    }
    tmdb = entry;
  } else if (status !== "confirmed" && namesOne) {
    return {
      problem: `Status ${status} names no TMDB film or series, so Media type, TMDB ID, Poster path and Original language must be blank`,
    };
  }
  if (status === "uncertain" && candidates.length === 0) {
    return { problem: "An uncertain match has no Candidates" };
  }
  return {
    titleNumber,
    name: fields.Name ?? "",
    secondTitle: fields["Second title"] ?? "",
    yearMade: fields["Year made"] ?? "",
    status,
    tmdb,
    candidates,
  };
}

/**
 * What `seed-tmdb` found on TMDB for each Title, and what reviewers chose among its candidates.
 * The seeder writes it (pipeline/tmdbMatches.ts).
 */
const tmdbMatches: OverrideFile = {
  file: tmdbMatchesFile,
  columns: tmdbMatchColumns,
  table: "override_tmdb_match",
  tableColumns: {
    title_number: "integer",
    status: "text",
    media_type: "text null",
    tmdb_id: "integer null",
    poster_path: "text null",
    original_language: "text null",
  },
  read: (fields) => {
    const reading = readTmdbMatch(fields);
    if (!reading || "problem" in reading) {
      return reading;
    }
    const { titleNumber, status, tmdb } = reading;
    return {
      key: String(titleNumber),
      values: {
        title_number: titleNumber,
        status,
        media_type: tmdb?.media_type ?? null,
        tmdb_id: tmdb?.id ?? null,
        poster_path: tmdb?.poster_path ?? null,
        original_language: tmdb?.original_language ?? null,
      },
    };
  },
};

/** A decision as written, lowercased without spaces or hyphens, so "As is" and "as-is" agree. */
function decisionWord(written: string): string {
  return written.toLowerCase().replace(/[\s-]/g, "");
}

/**
 * The Balance in pence a decision on the "Large Balances" list sets: null for As-is, 0 for Zero,
 * or an amount in pounds, negative when the Member owes, such as -599.04 or -£1,000. Or what is
 * wrong with it.
 */
function readBalanceDecision(
  written: string
): { pence: number | null } | { problem: string } {
  const word = decisionWord(written);
  if (word === "asis") {
    return { pence: null };
  }
  if (word === "zero") {
    return { pence: 0 };
  }
  const amount = /^([+-]?)£?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(written);
  if (amount) {
    const [, sign, pounds, pennies = ""] = amount;
    const pence =
      Number(pounds.replace(/,/g, "")) * 100 + Number(pennies.padEnd(2, "0"));
    if (pence <= largestInteger) {
      return { pence: sign === "-" ? -pence : pence };
    }
  }
  return {
    problem: `Decision "${written}" is not As-is, Zero or an amount in pounds`,
  };
}

/**
 * Each decision keeps a Member's legacy Balance as it is, the default, or sets it to zero or to
 * an amount in pounds.
 */
const largeBalanceDecisions: OverrideFile = {
  file: reviewListFile(largeBalances),
  columns: ["Member number", "Decision"],
  table: "override_large_balance_decision",
  // The Balance the decision sets, in pence, or null for As-is.
  tableColumns: { member_number: "integer", balance_pence: "integer null" },
  read: (fields) => {
    const written = fields.Decision.trim();
    if (written === "") {
      return null;
    }
    const memberNumber = readWholeNumber("Member number", fields["Member number"]);
    if (typeof memberNumber !== "number") {
      return memberNumber;
    }
    const balance = readBalanceDecision(written);
    if ("problem" in balance) {
      return balance;
    }
    return {
      key: String(memberNumber),
      values: { member_number: memberNumber, balance_pence: balance.pence },
    };
  },
};

/** What a decision on the "Shelf checks" list makes of its Rental, as the transform reads it. */
const shelfCheckOutcomes = new Map([
  ["returned", "returned"],
  ["out", "out"],
  ["neverreturned", "never_returned"],
]);

/**
 * Each decision says the Rental on the list of a Copy, by its Copy label, was returned at the
 * as-of time, the default, is still Out, or was Never returned.
 */
const shelfCheckDecisions: OverrideFile = {
  file: reviewListFile(shelfChecks),
  columns: ["Copy label", "Decision"],
  table: "override_shelf_check_decision",
  // The decision is returned, out or never_returned.
  tableColumns: { copy_label: "text", decision: "text" },
  read: (fields) => {
    const written = fields.Decision.trim();
    if (written === "") {
      return null;
    }
    const decision = shelfCheckOutcomes.get(decisionWord(written));
    if (!decision) {
      return { problem: `Decision "${written}" is not Returned, Out or Never returned` };
    }
    // Normalised as the transform normalises Copy labels.
    const copyLabel = fields["Copy label"].trim().toUpperCase();
    if (copyLabel === "") {
      return { problem: "Copy label is blank" };
    }
    return { key: copyLabel, values: { copy_label: copyLabel, decision } };
  },
};

/**
 * Every override file, in the order overrides apply: Title merges, junk and keep decisions,
 * credit and person decisions, Language decisions, Country decisions, TMDB decisions, then
 * website-edit decisions. The transform's steps apply each where it belongs, in that order, so a
 * decision meets the catalogue the earlier ones made. Website-edit decisions don't exist yet.
 * Placeholder decisions only name lookups, which no other decision depends on.
 */
const overrideFiles = [
  titleMergeDecisions,
  junkTitleNames,
  bugTitleNumbers,
  junkTitleDecisions,
  personDecisions,
  creditDecisions,
  languageDecisions,
  countryDecisions,
  tmdbMatches,
  placeholderDecisions,
];

/**
 * Every member override file, in the order they apply, in a slot after every override file:
 * Large Balances decisions, then Shelf checks decisions.
 */
const memberOverrideFiles = [largeBalanceDecisions, shelfCheckDecisions];

/**
 * Something wrong with an override file, or the Staff file, which is checked as they are. The run
 * fails, and the file or row decides nothing.
 */
export interface InvalidOverride {
  /**
   * Its name in the overrides or member-overrides folder, the path of a filled-in list as given,
   * or the Staff file's file name.
   */
  file: string;
  /** As a spreadsheet numbers it: the header is row 1. Null for a problem with the whole file. */
  row: number | null;
  problem: string;
}

/** One valid row of an override file, ready for its temporary table. */
interface OverrideRow extends Values {
  file: string;
  row_in_file: number;
}

export interface Overrides {
  /** Each file's valid rows, keyed by the temporary table they go to. */
  rows: Map<string, OverrideRow[]>;
  /** What is wrong with the files' shape. */
  problems: InvalidOverride[];
}

/** "a", "a and b", "a, b and c". */
function formatList(items: (string | number)[]): string {
  if (items.length === 1) {
    return String(items[0]);
  }
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** "row 4", "rows 2 and 5", "rows 2, 5 and 9". */
export function formatRows(rows: number[]): string {
  return `${rows.length === 1 ? "row" : "rows"} ${formatList(rows)}`;
}

/** A row of a CSV file people fill in, such as an override file, after its header. */
export interface CsvRow {
  /** As a spreadsheet numbers it: the header is row 1. */
  row: number;
  /** Its fields, by the header's columns. */
  fields: Record<string, string>;
  /** What is wrong with its fields, if anything is. */
  problem?: string;
}

/**
 * Reads a CSV file at a path that must have `columns`: its rows after the header, or what is
 * wrong with the whole file. `file` is what problems call it. A row with more fields than the
 * header has a problem.
 */
export async function readCsvRows(
  filePath: string,
  file: string,
  columns: string[]
): Promise<{ rows: CsvRow[] } | { problem: InvalidOverride }> {
  let records: string[][];
  try {
    records = parseCsv(await readFile(filePath, "utf8"));
  } catch (error) {
    if (error instanceof CsvError) {
      return { problem: { file, row: error.row, problem: error.message } };
    }
    throw error;
  }
  const [header = [], ...body] = records;
  const present = header.map((column) => column.trim());
  const missing = columns.find((column) => !present.includes(column));
  if (missing) {
    return { problem: { file, row: 1, problem: `No ${missing} column` } };
  }
  return {
    rows: body.map((record, i) => ({
      row: i + 2,
      fields: Object.fromEntries(
        present.map((column, j) => [column, record[j] ?? ""])
      ),
      ...(record.slice(present.length).some((field) => field.trim() !== "")
        ? { problem: "More fields than the header has" }
        : {}),
    })),
  };
}

/** A valid row of a decision file: its fields, by column, and its values. */
interface ReadRow {
  row: number;
  fields: Record<string, string>;
  values: Values;
}

/** Reads a decision file at a path into its valid rows and its problems. */
async function readDecisionFile(
  file: string,
  kind: DecisionFile
): Promise<{ rows: ReadRow[]; problems: InvalidOverride[] }> {
  const read = await readCsvRows(file, kind.file, kind.columns);
  if ("problem" in read) {
    return { rows: [], problems: [read.problem] };
  }

  const problems: InvalidOverride[] = [];
  const readRows: (ReadRow & { key?: string })[] = [];
  for (const { row, fields, problem } of read.rows) {
    const reading = problem ? { problem } : kind.read(fields);
    if (reading && "problem" in reading) {
      problems.push({ file: kind.file, row, problem: reading.problem });
    } else if (reading) {
      readRows.push({ row, fields, ...reading });
    }
  }

  // Rows that decide the same thing differently contradict each other, so none of them holds.
  const contradicted = new Set<number>();
  for (const a of readRows) {
    const others = readRows
      .filter(
        (b) =>
          a.key !== undefined &&
          b.key === a.key &&
          JSON.stringify(b.values) !== JSON.stringify(a.values)
      )
      .map((b) => b.row);
    if (others.length > 0) {
      contradicted.add(a.row);
      problems.push({
        file: kind.file,
        row: a.row,
        problem: `Contradicts ${formatRows(others)}`,
      });
    }
  }

  return {
    rows: readRows
      .filter(({ row }) => !contradicted.has(row))
      .map(({ row, fields, values }) => ({ row, fields, values })),
    problems: problems.sort((a, b) => (a.row ?? 0) - (b.row ?? 0)),
  };
}

/** Whether a file in the overrides folder is there for people rather than the pipeline. */
function isForPeople(file: string): boolean {
  return file === "README.md" || file.startsWith(".");
}

/**
 * The files in a folder that aren't `known`, nor there for people, each with `problem` saying
 * what is wrong with it. None decides anything.
 */
function unknownFiles(
  present: string[],
  known: string[],
  problem: (file: string) => string
): InvalidOverride[] {
  return present
    .filter((file) => !known.includes(file) && !isForPeople(file))
    .sort()
    .map((file) => ({ file, row: null, problem: problem(file) }));
}

/**
 * Reads the files of `kinds` present in a folder into `overrides`. One that isn't there decides
 * nothing.
 */
async function readFiles(
  overrides: Overrides,
  dir: string,
  present: string[],
  kinds: OverrideFile[]
): Promise<void> {
  for (const kind of kinds) {
    const { rows, problems } = present.includes(kind.file)
      ? await readDecisionFile(path.join(dir, kind.file), kind)
      : { rows: [], problems: [] };
    overrides.rows.set(
      kind.table,
      rows.map(({ row, values }) => ({
        file: kind.file,
        row_in_file: row,
        ...values,
      }))
    );
    overrides.problems.push(...problems);
  }
}

/**
 * Reads the override files in the tracked overrides folder and the member override files in the
 * member-overrides folder. A file that isn't there decides nothing, and neither does a missing
 * member-overrides folder: it is untracked, so a fresh clone has none. A member override file in
 * the tracked folder is invalid, and isn't read.
 */
export async function readOverrides(
  dir: string,
  memberDir: string
): Promise<Overrides> {
  const present = await readdir(dir);
  const memberPresent = existsSync(memberDir) ? await readdir(memberDir) : [];
  const known = overrideFiles.map((kind) => kind.file);
  const knownMember = memberOverrideFiles.map((kind) => kind.file);
  const overrides: Overrides = {
    rows: new Map(),
    problems: [
      ...unknownFiles(present, known, (file) =>
        knownMember.includes(file)
          ? "A member override file: it names Members, so it belongs in the untracked member-overrides folder, never in git"
          : `Not an override file: they are ${formatList(known)}`
      ),
      ...unknownFiles(
        memberPresent,
        knownMember,
        () => `Not a member override file: they are ${formatList(knownMember)}`
      ),
    ],
  };
  await readFiles(overrides, dir, present, overrideFiles);
  await readFiles(overrides, memberDir, memberPresent, memberOverrideFiles);
  return overrides;
}

/**
 * Reads the TMDB override file in a folder, checked as every transform checks it: its matches,
 * one per Title number, or its problems. A file that isn't there has no matches.
 */
export async function readTmdbMatches(
  dir: string
): Promise<{ matches: TmdbMatch[]; problems: InvalidOverride[] }> {
  if (!existsSync(path.join(dir, tmdbMatches.file))) {
    return { matches: [], problems: [] };
  }
  const { rows, problems } = await readDecisionFile(
    path.join(dir, tmdbMatches.file),
    tmdbMatches
  );
  const matches = new Map<number, TmdbMatch>();
  for (const { fields } of rows) {
    // Valid rows of one Title agree on what they decide.
    const match = readTmdbMatch(fields) as TmdbMatch;
    matches.set(match.titleNumber, match);
  }
  return { matches: [...matches.values()], problems };
}

/**
 * Loads the override files' and member override files' valid rows into temporary tables for the
 * transform's steps to read. Every table is created, empty if its file isn't there. Must run
 * inside the transform's transaction: the tables go when it ends.
 */
export async function loadOverrides(
  client: ClientBase,
  overrides: Overrides
): Promise<void> {
  for (const kind of [...overrideFiles, ...memberOverrideFiles]) {
    const columns = Object.entries(kind.tableColumns)
      .map(
        ([name, type]) =>
          `${name} ${type.endsWith(" null") ? type : `${type} not null`}`
      )
      .join(", ");
    await client.query(
      `create temp table ${kind.table} (
         file text not null, row_in_file integer not null, ${columns}
       ) on commit drop`
    );
    await client.query(
      `insert into ${kind.table}
       select * from json_populate_recordset(null::${kind.table}, $1::json)`,
      [JSON.stringify(overrides.rows.get(kind.table) ?? [])]
    );
  }
}

/**
 * Records the problems found reading the override files and the Staff file with those the steps
 * found.
 */
export async function recordInvalidOverrides(
  client: ClientBase,
  problems: InvalidOverride[]
): Promise<void> {
  await client.query(
    `insert into pipeline.invalid_override (file, row_in_file, problem)
     select file, row, problem
       from json_to_recordset($1::json) as p(file text, row integer, problem text)`,
    [JSON.stringify(problems)]
  );
}

/** A decision on the "Uncertain TMDB matches" list: a candidate's number, or null for None. */
export interface TmdbDecision {
  /** As a spreadsheet numbers it: the header is row 1. */
  row: number;
  titleNumber: number;
  candidate: number | null;
}

/**
 * Reads a filled-in "Uncertain TMDB matches" list, checking its shape: its decisions, or its
 * problems. Problems name the file as `file` is written.
 */
export async function readTmdbDecisions(
  file: string
): Promise<{ decisions: TmdbDecision[]; problems: InvalidOverride[] }> {
  const { rows, problems } = await readDecisionFile(file, {
    file,
    columns: ["Title number", "Decision"],
    read: (fields) => {
      const written = fields.Decision.trim();
      if (written === "") {
        return null;
      }
      const titleNumber = readTitleNumber(fields["Title number"]);
      if (typeof titleNumber !== "number") {
        return titleNumber;
      }
      let candidate: number | null = null;
      if (written.toLowerCase() !== "none") {
        if (!/^\d+$/.test(written) || Number(written) === 0) {
          return {
            problem: `Decision "${written}" is not None or a candidate's number`,
          };
        }
        candidate = Number(written);
      }
      return {
        key: String(titleNumber),
        values: { title_number: titleNumber, candidate },
      };
    },
  });
  return {
    decisions: rows.map(({ row, values }) => ({
      row,
      titleNumber: values.title_number as number,
      candidate: values.candidate as number | null,
    })),
    problems,
  };
}
