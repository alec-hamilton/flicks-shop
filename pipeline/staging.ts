import type { ClientBase } from "pg";
import { isoCodeOfOldCode } from "./countries";

/**
 * The staging schemas: raw copies of the source tables, reduced to the columns the clean schemas
 * need. `legacy` holds the legacy catalogue tables, rental history, Members, their Rentals and
 * notes, which `extract` fills from SQL Server, and the legacy data's as-of time. `website` holds
 * what is salvaged from the retiring website database, which `extract website` fills from a copy
 * of it. Tests fill both with fixtures. They live only in the local Postgres and are never part
 * of the Supabase migrations.
 */

export type StagingSchema = "legacy" | "website";

type StagingType =
  | "integer"
  | "bigint"
  | "double precision"
  | "numeric"
  | "boolean"
  | "text"
  | "timestamp"
  | "timestamp with time zone";

interface StagingColumn {
  /** Column name in staging: the source name, lowercased. */
  name: string;
  /** Column name in the source database. */
  source: string;
  type: StagingType;
}

export interface StagingTable {
  schema: StagingSchema;
  /** Table name in its staging schema. */
  name: string;
  /** Schema-qualified table name in the source database. */
  source: string;
  /**
   * The clean table its rows are written to, or for rental history `allTimeRentalCount`, which
   * its rows are counted in. Reconciliation accounts for every row against it. Null for a
   * source table with no clean table, whose rows are all dropped by a named rule.
   */
  target: string | null;
  /**
   * Which of the target's rows were written from this table, as a SQL condition on them, for a
   * target that also holds rows from elsewhere.
   */
  writtenWhere?: string;
  /**
   * For a table whose rows fill in columns of rows already in the target rather than adding
   * rows, which of its rows were written, as a SQL condition on them as `s`.
   */
  writtenIf?: string;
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

type StagingTableIn = Omit<StagingTable, "schema">;

function inSchema(schema: StagingSchema, tables: StagingTableIn[]): StagingTable[] {
  return tables.map((table) => ({ schema, ...table }));
}

export const legacyTables: StagingTable[] = inSchema("legacy", [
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
    // free-text notes that are mostly blank. LocationID and HomeID only feed Copy states.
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
    // The rest are TMDB's original languages for Titles the shop recorded no Language for.
    writtenWhere: "not from_tmdb",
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
    // Each is the listed Country its code is the old code of. The rest of the list has none.
    writtenIf: `exists (
      select 1 from public.country c where c.code = ${isoCodeOfOldCode("s.countryid")})`,
    // The Country list names every Country, so Description is never written. It is staged so a
    // rejected row shows which country a legacy Country the list doesn't know is.
    columns: [column("CountryID", "text"), column("Description", "text")],
  },
  {
    // Title–Country links.
    name: "nationality",
    source: "CFusion.Nationality",
    target: "public.title_country",
    // The rest are Countries an override file gave Titles.
    writtenWhere: `(title_number, country_code) not in (
      select title_number, country_code from pipeline.decided_title_country)`,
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
  // Rental history: what was rented and when, for popularity, identifying no one. The member
  // half stages the same Rentals again, with their Members, as legacy.member_rental (2001
  // onwards) and legacy.member_rent (1997–2001). These never extract note, transaction, review,
  // log or password columns.
  {
    name: "rental",
    source: "CFusion.Rental",
    target: allTimeRentalCount,
    // ItemID is the Copy label. Dropped: everything else.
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
  // The member half (#19): personal data. Staged, it stays in the local Postgres; only the
  // member schema is loaded. Never staged: till transactions, holds, the old system's member
  // records (dbo.OldMemberNotes) and the per-member trend table (dbo.MemberRentalTrend).
  {
    name: "member",
    source: "CFusion.Member",
    target: "shop.member",
    // MemberID is the internal key and CardId the Member number. Dropped: Password, which is
    // plaintext; the marketing flags Spam and UseInMailshot; and SecLevel, the access level,
    // because Staff sign in through Cloudflare Access (ADR-0005). Balance, a float in pounds,
    // becomes the Member's opening Balance entry.
    columns: [
      column("MemberID", "integer"),
      column("CardId", "integer"),
      column("Forenames", "text"),
      column("Surname", "text"),
      column("Address", "text"),
      column("HomeTel", "text"),
      column("WorkTel", "text"),
      column("Mobile", "text"),
      column("Email", "text"),
      column("JoinDate", "timestamp"),
      column("AddrDate", "timestamp"),
      column("EmailDate", "timestamp"),
      column("StudentDate", "timestamp"),
      column("SpecTerms", "double precision"),
      column("ShowOverdues", "integer"),
      column("Balance", "double precision"),
    ],
  },
  {
    // The Rentals from 2001 onwards, staged apart from the rental history popularity counts, so
    // each is accounted for against its own target. Popularity still counts every one of them.
    name: "member_rental",
    source: "CFusion.Rental",
    target: "shop.rental",
    // The rest are the 1997–2001 system's.
    writtenWhere: "provenance = 'legacy_2001_onwards'",
    // RentalID is the internal key and ItemID the Copy label. InDate is the returned time, null
    // while the Rental is open. RentalCost is the rental price and OverdueCost the overdue rate per
    // day, both floats in pounds. Dropped: ReservationID and NoteID, the never-used reservation and
    // note links.
    columns: [
      column("RentalID", "integer"),
      column("ItemID", "text"),
      column("MemberID", "integer"),
      column("OutDate", "timestamp"),
      column("DueDate", "timestamp"),
      column("InDate", "timestamp"),
      column("RentalCost", "double precision"),
      column("OverdueCost", "double precision"),
    ],
  },
  {
    // The 1997–2001 system's Rentals, staged apart from the rental history popularity counts, so
    // each is accounted for against its own target. Popularity still counts every one of them.
    name: "member_rent",
    source: "dbo.Rent",
    target: "shop.rental",
    // The rest are from 2001 onwards.
    writtenWhere: "provenance = 'legacy_pre_2001'",
    // Rental is that system's rental ID, Member_Number the Member's legacy ID as text,
    // Tape_Number the Copy label and Movie_number the Title number. date_hired and date_returned
    // count days from 31 December 1967; date_returned is null for a Copy never returned. Dropped:
    // Comment, CategoryID, the money columns, the day-month-year columns (empty in the October
    // 2026 backup) and days_of_hire.
    columns: [
      column("Rental", "integer"),
      column("Member_Number", "text"),
      column("Tape_Number", "text"),
      column("Movie_number", "text"),
      column("date_hired", "integer"),
      column("date_returned", "integer"),
    ],
  },
  {
    // The 1997–2001 system's films. A pre-2001 Rental's movie number is only trusted to name its
    // Title where the film of that number has the Title's name.
    name: "movie",
    source: "dbo.Movie",
    target: null,
    // Movie_Number is the Title number and Title the film's name. Dropped: everything else, the
    // old system's copy of the catalogue.
    columns: [column("Movie_Number", "text"), column("Title", "text")],
  },
  {
    // What staff wrote about Members, their Rentals and payments, and Copies.
    name: "note",
    source: "CFusion.Note",
    target: "shop.note",
    // NoteID is the internal key and Notes the text. MemberID, RentalID and ItemId, a Copy label,
    // say what a note is about: MemberID 0 is the notice board, MemberID -1 with a Copy label a
    // note about that Copy, and RentalID -1 a till payment. CreateDate and ExpireDate are optional.
    // Dropped: CreatorID, which is never populated (always 0 or empty).
    columns: [
      column("NoteID", "integer"),
      column("CreateDate", "timestamp"),
      column("ExpireDate", "timestamp"),
      column("MemberID", "integer"),
      column("RentalID", "integer"),
      column("ItemId", "text"),
      column("Notes", "text"),
    ],
  },
]);

/** A text column with its surrounding whitespace removed, as the transform trims text. */
function trimmed(column: string): string {
  return `btrim(${column}, E' \\t\\r\\n')`;
}

// What website salvage needs from the retiring website database (ADR-0002). Everything else,
// including the OMDb image links, the website's own copies of the catalogue and its accounts,
// is never copied.
export const websiteTables: StagingTable[] = inSchema("website", [
  {
    // A website title carries its TMDB poster path to the Title of the same number, if that is
    // the same film.
    name: "titles",
    source: "public.titles",
    target: "public.title",
    writtenIf: `exists (
      select 1 from public.title t
       where t.title_number = s.id and t.tmdb_poster_path = ${trimmed("s.tmdb_image_path")})`,
    // Its name tells whether the Title of the same number is the same film. Dropped: image_url
    // (the OMDb image link), and the rest, the website's copy of the catalogue.
    columns: [
      column("id", "integer"),
      column("title", "text"),
      column("tmdb_image_path", "text"),
    ],
  },
  {
    name: "news",
    source: "public.news",
    target: "public.news_item",
    columns: [
      column("id", "integer"),
      column("title", "text"),
      column("content", "text"),
      column("button_title", "text"),
      column("button_link", "text"),
      column("created_at", "timestamp with time zone"),
      column("updated_at", "timestamp with time zone"),
    ],
  },
  {
    name: "featured",
    source: "public.featured",
    target: "public.featured_item",
    columns: [
      column("id", "bigint"),
      column("description", "text"),
      column("created_at", "timestamp with time zone"),
      column("updated_at", "timestamp with time zone"),
    ],
  },
  {
    // A website Language carries its ISO 639-1 code to the Language of the same name.
    name: "languages",
    source: "public.languages",
    target: "public.language",
    writtenIf: `exists (
      select 1 from public.language l
       where lower(${trimmed("l.description")}) = lower(${trimmed("s.language")})
         and l.iso_639_1_code = lower(${trimmed("s.iso639_1")}))`,
    columns: [
      column("id", "integer"),
      column("language", "text"),
      column("iso639_1", "text"),
    ],
  },
]);

/** Every staging table, legacy first. */
export const stagingTables: StagingTable[] = [...legacyTables, ...websiteTables];

export type StagingRow = Record<
  string,
  string | number | boolean | Date | null
>;

/** Replaces a staging schema with empty staging tables. */
export async function createStaging(
  client: ClientBase,
  schema: StagingSchema
): Promise<void> {
  await client.query(`drop schema if exists ${schema} cascade`);
  await client.query(`create schema ${schema}`);
  for (const table of stagingTables.filter((t) => t.schema === schema)) {
    const columns = table.columns.map((c) => `${c.name} ${c.type}`).join(", ");
    await client.query(`create table ${schema}.${table.name} (${columns})`);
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
  const name = `${table.schema}.${table.name}`;
  await client.query(
    `insert into ${name}
     select * from json_populate_recordset(null::${name}, $1::json)`,
    [JSON.stringify(rows)]
  );
}

/**
 * The legacy data's as-of time: when the backup was taken. Every rule that depends on "now" uses
 * it rather than when the pipeline runs, so re-running the same backup gives the same result.
 */
export interface AsOf {
  /** The shop's local time, as legacy records times, e.g. `2026-10-01 18:04:12`. */
  time: string;
  takenFrom: "the backup's finish time" | "the latest Rental out-date";
}

/**
 * Records the legacy data's as-of time in `legacy.as_of`, a one-row table beside the `legacy`
 * staging tables, replacing any recorded before.
 */
export async function recordAsOf(client: ClientBase, asOf: AsOf): Promise<void> {
  await client.query("drop table if exists legacy.as_of");
  await client.query(
    `create table legacy.as_of as
     select $1::timestamp as as_of, $2::text as taken_from`,
    [asOf.time, asOf.takenFrom]
  );
}

export function stagingTable(schema: StagingSchema, name: string): StagingTable {
  const table = stagingTables.find((t) => t.schema === schema && t.name === name);
  if (!table) {
    throw new Error(`No ${schema} staging table called ${name}`);
  }
  return table;
}
