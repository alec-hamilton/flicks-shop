import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { ClientBase } from "pg";
import { CsvError, parseCsv } from "./csv";
import {
  duplicateCredits,
  junkLookingTitles,
  languageDisagreements,
  placeholderLookups,
  possibleDuplicatePeople,
  reviewListFile,
} from "./reviewLists";

/**
 * Override files: decisions people make about the catalogue, which every `transform` applies so
 * re-running never loses review work (ADR-0001). They are CSV files in the tracked overrides
 * folder. A filled-in review list is saved there under the file name the run gave it.
 *
 * Reading them checks their shape: the columns, each row's values and rows that contradict
 * each other. The transform's steps check what the rows refer to. Any problem fails the run,
 * and the file or row with the problem decides nothing.
 */

/** A row's values, keyed by the column of its temporary table. */
type Values = Record<string, string | number>;

/**
 * What one row says: its values, or what is wrong with it. Rows with the same `key` decide the
 * same thing, so they must agree.
 */
type Reading = { values: Values; key?: string } | { problem: string };

interface OverrideFile {
  /** Its name in the overrides folder. */
  file: string;
  /** Columns the file must have. Any others, such as a review list's facts, are ignored. */
  columns: string[];
  /** The temporary table the transform's steps read the file's rows from. */
  table: string;
  /** That table's columns, after `file` and `row_in_file`, with their SQL types. */
  tableColumns: Record<string, "integer" | "text">;
  /** Reads one row's fields, by column. Null for a row that decides nothing. */
  read(fields: Record<string, string>): Reading | null;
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
  // The decision is "Keep both" or the Person ID they duplicate, written as the transform reads it.
  tableColumns: { person_id: "integer", decision: "text" },
  read: (fields) => {
    const written = fields.Decision.trim();
    if (written === "") {
      return null;
    }
    const personId = readWholeNumber("Person ID", fields["Person ID"]);
    if (typeof personId !== "number") {
      return personId;
    }
    let decision = "Keep both";
    if (written.replace(/\s+/g, " ").toLowerCase() !== "keep both") {
      const duplicateOf = readWholeNumber("Decision", written);
      if (typeof duplicateOf !== "number") {
        return { problem: `Decision "${written}" is not Keep both or a Person ID` };
      }
      if (duplicateOf === personId) {
        return { problem: `Person ${personId} can't duplicate itself` };
      }
      decision = String(duplicateOf);
    }
    return {
      key: String(personId),
      values: { person_id: personId, decision },
    };
  },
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

/**
 * Every override file, in the order overrides apply: Title merges, junk and keep decisions,
 * credit and person decisions, Language decisions, TMDB decisions, then website-edit
 * decisions. The transform's steps apply each where it belongs, in that order, so a decision
 * meets the catalogue the earlier ones made. Title merges, TMDB decisions and website-edit
 * decisions don't exist yet. Placeholder decisions only name lookups, which no other decision
 * depends on.
 */
const overrideFiles = [
  junkTitleNames,
  bugTitleNumbers,
  junkTitleDecisions,
  personDecisions,
  creditDecisions,
  languageDecisions,
  placeholderDecisions,
];

/** Something wrong with an override file. The run fails, and the file or row decides nothing. */
export interface InvalidOverride {
  /** Its name in the overrides folder. */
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

/** "row 4", "rows 2 and 5", "rows 2, 5 and 9". */
function formatRows(rows: number[]): string {
  if (rows.length === 1) {
    return `row ${rows[0]}`;
  }
  return `rows ${rows.slice(0, -1).join(", ")} and ${rows[rows.length - 1]}`;
}

/** Reads one override file into its valid rows and its problems. */
async function readOverrideFile(
  dir: string,
  kind: OverrideFile
): Promise<{ rows: OverrideRow[]; problems: InvalidOverride[] }> {
  const problem = (row: number | null, text: string) => ({
    rows: [],
    problems: [{ file: kind.file, row, problem: text }],
  });

  let records: string[][];
  try {
    records = parseCsv(await readFile(path.join(dir, kind.file), "utf8"));
  } catch (error) {
    if (error instanceof CsvError) {
      return problem(error.row, error.message);
    }
    throw error;
  }
  const [header = [], ...body] = records;
  const columns = header.map((column) => column.trim());
  const missing = kind.columns.find((column) => !columns.includes(column));
  if (missing) {
    return problem(1, `No ${missing} column`);
  }

  const problems: InvalidOverride[] = [];
  const readRows: { row: number; values: Values; key?: string }[] = [];
  body.forEach((fields, i) => {
    const row = i + 2;
    if (fields.slice(columns.length).some((field) => field.trim() !== "")) {
      problems.push({
        file: kind.file,
        row,
        problem: "More fields than the header has",
      });
      return;
    }
    const reading = kind.read(
      Object.fromEntries(columns.map((column, j) => [column, fields[j] ?? ""]))
    );
    if (reading && "problem" in reading) {
      problems.push({ file: kind.file, row, problem: reading.problem });
    } else if (reading) {
      readRows.push({ row, ...reading });
    }
  });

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
      .map(({ row, values }) => ({
        file: kind.file,
        row_in_file: row,
        ...values,
      })),
    problems: problems.sort((a, b) => (a.row ?? 0) - (b.row ?? 0)),
  };
}

/** Whether a file in the overrides folder is there for people rather than the pipeline. */
function isForPeople(file: string): boolean {
  return file === "README.md" || file.startsWith(".");
}

/** Reads the override files in a folder. A file that isn't there decides nothing. */
export async function readOverrides(dir: string): Promise<Overrides> {
  const present = await readdir(dir);
  const known = overrideFiles.map((kind) => kind.file);
  const knownList = `${known.slice(0, -1).join(", ")} and ${known[known.length - 1]}`;
  const overrides: Overrides = {
    rows: new Map(),
    problems: present
      .filter((file) => !known.includes(file) && !isForPeople(file))
      .sort()
      .map((file) => ({
        file,
        row: null,
        problem: `Not an override file: they are ${knownList}`,
      })),
  };
  for (const kind of overrideFiles) {
    const { rows, problems } = present.includes(kind.file)
      ? await readOverrideFile(dir, kind)
      : { rows: [], problems: [] };
    overrides.rows.set(kind.table, rows);
    overrides.problems.push(...problems);
  }
  return overrides;
}

/**
 * Loads the override files' valid rows into temporary tables for the transform's steps to
 * read. Every table is created, empty if its file isn't there. Must run inside the transform's
 * transaction: the tables go when it ends.
 */
export async function loadOverrides(
  client: ClientBase,
  overrides: Overrides
): Promise<void> {
  for (const kind of overrideFiles) {
    const columns = Object.entries(kind.tableColumns)
      .map(([name, type]) => `${name} ${type} not null`)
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

/** Records the problems found reading the override files with those the steps found. */
export async function recordInvalidOverrides(
  client: ClientBase,
  overrides: Overrides
): Promise<void> {
  await client.query(
    `insert into pipeline.invalid_override (file, row_in_file, problem)
     select file, row, problem
       from json_to_recordset($1::json) as p(file text, row integer, problem text)`,
    [JSON.stringify(overrides.problems)]
  );
}
