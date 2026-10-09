import type { ClientBase } from "pg";

/**
 * The `legacy` staging schema: raw copies of the legacy catalogue tables, reduced to the
 * columns the catalogue needs. `extract` fills it from SQL Server; tests fill it with fixtures.
 * It lives only in the local Postgres and is never part of the Supabase migrations.
 */

type StagingType =
  | "integer"
  | "double precision"
  | "numeric"
  | "boolean"
  | "text"
  | "timestamp";

interface StagingColumn {
  /** Column name in staging: the legacy name, lowercased. */
  name: string;
  /** Column name in SQL Server. */
  source: string;
  type: StagingType;
}

export interface StagingTable {
  /** Table name in the `legacy` schema. */
  name: string;
  /** Schema-qualified table name in SQL Server. */
  source: string;
  /**
   * The clean table its rows are written to. Reconciliation accounts for every row against it.
   * Null for a legacy lookup with no clean table, whose rows are all dropped by a named rule.
   */
  target: string | null;
  columns: StagingColumn[];
}

function column(source: string, type: StagingType): StagingColumn {
  return { name: source.toLowerCase(), source, type };
}

export const legacyTables: StagingTable[] = [
  {
    name: "certification",
    source: "CFusion.Certification",
    target: "public.certification",
    // Rank is dropped by the spec.
    columns: [column("CertificationID", "text"), column("Description", "text")],
  },
  {
    name: "title",
    source: "CFusion.Title",
    target: "public.title",
    // Dropped by the spec: AVIFile and IMGFile (file references), IsNew, CertificationRank,
    // and Certification (always empty; CertificationID is the one in use).
    columns: [
      column("TitleID", "integer"),
      column("Title1", "text"),
      column("Title2", "text"),
      column("TitleAlpha", "text"),
      column("Description", "text"),
      column("Keywords", "text"),
      column("CertificationID", "text"),
      column("YearMade", "timestamp"),
      column("LastOnTV", "timestamp"),
      column("rating", "integer"),
    ],
  },
  {
    name: "format",
    source: "CFusion.Format",
    target: "public.format",
    // Dropped: navBarRank, formatList and abstract, which only drive the old site's navigation,
    // and catType. The old system only uses a Release's own loan period on a film Format, but
    // in the October 2026 backup every Format with Releases is a film Format.
    columns: [column("FormatID", "text"), column("Description", "text")],
  },
  {
    name: "release",
    source: "CFusion.Release",
    target: "public.release",
    // Dropped by the spec: PriceBandID, ReleaseDate, Availability and the rental counters
    // (RentalCount, rentalday7, rentalday31, rentalday365).
    columns: [
      column("ReleaseID", "integer"),
      column("TitleID", "integer"),
      column("FormatID", "text"),
      column("Rental", "double precision"),
      column("Overdue", "double precision"),
      column("DefaultRentalPeriod", "integer"),
      column("runningtime", "integer"),
    ],
  },
  {
    name: "location",
    source: "CFusion.location",
    target: "public.location",
    // Rank only orders the old system's drop-down.
    columns: [column("LocationID", "text"), column("Description", "text")],
  },
  {
    name: "status",
    source: "CFusion.status",
    target: null,
    // Status codes only feed the Copy state rules, which name them directly.
    columns: [column("StatusID", "text"), column("Description", "text")],
  },
  {
    name: "item",
    source: "CFusion.Item",
    target: "public.copy",
    // ItemID is the Copy label. Dropped: TitleID, because a Copy's Title is reached through its
    // Release; MemberID, which is Member data; cull (the cull score); and status and branch,
    // free-text notes that are mostly blank.
    columns: [
      column("ItemID", "text"),
      column("ReleaseID", "integer"),
      column("BoughtDate", "timestamp"),
      column("BoughtPrice", "double precision"),
      column("StatusID", "text"),
      column("LocationID", "text"),
      column("HomeID", "text"),
      column("ForSale", "boolean"),
      column("Forrent", "boolean"),
      column("Timecode", "boolean"),
      column("invoice", "text"),
      column("ScreenRatio", "numeric"),
    ],
  },
];

export type StagingRow = Record<
  string,
  string | number | boolean | Date | null
>;

/** Replaces the `legacy` schema with empty staging tables. */
export async function createLegacyStaging(client: ClientBase): Promise<void> {
  await client.query("drop schema if exists legacy cascade");
  await client.query("create schema legacy");
  for (const table of legacyTables) {
    const columns = table.columns.map((c) => `${c.name} ${c.type}`).join(", ");
    await client.query(`create table legacy.${table.name} (${columns})`);
  }
}

/** Appends rows to a staging table. Keys are staging column names; missing ones are null. */
export async function insertStagingRows(
  client: ClientBase,
  table: StagingTable,
  rows: StagingRow[]
): Promise<void> {
  if (rows.length === 0) {
    return;
  }
  await client.query(
    `insert into legacy.${table.name}
     select * from json_populate_recordset(null::legacy.${table.name}, $1::json)`,
    [JSON.stringify(rows)]
  );
}

export function stagingTable(name: string): StagingTable {
  const table = legacyTables.find((t) => t.name === name);
  if (!table) {
    throw new Error(`No legacy staging table called ${name}`);
  }
  return table;
}
