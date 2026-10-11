import type { ClientBase } from "pg";

/**
 * The `legacy` staging schema: raw copies of the legacy catalogue tables and rental history,
 * reduced to the columns the catalogue needs. `extract` fills it from SQL Server; tests fill it
 * with fixtures. It lives only in the local Postgres and is never part of the Supabase
 * migrations.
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
   * The clean table its rows are written to, or for rental history `allTimeRentalCount`, which
   * its rows are counted in. Reconciliation accounts for every row against it. Null for a
   * legacy table with no clean table, whose rows are all dropped by a named rule.
   */
  target: string | null;
  /**
   * Which of the target's rows were written from this table, as a SQL condition on them, for a
   * target that also holds rows from elsewhere.
   */
  writtenWhere?: string;
  /** Copied as its distinct rows, for a table where only which values occur matters. */
  distinct?: boolean;
  /**
   * Copied only where this SQL Server condition holds, for a table the catalogue needs few rows
   * of.
   */
  where?: string;
  columns: StagingColumn[];
}

function column(source: string, type: StagingType): StagingColumn {
  return { name: source.toLowerCase(), source, type };
}

/**
 * Where rental history goes: not a row each, but a count toward the Title each Rental is
 * attributed to.
 */
export const allTimeRentalCount = "public.title.all_time_rental_count";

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
  {
    name: "language",
    source: "CFusion.Language",
    target: "public.language",
    columns: [column("LanguageID", "text"), column("Description", "text")],
  },
  {
    // Language rows: the Languages legacy records against each Release, which the transform
    // lifts to the Release's Title.
    name: "spoken",
    source: "CFusion.Spoken",
    target: "public.title_language",
    columns: [
      column("ID", "integer"),
      column("ReleaseID", "integer"),
      column("LanguageID", "text"),
      column("IsPrimary", "boolean"),
    ],
  },
  {
    name: "category",
    source: "CFusion.category",
    target: "public.category",
    // The rest are placeholders the transform recreates for codes legacy has no Category for.
    writtenWhere: "not placeholder",
    // Display puts a Category on the old site's browse list. Dropped: CatType, which is F (film)
    // for every Category in the October 2026 backup; IsKey, which is always empty; and
    // RentalCount, a rental counter.
    columns: [
      column("CategoryID", "text"),
      column("Description", "text"),
      column("Display", "integer"),
      column("StaffFave", "boolean"),
    ],
  },
  {
    // The legacy category backup, an old copy of the Category table. It still describes some of
    // the codes Titles use that the Category table has lost, so it recovers the descriptions of
    // their placeholders.
    name: "category_poo",
    source: "CFusion.Category_poo",
    target: null,
    // It holds most rows twice, but copying them as distinct rows would let SQL Server, ignoring
    // case and trailing spaces, pick which spelling of a code survives. Dropped: CatType and
    // Display, the same for every row.
    columns: [column("CategoryID", "text"), column("Description", "text")],
  },
  {
    // Only the Setting listing the adult category codes. The others are the old site's colours,
    // fonts, fees and admin addresses.
    name: "setting",
    source: "CFusion.Setting",
    target: null,
    where: "[Id] = 'PornCategoryList'",
    columns: [column("Id", "text"), column("Value", "text")],
  },
  {
    name: "titlecategory",
    source: "CFusion.TitleCategory",
    target: "public.title_category",
    // CategoryRank orders a Title's Categories.
    columns: [
      column("ID", "integer"),
      column("TitleID", "integer"),
      column("CategoryID", "text"),
      column("CategoryRank", "integer"),
    ],
  },
  {
    name: "country",
    source: "CFusion.Country",
    target: "public.country",
    columns: [column("CountryID", "text"), column("Description", "text")],
  },
  {
    // Title–Country links.
    name: "nationality",
    source: "CFusion.Nationality",
    target: "public.title_country",
    columns: [
      column("ID", "integer"),
      column("TitleID", "integer"),
      column("CountryID", "text"),
    ],
  },
  {
    name: "role",
    source: "CFusion.Role",
    target: "public.role",
    // The rest are placeholders the transform recreates for Role IDs legacy has no Role for.
    writtenWhere: "not placeholder",
    // Rank orders the Roles on the old site's Title page. Dropped by the spec, which keeps a
    // Role's description and verbs.
    columns: [
      column("RoleID", "integer"),
      column("Description", "text"),
      column("TitleVerb", "text"),
      column("PersonVerb", "text"),
    ],
  },
  {
    name: "person",
    source: "CFusion.Person",
    target: "public.person",
    // Description is the biography. Dropped by the spec: IsStar and IsDirector, which the Roles
    // of a person's credits say better, and oldID.
    columns: [
      column("PersonID", "integer"),
      column("Forenames", "text"),
      column("Surname", "text"),
      column("Pseudonyms", "text"),
      column("Description", "text"),
    ],
  },
  {
    // Credits: who did what on each Title.
    name: "titleperson",
    source: "CFusion.TitlePerson",
    target: "public.credit",
    // Rank is the billing order and Rolename the character name.
    columns: [
      column("ID", "integer"),
      column("TitleID", "integer"),
      column("PersonID", "integer"),
      column("RoleID", "integer"),
      column("Rank", "integer"),
      column("Rolename", "text"),
    ],
  },
  // Rental history, for popularity only. The catalogue pipeline handles no personal data it
  // doesn't need, so it never extracts Member, note, transaction, review, log or password
  // columns: the history is reduced to what was rented and when.
  {
    name: "rental",
    source: "CFusion.Rental",
    target: allTimeRentalCount,
    // ItemID is the Copy label. Dropped: MemberID, NoteID and ReservationID, the due and return
    // dates, the costs, and RentalID.
    columns: [column("ItemID", "text"), column("OutDate", "timestamp")],
  },
  {
    // The 1997–2001 system's Rentals.
    name: "rent",
    source: "dbo.Rent",
    target: allTimeRentalCount,
    // Movie_number became the Title number. date_hired counts days from 31 December 1967; the
    // Dat_Hired_* columns are empty in the October 2026 backup. Dropped: Member_Number, Comment,
    // CategoryID, the money columns and everything about the return.
    columns: [
      column("Movie_number", "text"),
      column("Tape_Number", "text"),
      column("date_hired", "integer"),
    ],
  },
  {
    // The Copy audit log outlives the Copies the old system hard-deleted, so it tells a
    // Rental of one from a Rental of a label that was never a Copy's.
    name: "itemaudit",
    source: "dbo.ItemAudit",
    target: null,
    // Only which labels it records matters, so not its millions of state changes.
    distinct: true,
    columns: [column("ItemID", "text")],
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
