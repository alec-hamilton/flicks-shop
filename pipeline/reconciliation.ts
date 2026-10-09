import type { ClientBase } from "pg";
import type { LoadedTable } from "./load";
import { legacyTables } from "./staging";

/** How one staging table's rows were accounted for: read = written + dropped + rejected. */
export interface TableAccounting {
  source: string;
  target: string;
  read: number;
  written: number;
  /** Rows left out deliberately, by rule name. */
  dropped: Record<string, number>;
  /** Rows that broke a constraint, by reason. */
  rejected: Record<string, number>;
  /** read − (written + dropped + rejected). Anything but 0 fails the run. */
  difference: number;
  balanced: boolean;
}

/** A check on the clean catalogue as a whole. Any failure fails the run. */
export interface HardCheck {
  name: string;
  passed: boolean;
  failures: number;
  /** Keys of the first few failing rows. */
  examples: string[];
}

export interface Reconciliation {
  command: "transform";
  startedAt: string;
  finishedAt: string;
  passed: boolean;
  tables: TableAccounting[];
  checks: HardCheck[];
}

/** Each hard check, as a query returning the key of every failing row. */
const hardChecks = [
  {
    name: "No Title number differs from legacy",
    // A clean Title fails if legacy has no Title with its number and the same name, ignoring
    // case and whitespace.
    failingKeys: `
      select t.title_number::text as key
        from public.title t
       where not exists (
               select 1
                 from legacy.title s
                where s.titleid = t.title_number
                  and lower(regexp_replace(s.title1, '\\s', '', 'g'))
                    = lower(regexp_replace(t.name, '\\s', '', 'g')))
       order by t.title_number`,
  },
];

const exampleCount = 10;

async function count(client: ClientBase, table: string): Promise<number> {
  const { rows } = await client.query(
    `select count(*)::int as n from ${table}`
  );
  return rows[0].n;
}

async function countsBy(
  client: ClientBase,
  bookkeepingTable: string,
  column: string,
  source: string
): Promise<Record<string, number>> {
  const { rows } = await client.query(
    `select ${column} as key, count(*)::int as n from ${bookkeepingTable}
      where source_table = $1 group by ${column} order by ${column}`,
    [source]
  );
  return Object.fromEntries(rows.map((r) => [r.key, r.n]));
}

export function total(counts: Record<string, number>): number {
  return Object.values(counts).reduce((sum, n) => sum + n, 0);
}

/** Accounts for every staging row after a transform. */
export async function reconcile(
  client: ClientBase,
  startedAt: Date
): Promise<Reconciliation> {
  const tables: TableAccounting[] = [];
  for (const { name, target } of legacyTables) {
    const source = `legacy.${name}`;
    const read = await count(client, source);
    const written = await count(client, target);
    const dropped = await countsBy(
      client,
      "pipeline.dropped_row",
      "rule",
      source
    );
    const rejected = await countsBy(
      client,
      "pipeline.rejected_row",
      "reason",
      source
    );
    const difference = read - (written + total(dropped) + total(rejected));
    tables.push({
      source,
      target,
      read,
      written,
      dropped,
      rejected,
      difference,
      balanced: difference === 0,
    });
  }

  const checks: HardCheck[] = [];
  for (const { name, failingKeys } of hardChecks) {
    const { rows } = await client.query(failingKeys);
    checks.push({
      name,
      passed: rows.length === 0,
      failures: rows.length,
      examples: rows.slice(0, exampleCount).map((r) => r.key),
    });
  }

  return {
    command: "transform",
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    passed: tables.every((t) => t.balanced) && checks.every((c) => c.passed),
    tables,
    checks,
  };
}

/** One catalogue table's row count in the target Supabase against the local clean catalogue. */
export interface RowCountCheck {
  table: string;
  local: number;
  target: number;
  matched: boolean;
}

export interface LoadReconciliation {
  command: "load";
  startedAt: string;
  finishedAt: string;
  /** Where the catalogue was loaded: host, port and database, without credentials. */
  targetDatabase: string;
  passed: boolean;
  tables: RowCountCheck[];
}

/** Checks that each table in the target Supabase holds as many rows as were loaded into it. */
export async function reconcileLoad(
  target: ClientBase,
  targetDatabase: string,
  loaded: LoadedTable[],
  startedAt: Date
): Promise<LoadReconciliation> {
  const tables: RowCountCheck[] = [];
  for (const { table, rows } of loaded) {
    const inTarget = await count(target, table);
    tables.push({
      table,
      local: rows,
      target: inTarget,
      matched: inTarget === rows,
    });
  }
  return {
    command: "load",
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    targetDatabase,
    passed: tables.every((t) => t.matched),
    tables,
  };
}
