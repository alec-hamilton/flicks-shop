import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  total,
  type Categories,
  type CopyLabelCollision,
  type Credits,
  type HardCheck,
  type LoadReconciliation,
  type Members,
  type Notes,
  type Popularity,
  type Reconciliation,
  type Rentals,
  type RowCountCheck,
  type TableAccounting,
  type TmdbMatches,
  type WithoutIsoCode,
  type WrittenReviewList,
} from "./reconciliation";
import type { InvalidOverride } from "./overrides";
import { audiences } from "./reviewLists";

/** A run's report: a transform's reconciliation or a load's. */
export type Report = Reconciliation | LoadReconciliation;

export function formatCount(n: number): string {
  return n.toLocaleString("en-GB");
}

/** A count of something, e.g. "1 row" or "2,304 Titles". */
export function formatQuantity(
  n: number,
  noun: string,
  plural = `${noun}s`
): string {
  return `${formatCount(n)} ${n === 1 ? noun : plural}`;
}

function formatRows(n: number): string {
  return formatQuantity(Math.abs(n), "row");
}

function formatTable(table: TableAccounting): string[] {
  const counts =
    `read ${formatCount(table.read)}, written ${formatCount(table.written)}, ` +
    `dropped ${formatCount(total(table.dropped))}, ` +
    `rejected ${formatCount(total(table.rejected))}`;
  let verdict = "ok";
  if (table.difference > 0) {
    verdict = `FAIL, ${formatRows(table.difference)} unaccounted for`;
  } else if (table.difference < 0) {
    verdict = `FAIL, ${formatRows(table.difference)} more out than read`;
  }
  return [
    `  ${table.source} -> ${table.target ?? "no clean table"}`,
    `    ${counts}: ${verdict}`,
    ...Object.entries(table.dropped).map(
      ([rule, n]) => `    dropped ${formatCount(n)}: ${rule}`
    ),
    ...Object.entries(table.rejected).map(
      ([reason, n]) => `    rejected ${formatCount(n)}: ${reason}`
    ),
  ];
}

function formatCheck(check: HardCheck): string {
  if (check.passed) {
    return `  ok    ${check.name}`;
  }
  return (
    `  FAIL  ${check.name}: ${formatCount(check.failures)} failing, ` +
    `e.g. ${check.examples.join(", ")}`
  );
}

/** An invalid override file or row, as a line of a summary. */
export function formatInvalidOverride({
  file,
  row,
  problem,
}: InvalidOverride): string {
  return `  ${row === null ? file : `${file} row ${row}`}: ${problem}`;
}

function formatCollision(collision: CopyLabelCollision): string {
  const { label, kept, rejected } = collision;
  return `  ${label}: kept ${JSON.stringify(kept)}, rejected ${JSON.stringify(rejected)}`;
}

function formatPopularity(popularity: Popularity): string[] {
  const { attributed, attributedBy, titlesRented, unattributable } = popularity;
  return [
    `  ${formatQuantity(attributed, "Rental")} attributed, to ${formatQuantity(
      titlesRented,
      "Title"
    )}`,
    ...Object.entries(attributedBy).map(
      ([attribution, n]) => `    ${formatCount(n)}: ${attribution}`
    ),
    `  ${formatQuantity(unattributable, "Rental")} unattributable`,
  ];
}

function formatCategories(categories: Categories): string[] {
  const { linksMatched, placeholders, adult } = categories;
  return [
    "  Title–Category links by how their code matched a Category",
    ...Object.entries(linksMatched).map(
      ([matched, n]) => `    ${formatCount(n)}: ${matched}`
    ),
    `  ${formatQuantity(placeholders, "placeholder Category", "placeholder Categories")}`,
    `  Adult Categories: ${adult.length > 0 ? adult.join(", ") : "none"}`,
  ];
}

function formatCredits(credits: Credits): string[] {
  const { duplicateGroupsInLegacy, duplicateGroupsWritten, placeholderRoles } = credits;
  return [
    `  ${formatQuantity(duplicateGroupsInLegacy, "group")} of legacy credits with the same ` +
      "Title, person and Role",
    `  ${formatQuantity(duplicateGroupsWritten, "group")} of duplicate credits, each written ` +
      "as one",
    `  ${formatQuantity(placeholderRoles, "placeholder Role")}`,
  ];
}

function formatWithoutIsoCode({ languages }: WithoutIsoCode): string[] {
  const codes = languages.length > 0 ? `: ${languages.join(", ")}` : "";
  return [`  ${formatQuantity(languages.length, "Language")} with no ISO 639-1 code${codes}`];
}

function formatTmdbMatches(tmdbMatches: TmdbMatches): string[] {
  const { titlesWithMatch, titlesWithPoster, languagesFromTmdb, unmatchedOriginalLanguages } =
    tmdbMatches;
  const unmatched = Object.entries(unmatchedOriginalLanguages)
    .map(([language, n]) => `${language} (${formatCount(n)})`)
    .join(", ");
  return [
    `  ${formatQuantity(titlesWithMatch, "Title")} with a TMDB film or series`,
    `  ${formatQuantity(titlesWithPoster, "Title")} with a poster`,
    `  ${formatQuantity(languagesFromTmdb, "Title")} with no Language given TMDB's original ` +
      "language",
    `  ${formatQuantity(total(unmatchedOriginalLanguages), "Title")} whose original language ` +
      `matches no one Language, left without one${unmatched ? `: ${unmatched}` : ""}`,
  ];
}

function formatMembers(members: Members): string[] {
  const {
    count,
    memberNumberNotId,
    withSpecialTerms,
    leftOffOverdueReport,
    owing,
    inCredit,
    balancesSetByReview,
  } = members;
  return [
    `  ${formatQuantity(count, "Member")}`,
    `  ${formatCount(memberNumberNotId)} with a Member number other than their legacy ID`,
    `  ${formatCount(withSpecialTerms)} with Special terms`,
    `  ${formatCount(leftOffOverdueReport)} left off the overdue report`,
    `  ${formatCount(owing)} owing`,
    `  ${formatCount(inCredit)} in credit`,
    `  ${formatQuantity(balancesSetByReview, "Balance")} set by review`,
  ];
}

function formatRentals(rentals: Rentals): string[] {
  const {
    count,
    withCopy,
    openFromBeforeCopyBought,
    withoutCopy,
    ofAnEarlierDisc,
    pre2001,
    out,
    neverReturned,
    returnedBeforeOutSameDay,
    returnedBeforeOutEarlierDay,
    dueBeforeOut,
    shelfChecks,
    shelfChecksReviewed,
  } = rentals;
  return [
    `  ${formatQuantity(count, "Rental")}`,
    `  ${formatCount(withCopy)} of a Copy in the catalogue`,
    `    ${formatCount(openFromBeforeCopyBought)} open in legacy, though it went out over a week ` +
      "before its Copy was bought",
    `  ${formatCount(withoutCopy)} of a Copy no longer in it, under its label's Title`,
    `    ${formatCount(ofAnEarlierDisc)} an earlier disc's, out over a week before the Copy ` +
      "with its label was bought",
    `  ${formatCount(out)} Out`,
    `  ${formatCount(neverReturned)} Never returned`,
    "  Returned before going out, so taken as returned then: " +
      `${formatCount(returnedBeforeOutSameDay)} on the same day, ` +
      `${formatCount(returnedBeforeOutEarlierDay)} on an earlier day`,
    `  Due before going out, so taken as due then: ${formatCount(dueBeforeOut)}`,
    `  ${formatCount(total(shelfChecks))} on the Shelf checks list: ` +
      `${formatCount(shelfChecks.returned)} taken as returned at the as-of time, ` +
      `${formatCount(shelfChecks.out)} Out, ${formatCount(shelfChecks.neverReturned)} Never returned`,
    `  ${formatQuantity(shelfChecksReviewed, "shelf check")} decided by review`,
    `  ${formatCount(pre2001.count)} from the 1997–2001 system, with no Copy, by their Title number`,
    `    ${formatCount(pre2001.neverReturned)} with no return date, so Never returned`,
    `    ${formatCount(pre2001.returnedBeforeOut)} returned before going out, so taken as ` +
      "returned then",
  ];
}

function formatNotes(notes: Notes): string[] {
  const { count, onMembers, onMembersForRentalsNotWritten, onRentals, onCopies } = notes;
  return [
    `  ${formatQuantity(count, "note")}`,
    `  ${formatCount(onMembers)} on Members`,
    `    ${formatCount(onMembersForRentalsNotWritten)} about a Rental that wasn't written`,
    `  ${formatCount(onRentals)} on Rentals`,
    `  ${formatCount(onCopies)} on Copies`,
  ];
}

/** A review list a run wrote, as a line of a summary. */
export function formatReviewList(list: WrittenReviewList): string {
  const rows = formatQuantity(list.rows, "row");
  return `  ${list.file}: ${rows}, for ${audiences[list.audience]}`;
}

function formatTransformSummary(reconciliation: Reconciliation): string {
  return [
    `Transform run ${reconciliation.startedAt}: ${
      reconciliation.passed ? "PASSED" : "FAILED"
    }`,
    "",
    "Row accounting (read = written + dropped + rejected)",
    ...reconciliation.tables.flatMap(formatTable),
    "",
    "Hard checks",
    ...reconciliation.checks.map(formatCheck),
    "",
    "Invalid override files and Staff file",
    ...(reconciliation.invalidOverrides.length > 0
      ? reconciliation.invalidOverrides.map(formatInvalidOverride)
      : ["  none"]),
    "",
    "Copy labels colliding once trimmed and uppercased",
    ...(reconciliation.copyLabelCollisions.length > 0
      ? reconciliation.copyLabelCollisions.map(formatCollision)
      : ["  none"]),
    "",
    "Public catalogue",
    `  ${formatQuantity(reconciliation.publiclyVisibleTitles, "Title")} publicly visible`,
    `  ${formatQuantity(
      reconciliation.inStockTitlesWithoutLanguage,
      "in-stock Title"
    )} with no Language`,
    "",
    "Popularity",
    ...formatPopularity(reconciliation.popularity),
    "",
    "Categories",
    ...formatCategories(reconciliation.categories),
    "",
    "Credits",
    ...formatCredits(reconciliation.credits),
    "",
    "ISO codes from the website",
    ...formatWithoutIsoCode(reconciliation.withoutIsoCode),
    "",
    "TMDB",
    ...formatTmdbMatches(reconciliation.tmdbMatches),
    "",
    "Members",
    ...formatMembers(reconciliation.members),
    "",
    "Rentals",
    ...formatRentals(reconciliation.rentals),
    "",
    "Notes",
    ...formatNotes(reconciliation.notes),
    "",
    "Review lists",
    ...reconciliation.reviewLists.map(formatReviewList),
    "",
  ].join("\n");
}

function formatRowCountCheck(check: RowCountCheck): string {
  if (check.matched) {
    return `  ok    ${check.table}: ${formatRows(check.local)}`;
  }
  return (
    `  FAIL  ${check.table}: ${formatCount(check.local)} local, ` +
    `${formatCount(check.target)} in Supabase`
  );
}

function formatLoadSummary(load: LoadReconciliation): string {
  return [
    `Load run ${load.startedAt} into ${load.targetDatabase}: ${
      load.passed ? "PASSED" : "FAILED"
    }`,
    "",
    "Row counts in Supabase against the local clean schemas",
    ...load.tables.map(formatRowCountCheck),
    "",
  ].join("\n");
}

/** The readable summary of a run's report. */
export function formatSummary(report: Report): string {
  return report.command === "load"
    ? formatLoadSummary(report)
    : formatTransformSummary(report);
}

/** Makes a new folder for a run of a command, named for when it started, and returns it. */
export async function makeRunFolder(
  runsDir: string,
  startedAt: string,
  command: string
): Promise<string> {
  const stamp = startedAt.replace(/[:.]/g, "-");
  const folder = path.join(runsDir, `${stamp}-${command}`);
  await mkdir(folder, { recursive: true });
  return folder;
}

/**
 * Writes the readable summary and the machine-readable report into a new folder for this run,
 * and returns the folder.
 */
export async function writeReport(
  runsDir: string,
  report: Report
): Promise<string> {
  const folder = await makeRunFolder(runsDir, report.startedAt, report.command);
  await writeFile(
    path.join(folder, "reconciliation.json"),
    `${JSON.stringify(report, null, 2)}\n`
  );
  await writeFile(
    path.join(folder, "reconciliation.txt"),
    formatSummary(report)
  );
  return folder;
}
