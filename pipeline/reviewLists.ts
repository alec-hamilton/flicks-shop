import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ClientBase } from "pg";
import { formatCsv } from "./csv";

/**
 * Review lists: judgement calls the transform leaves to a person. Each row has a default
 * decision, so the run never waits for one. The transform writes each list as a CSV into its
 * run folder, with the facts a reviewer needs, the default and an empty Decision column. A
 * filled-in list saved in the overrides folder under the same file name is applied by every
 * later run; rows left blank keep their default.
 */

/** Who answers a review list. Each audience's lists go in a folder of their own. */
export const audiences = {
  developer: "the developer",
  staff: "Dave or staff",
} as const;

export type Audience = keyof typeof audiences;

export interface ReviewList {
  /** How the transform's steps name it, and its file name without `.csv`. */
  name: string;
  /** What the report calls it. */
  title: string;
  audience: Audience;
  /** The facts' columns, in order. The transform's steps key each row's facts by them. */
  facts: string[];
}

export const junkLookingTitles: ReviewList = {
  name: "junk-looking-titles-with-copies",
  title: "Junk-looking Titles with Copies",
  audience: "staff",
  facts: [
    "Title number",
    "Name",
    "Alternative title",
    "Looks like junk because",
    "Copies",
    "Copies not Retired",
    "Copy labels",
  ],
};

/**
 * Titles in the catalogue with the same name, ignoring case and spacing, and the same year made,
 * or both with none, which may duplicate each other. The default keeps them apart, so different
 * Titles with the same name are never merged by accident. A decision says one duplicates
 * another, by the other's Title number, and merges it into that one, the surviving Title.
 */
export const possibleDuplicateTitles: ReviewList = {
  name: "possible-duplicate-titles",
  title: "Possible duplicate Titles",
  audience: "staff",
  facts: [
    "Title number",
    "Name",
    "Alternative title",
    "Year made",
    "Same name and year as",
    "Formats",
    "Copies not Retired",
  ],
};

/**
 * People in the catalogue with the same name, ignoring case and spacing, who may be one person.
 * The default keeps them apart. A decision says one duplicates another, by the other's Person
 * ID, and merges them.
 */
export const possibleDuplicatePeople: ReviewList = {
  name: "possible-duplicate-people",
  title: "Possible duplicate people",
  audience: "staff",
  facts: ["Person ID", "Name", "Pseudonyms", "Same name as", "Credits", "Example credits"],
};

/**
 * Groups of credits of the same person in the same Title and Role, which became the one credit
 * the default names by its legacy ID: the best-billed, the first if they tie. A decision names
 * another of the group's credits to keep instead.
 */
export const duplicateCredits: ReviewList = {
  name: "duplicate-credits",
  title: "Duplicate credits",
  audience: "staff",
  facts: ["Title number", "Name", "Person ID", "Person", "Role ID", "Role", "Credits"],
};

export const languageDisagreements: ReviewList = {
  name: "language-disagreements",
  title: "Language disagreements",
  audience: "developer",
  facts: ["Title number", "Name", "Languages", "Main Language by Release"],
};

/**
 * Lookup rows the transform recreates for codes legacy uses but has no row for: Roles, for the
 * Role IDs credits use that legacy has no Role for. The default is the name it gives them, if
 * any; a decision is the name to give one instead. Not Categories: a link to a deleted Category
 * is dropped instead (ADR-0010).
 */
export const placeholderLookups: ReviewList = {
  name: "placeholder-lookups",
  title: "Placeholder lookups",
  audience: "developer",
  facts: ["Lookup", "Code", "Name from", "Titles", "Example Titles"],
};

/**
 * Legacy lookup rows whose codes collide once trimmed and uppercased, which became one row with
 * the first one's values. The default is that row's code as legacy wrote it. No collision occurs
 * in the October 2026 backup, so there is no override file for it yet.
 */
export const caseAndSpacingCollisions: ReviewList = {
  name: "case-and-spacing-collisions",
  title: "Case and spacing collisions",
  audience: "developer",
  facts: ["Lookup", "Code", "Legacy rows"],
};

/**
 * Titles the TMDB seeder couldn't match with confidence, with the TMDB films and TV series it found
 * that could be them, numbered. `seed-tmdb` writes this list, not `transform`. The default is None:
 * no TMDB match. A decision is a candidate's number, or None.
 */
export const uncertainTmdbMatches: ReviewList = {
  name: "uncertain-tmdb-matches",
  title: "Uncertain TMDB matches",
  audience: "staff",
  facts: ["Title number", "Name", "Alternative title", "Year made", "Candidates"],
};

/**
 * Members whose legacy Balance is over £100 either way, some of them typing errors. The default
 * keeps the legacy Balance as it is. A decision sets it to zero or to an amount in pounds. It
 * names Members, so its filled-in file is a member override file, never in git.
 */
export const largeBalances: ReviewList = {
  name: "large-balances",
  title: "Large Balances",
  audience: "staff",
  facts: ["Member number", "Name", "Legacy Balance", "Last Rental date"],
};

/**
 * Open Rentals of Copies the old system says are in stock that went out two or more years before
 * the legacy data's as-of time, for staff to check the shelf for. The default takes the Copy as
 * returned at the as-of time. A decision keeps it Out or ends it as Never returned instead. It
 * names Members, so its filled-in file is a member override file, never in git.
 */
export const shelfChecks: ReviewList = {
  name: "shelf-checks",
  title: "Shelf checks",
  audience: "staff",
  facts: ["Copy label", "Title number", "Title", "Member number", "Member", "Out date"],
};

/** The lists `transform` writes. */
export const reviewLists: ReviewList[] = [
  junkLookingTitles,
  possibleDuplicateTitles,
  possibleDuplicatePeople,
  duplicateCredits,
  languageDisagreements,
  placeholderLookups,
  caseAndSpacingCollisions,
  largeBalances,
  shelfChecks,
];

/** A list's file name, in a run's folder and in the overrides folder. */
export function reviewListFile(list: ReviewList): string {
  return `${list.name}.csv`;
}

/** Where a list is written, relative to its run's folder. */
export function reviewListPath(list: ReviewList): string {
  return path.join("review-lists", list.audience, reviewListFile(list));
}

function factText(
  list: ReviewList,
  facts: Record<string, unknown>,
  column: string
): string {
  if (!(column in facts)) {
    throw new Error(`A row of the ${list.name} review list has no ${column}`);
  }
  const value = facts[column];
  return value === null ? "" : String(value);
}

/** A row of a review list: the facts, keyed by the list's columns, and the default decision. */
export interface ReviewListRow {
  facts: Record<string, unknown>;
  defaultDecision: string;
}

/** Writes a review list into a run's folder with an empty Decision column, even with no rows. */
export async function writeReviewList(
  folder: string,
  list: ReviewList,
  rows: ReviewListRow[]
): Promise<void> {
  const csv = formatCsv([
    [...list.facts, "Default", "Decision"],
    ...rows.map((r) => [
      ...list.facts.map((column) => factText(list, r.facts, column)),
      r.defaultDecision,
      "",
    ]),
  ]);
  const file = path.join(folder, reviewListPath(list));
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, csv);
}

/** Writes every review list the transform made into a run's folder, even an empty one. */
export async function writeReviewLists(
  client: ClientBase,
  folder: string
): Promise<void> {
  for (const list of reviewLists) {
    const { rows } = await client.query(
      `select facts, default_decision as "defaultDecision" from pipeline.review_list_row
        where list = $1 order by id`,
      [list.name]
    );
    await writeReviewList(folder, list, rows);
  }
}
