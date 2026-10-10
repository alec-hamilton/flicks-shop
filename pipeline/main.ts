import { ConnectionPool } from "mssql";
import { Client } from "pg";
import {
  catalogueDatabaseUrl,
  databaseLocation,
  legacyDatabaseConfig,
  overridesDir,
  runsDir,
  supabaseDatabaseUrl,
  type Environment,
} from "./config";
import { extract } from "./extract";
import { load } from "./load";
import { applyMigrations } from "./migrations";
import { readOverrides } from "./overrides";
import { reconcile, reconcileLoad } from "./reconciliation";
import { formatSummary, writeReport, type Report } from "./report";
import { writeReviewLists } from "./reviewLists";
import { transform } from "./transform";

export interface MainOptions {
  env: Environment;
  log: (line: string) => void;
}

const usage = "Usage: tsx pipeline/cli.ts <extract | transform | load | run>";

/**
 * Writes a run's report, and whatever else the run writes alongside it, logs its summary and
 * returns the exit code the report calls for.
 */
async function finishRun(
  report: Report,
  { env, log }: MainOptions,
  writeAlongside: (folder: string) => Promise<void> = async () => undefined
): Promise<number> {
  const folder = await writeReport(runsDir(env), report);
  await writeAlongside(folder);
  log(formatSummary(report));
  log(`Report written to ${folder}`);
  return report.passed ? 0 : 1;
}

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

/**
 * Staging and override files -> clean catalogue, then reconciliation. Fails if any row is
 * unaccounted for.
 */
async function transformCommand(options: MainOptions): Promise<number> {
  const databaseUrl = catalogueDatabaseUrl(options.env);
  await applyMigrations(databaseUrl);
  const overrides = await readOverrides(overridesDir(options.env));

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const startedAt = new Date();
    await transform(client, overrides);
    return await finishRun(await reconcile(client, startedAt), options, (folder) =>
      writeReviewLists(client, folder)
    );
  } finally {
    await client.end();
  }
}

/** Local clean catalogue -> Supabase, then reconciliation against Supabase. */
async function loadCommand(options: MainOptions): Promise<number> {
  const targetUrl = supabaseDatabaseUrl(options.env);
  const local = new Client({
    connectionString: catalogueDatabaseUrl(options.env),
  });
  await local.connect();
  try {
    const target = new Client({ connectionString: targetUrl });
    await target.connect();
    try {
      const startedAt = new Date();
      const loaded = await load(local, target);
      const reconciliation = await reconcileLoad(
        target,
        databaseLocation(targetUrl),
        loaded,
        startedAt
      );
      return await finishRun(reconciliation, options);
    } finally {
      await target.end();
    }
  } finally {
    await local.end();
  }
}

/** Extract, transform and load, stopping at the first that fails. */
async function runCommand(options: MainOptions): Promise<number> {
  // Missing settings fail now rather than after a long extract.
  legacyDatabaseConfig(options.env);
  supabaseDatabaseUrl(options.env);

  const stages = [
    ["extract", extractCommand],
    ["transform", transformCommand],
    ["load", loadCommand],
  ] as const;
  for (const [name, stage] of stages) {
    const exitCode = await stage(options);
    if (exitCode !== 0) {
      options.log(`Run stopped: ${name} failed.`);
      return exitCode;
    }
  }
  return 0;
}

/** Runs one pipeline command and returns its exit code. */
export function main(args: string[], options: MainOptions): Promise<number> {
  const [command] = args;
  switch (command) {
    case "extract":
      return extractCommand(options);
    case "transform":
      return transformCommand(options);
    case "load":
      return loadCommand(options);
    case "run":
      return runCommand(options);
    default:
      options.log(usage);
      return Promise.resolve(2);
  }
}
