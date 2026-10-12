import type { ConnectionPool } from "mssql";
import type { ClientBase } from "pg";
import { inTransaction } from "./database";
import {
  createStaging,
  insertStagingRows,
  legacyTables,
  recordAsOf,
  websiteTables,
  type AsOf,
  type StagingRow,
  type StagingTable,
} from "./staging";

const batchSize = 5000;

export interface ExtractedTable {
  source: string;
  staging: string;
  rows: number;
}

/** What `extract` staged: the legacy tables, and the legacy data's as-of time. */
export interface Extraction {
  tables: ExtractedTable[];
  asOf: AsOf;
}

function quotedSourceName(table: StagingTable): string {
  return table.source
    .split(".")
    .map((part) => `[${part}]`)
    .join(".");
}

/** The SQL Server query whose rows a staging table copies. */
function sourceQuery(table: StagingTable): string {
  const columns = table.columns
    .map((c) => `[${c.source}] as [${c.name}]`)
    .join(", ");
  const distinct = table.distinct ? "distinct " : "";
  const where = table.where ? ` where ${table.where}` : "";
  return `select ${distinct}${columns} from ${quotedSourceName(table)}${where}`;
}

async function countSourceRows(
  legacy: ConnectionPool,
  table: StagingTable
): Promise<number> {
  const result = await legacy
    .request()
    .query(`select count(*) as n from (${sourceQuery(table)}) source`);
  return result.recordset[0].n;
}

async function copyTable(
  legacy: ConnectionPool,
  catalogue: ClientBase,
  table: StagingTable
): Promise<number> {
  const request = legacy.request();
  const rows = request.toReadableStream();
  request.query(sourceQuery(table));

  let copied = 0;
  let batch: StagingRow[] = [];
  for await (const row of rows) {
    batch.push(row);
    if (batch.length === batchSize) {
      await insertStagingRows(catalogue, table, batch);
      copied += batch.length;
      batch = [];
    }
  }
  await insertStagingRows(catalogue, table, batch);
  return copied + batch.length;
}

/**
 * The finish time of the backup the legacy database was restored from, which SQL Server's
 * restore history records in the legacy server's local time. Null if the history has no record
 * of it, as for a database attached rather than restored.
 */
async function backupFinishTime(legacy: ConnectionPool): Promise<AsOf | null> {
  // Formatted by SQL Server, so the time never passes through a JavaScript Date.
  const result = await legacy.request().query(
    `select top 1 convert(varchar(19), b.backup_finish_date, 120) as time
       from msdb.dbo.restorehistory r
       join msdb.dbo.backupset b on b.backup_set_id = r.backup_set_id
      where r.destination_database_name = db_name()
      order by r.restore_date desc, r.restore_history_id desc`
  );
  const [row] = result.recordset;
  return row ? { time: row.time, takenFrom: "the backup's finish time" } : null;
}

/** The latest out-date of the staged Rentals. Null if there are none. */
async function latestRentalOutDate(catalogue: ClientBase): Promise<AsOf | null> {
  const { rows } = await catalogue.query(
    "select max(outdate)::text as time from legacy.rental"
  );
  const [{ time }] = rows;
  return time ? { time, takenFrom: "the latest Rental out-date" } : null;
}

/**
 * Replaces the `legacy` staging schema with a fresh copy of the legacy catalogue tables, rental
 * history and Members, in one transaction, so running it twice gives the same staging. Records
 * the legacy data's as-of time beside them: the backup's finish time, or failing that the latest
 * Rental out-date. Only ever selects from SQL Server. Fails, keeping the previous staging, if any
 * table's row count differs from SQL Server's.
 */
export function extract(
  legacy: ConnectionPool,
  catalogue: ClientBase
): Promise<Extraction> {
  return inTransaction(catalogue, async () => {
    await createStaging(catalogue, "legacy");
    const extracted: ExtractedTable[] = [];
    for (const table of legacyTables) {
      const expected = await countSourceRows(legacy, table);
      const copied = await copyTable(legacy, catalogue, table);
      if (copied !== expected) {
        throw new Error(
          `${table.source} has ${expected} rows in SQL Server but ${copied} were copied`
        );
      }
      extracted.push({
        source: table.source,
        staging: `${table.schema}.${table.name}`,
        rows: copied,
      });
    }
    const asOf =
      (await backupFinishTime(legacy)) ?? (await latestRentalOutDate(catalogue));
    if (!asOf) {
      throw new Error(
        "No as-of time for the legacy data: SQL Server's restore history has no record of the " +
          "backup, and there are no Rentals."
      );
    }
    await recordAsOf(catalogue, asOf);
    return { tables: extracted, asOf };
  });
}

/**
 * Replaces the `website` staging schema with a fresh copy of what website salvage needs from a
 * copy of the website database, in one transaction, so running it twice gives the same staging.
 * Reads the website database in one read-only snapshot, so its tables agree with each other, and
 * only ever selects from it.
 */
export function extractWebsite(
  website: ClientBase,
  catalogue: ClientBase
): Promise<ExtractedTable[]> {
  const snapshot = "isolation level repeatable read read only";
  return inTransaction(
    website,
    () =>
      inTransaction(catalogue, async () => {
        await createStaging(catalogue, "website");
        const extracted: ExtractedTable[] = [];
        for (const table of websiteTables) {
          const columns = table.columns
            .map((c) => `"${c.source}" as ${c.name}`)
            .join(", ");
          const { rows } = await website.query(
            `select ${columns} from ${table.source}`
          );
          for (let i = 0; i < rows.length; i += batchSize) {
            await insertStagingRows(catalogue, table, rows.slice(i, i + batchSize));
          }
          extracted.push({
            source: table.source,
            staging: `${table.schema}.${table.name}`,
            rows: rows.length,
          });
        }
        return extracted;
      }),
    snapshot
  );
}
