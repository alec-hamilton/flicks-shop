import type { ConnectionPool } from "mssql";
import type { ClientBase } from "pg";
import { inTransaction } from "./database";
import {
  createLegacyStaging,
  insertStagingRows,
  legacyTables,
  type StagingRow,
  type StagingTable,
} from "./staging";

const batchSize = 5000;

export interface ExtractedTable {
  source: string;
  staging: string;
  rows: number;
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
 * Replaces the `legacy` staging schema with a fresh copy of the legacy catalogue tables and
 * rental history, in one transaction, so running it twice gives the same staging. Only ever
 * selects from SQL Server. Fails, keeping the previous staging, if any table's row count differs
 * from SQL Server's.
 */
export function extract(
  legacy: ConnectionPool,
  catalogue: ClientBase
): Promise<ExtractedTable[]> {
  return inTransaction(catalogue, async () => {
    await createLegacyStaging(catalogue);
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
        staging: `legacy.${table.name}`,
        rows: copied,
      });
    }
    return extracted;
  });
}
