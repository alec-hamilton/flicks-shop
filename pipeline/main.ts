import { ConnectionPool } from "mssql";
import { Client } from "pg";
import {
  catalogueDatabaseUrl,
  legacyDatabaseConfig,
  runsDir,
  type Environment,
} from "./config";
import { extract } from "./extract";
import { applyMigrations } from "./migrations";
import { reconcile } from "./reconciliation";
import { formatSummary, writeReport } from "./report";
import { transform } from "./transform";

export interface MainOptions {
  env: Environment;
  log: (line: string) => void;
}

const usage = "Usage: tsx pipeline/cli.ts <extract | transform>";

/** Legacy SQL Server -> `legacy` staging schema. */
async function extractCommand({ env, log }: MainOptions): Promise<number> {
  const legacy = await new ConnectionPool(legacyDatabaseConfig(env)).connect();
  const client = new Client({ connectionString: catalogueDatabaseUrl(env) });
  try {
    await client.connect();
    for (const table of await extract(legacy, client)) {
      log(
        `${table.source} -> ${table.staging}: ${table.rows.toLocaleString(
          "en-GB"
        )} rows`
      );
    }
    return 0;
  } finally {
    await client.end();
    await legacy.close();
  }
}

/** Staging -> clean catalogue, then reconciliation. Fails if any row is unaccounted for. */
async function transformCommand({ env, log }: MainOptions): Promise<number> {
  const databaseUrl = catalogueDatabaseUrl(env);
  await applyMigrations(databaseUrl);

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const startedAt = new Date();
    await transform(client);
    const reconciliation = await reconcile(client, startedAt);
    const folder = await writeReport(runsDir(env), reconciliation);
    log(formatSummary(reconciliation));
    log(`Report written to ${folder}`);
    return reconciliation.passed ? 0 : 1;
  } finally {
    await client.end();
  }
}

/** Runs one pipeline command and returns its exit code. */
export function main(args: string[], options: MainOptions): Promise<number> {
  const [command] = args;
  switch (command) {
    case "extract":
      return extractCommand(options);
    case "transform":
      return transformCommand(options);
    default:
      options.log(usage);
      return Promise.resolve(2);
  }
}
