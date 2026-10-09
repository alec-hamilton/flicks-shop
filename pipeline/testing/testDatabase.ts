import { mkdtemp, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client, types } from "pg";
import { main } from "../main";
import type { Reconciliation } from "../reconciliation";
import {
  createLegacyStaging,
  insertStagingRows,
  stagingTable,
  type StagingRow,
} from "../staging";

export function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      "TEST_DATABASE_URL is not set: run the tests through Jest's globalSetup."
    );
  }
  return url;
}

const dateOid = 1082;
const timestampOid = 1114;

/** A client that reads `date` and `timestamp` columns as the strings Postgres prints. */
export async function connectTestDatabase(): Promise<Client> {
  const client = new Client({
    connectionString: testDatabaseUrl(),
    types: {
      getTypeParser: ((oid: number, format?: "text" | "binary") =>
        oid === dateOid || oid === timestampOid
          ? (value: string) => value
          : types.getTypeParser(oid, format)) as typeof types.getTypeParser,
    },
  });
  await client.connect();
  return client;
}

/** Rows for each `legacy` staging table, keyed by staging table name. */
export type LegacyFixture = Record<string, StagingRow[]>;

/** Replaces the `legacy` staging schema with exactly the fixture's rows. */
export async function loadLegacyFixture(
  client: Client,
  fixture: LegacyFixture
): Promise<void> {
  await createLegacyStaging(client);
  for (const [name, rows] of Object.entries(fixture)) {
    await insertStagingRows(client, stagingTable(name), rows);
  }
}

export interface TransformRun {
  exitCode: number;
  /** The machine-readable report. */
  report: Reconciliation;
  /** The readable summary. */
  summary: string;
  /** Every file the run wrote to its run folder. */
  files: string[];
}

/** Runs the `transform` command against the test database, as the CLI would. */
export async function runTransform(): Promise<TransformRun> {
  const runs = await mkdtemp(path.join(tmpdir(), "flicks-shop-runs-"));
  const exitCode = await main(["transform"], {
    env: { CATALOGUE_DATABASE_URL: testDatabaseUrl(), RUNS_DIR: runs },
    log: () => undefined,
  });
  const [runFolder] = await readdir(runs);
  const folder = path.join(runs, runFolder);
  const files = await readdir(folder);
  return {
    exitCode,
    report: JSON.parse(
      await readFile(path.join(folder, "reconciliation.json"), "utf8")
    ),
    summary: await readFile(path.join(folder, "reconciliation.txt"), "utf8"),
    files,
  };
}
