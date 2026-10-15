import { existsSync } from "node:fs";
import path from "node:path";
import type { ClientBase } from "pg";
import { formatRows, readCsvRows, type InvalidOverride } from "./overrides";

/**
 * The Staff file: who may use the admin (ADR-0005). The legacy data has no Staff, since its
 * access level is never staged, so every `transform` reads them from this untracked file instead
 * (ADR-0006), and each row it lists becomes an active Staff member. Until cutover it lists only
 * the developer.
 *
 * It is checked as override files are: its columns, an email in every row and no email listed
 * twice. Any problem fails the run, and a row with one is rejected. A file that isn't there lists
 * no Staff, which fails the run too.
 */

/** What reconciliation and the bookkeeping call the Staff file, as they call a staging table. */
export const staffFileSource = "Staff file";

const columns = ["Email", "Name"];

/** What became of a row of the Staff file. */
type Outcome =
  /** Written: the Staff member it lists, their email lowercased. */
  | { email: string; name: string | null }
  /** Dropped, by this rule. */
  | { rule: string }
  /** Rejected, for this reason. */
  | { reason: string };

/** A row of the Staff file after its header, and what became of it. */
export type StaffFileRow = {
  /** As a spreadsheet numbers it: the header is row 1. */
  row: number;
  /** Its fields, by column, as written. */
  fields: Record<string, string>;
} & Outcome;

export interface StaffFile {
  rows: StaffFileRow[];
  /** What is wrong with it, which fails the run. */
  problems: InvalidOverride[];
}

/** What a row of the Staff file lists, judged on its own. */
function readStaffRow(fields: Record<string, string>): Outcome {
  if (Object.values(fields).every((field) => field.trim() === "")) {
    return { rule: "Blank row" };
  }
  const email = fields.Email.trim().toLowerCase();
  if (email === "") {
    return { reason: "Email is blank" };
  }
  // Not echoed in the reason, which the report prints.
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) {
    return { reason: "Email is not an email address" };
  }
  return { email, name: fields.Name.trim() || null };
}

/** Reads the Staff file at a path, checking it. Problems call it by its file name. */
export async function readStaffFile(filePath: string): Promise<StaffFile> {
  if (!existsSync(filePath)) {
    return { rows: [], problems: [] };
  }
  const file = path.basename(filePath);
  const read = await readCsvRows(filePath, file, columns);
  if ("problem" in read) {
    return { rows: [], problems: [read.problem] };
  }

  const rows: StaffFileRow[] = read.rows.map(({ row, fields, problem }) => ({
    row,
    fields,
    ...(problem ? { reason: problem } : readStaffRow(fields)),
  }));
  // An email listed twice can't say which row is its Staff member, so neither is.
  const checked = rows.map((r): StaffFileRow => {
    const others = rows
      .filter((b) => "email" in r && "email" in b && b.email === r.email)
      .map((b) => b.row)
      .filter((row) => row !== r.row);
    if (others.length === 0) {
      return r;
    }
    const { row, fields } = r;
    return { row, fields, reason: `Same email as ${formatRows(others)}` };
  });

  return {
    rows: checked,
    problems: checked.flatMap((r) =>
      "reason" in r ? [{ file, row: r.row, problem: r.reason }] : []
    ),
  };
}

/**
 * Loads every row of the Staff file, with what became of it, into a temporary table for the
 * transform's steps to read. Must run inside the transform's transaction: the table goes when it
 * ends.
 */
export async function loadStaffFile(
  client: ClientBase,
  { rows }: StaffFile
): Promise<void> {
  await client.query(
    `create temp table staff_candidate (
       row_in_file integer not null, source_row jsonb not null,
       email text, name text, rule text, reason text
     ) on commit drop`
  );
  await client.query(
    `insert into staff_candidate
     select * from json_populate_recordset(null::staff_candidate, $1::json)`,
    [
      JSON.stringify(
        rows.map(({ row, fields, ...outcome }) => ({
          row_in_file: row,
          source_row: fields,
          ...outcome,
        }))
      ),
    ]
  );
}
