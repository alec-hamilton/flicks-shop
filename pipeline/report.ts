import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  total,
  type HardCheck,
  type Reconciliation,
  type TableAccounting,
} from "./reconciliation";

function formatCount(n: number): string {
  return n.toLocaleString("en-GB");
}

function formatRows(n: number): string {
  return `${formatCount(Math.abs(n))} row${Math.abs(n) === 1 ? "" : "s"}`;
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
    `  ${table.source} -> ${table.target}`,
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

/** The readable summary of a reconciliation. */
export function formatSummary(reconciliation: Reconciliation): string {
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
  ].join("\n");
}

/**
 * Writes the readable summary and the machine-readable report into a new folder for this run,
 * and returns the folder.
 */
export async function writeReport(
  runsDir: string,
  reconciliation: Reconciliation
): Promise<string> {
  const stamp = reconciliation.startedAt.replace(/[:.]/g, "-");
  const folder = path.join(runsDir, `${stamp}-${reconciliation.command}`);
  await mkdir(folder, { recursive: true });
  await writeFile(
    path.join(folder, "reconciliation.json"),
    `${JSON.stringify(reconciliation, null, 2)}\n`
  );
  await writeFile(
    path.join(folder, "reconciliation.txt"),
    formatSummary(reconciliation)
  );
  return folder;
}
