import { ConnectionPool } from "mssql";
import { Client } from "pg";
import {
  catalogueDatabaseUrl,
  databaseLocation,
  devTargetDatabaseUrl,
  legacyDatabaseConfig,
  memberOverridesDir,
  overridesDir,
  rolePasswords,
  runsDir,
  staffFile,
  supabaseDatabaseUrl,
  tmdbToken,
  websiteDatabaseUrl,
  type Environment,
} from "./config";
import { extract, extractWebsite, type ExtractedTable } from "./extract";
import { load } from "./load";
import { applyMigrations } from "./migrations";
import { readOverrides } from "./overrides";
import { reconcile, reconcileLoad } from "./reconciliation";
import { formatSummary, writeReport, type Report } from "./report";
import { writeReviewLists } from "./reviewLists";
import { setRolePasswords } from "./rolePasswords";
import {
  catalogueTitles,
  formatSeedingSummary,
  seedingPassed,
  seedTmdb,
} from "./seedTmdb";
import { readStaffFile } from "./staff";
import {
  systemClock,
  TmdbHttpClient,
  type Clock,
  type TmdbClient,
} from "./tmdb";
import { transform } from "./transform";

export interface MainOptions {
  env: Environment;
  log: (line: string) => void;
  /** The TMDB client `seed-tmdb` searches with, if not TMDB's API. */
  tmdb?: TmdbClient;
  clock?: Clock;
  /** Stops `seed-tmdb` once it has finished the Titles it is searching for. */
  signal?: AbortSignal;
}

const usage =
  "Usage: tsx pipeline/cli.ts <extract [website] | transform | seed-tmdb [filled-in uncertain list] | load | run | set-role-passwords>";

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

function logExtracted(tables: ExtractedTable[], log: MainOptions["log"]): void {
  for (const table of tables) {
    log(
      `${table.source} -> ${table.staging}: ${table.rows.toLocaleString(
        "en-GB"
      )} rows`
    );
  }
}

/** Legacy SQL Server -> `legacy` staging schema. */
async function extractCommand({ env, log }: MainOptions): Promise<number> {
  const legacy = await new ConnectionPool(legacyDatabaseConfig(env)).connect();
  const client = new Client({ connectionString: catalogueDatabaseUrl(env) });
  try {
    await client.connect();
    const { tables, asOf } = await extract(legacy, client);
    logExtracted(tables, log);
    log(`Legacy data as of ${asOf.time}, ${asOf.takenFrom}`);
    return 0;
  } finally {
    await client.end();
    await legacy.close();
  }
}

/** A copy of the website database -> `website` staging schema. */
async function extractWebsiteCommand({
  env,
  log,
}: MainOptions): Promise<number> {
  const website = new Client({ connectionString: websiteDatabaseUrl(env) });
  const client = new Client({ connectionString: catalogueDatabaseUrl(env) });
  try {
    await website.connect();
    await client.connect();
    logExtracted(await extractWebsite(website, client), log);
    return 0;
  } finally {
    await client.end();
    await website.end();
  }
}

/**
 * Staging, override files, member override files and the Staff file -> clean schemas, then
 * reconciliation. Fails if any row is unaccounted for.
 */
async function transformCommand(options: MainOptions): Promise<number> {
  const databaseUrl = catalogueDatabaseUrl(options.env);
  const memberDir = memberOverridesDir(options.env);
  await applyMigrations(databaseUrl);
  const overrides = await readOverrides(overridesDir(options.env), memberDir);
  const staff = await readStaffFile(staffFile(options.env));

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const startedAt = new Date();
    await transform(client, overrides, staff);
    return await finishRun(await reconcile(client, startedAt), options, (folder) =>
      writeReviewLists(client, folder)
    );
  } finally {
    await client.end();
  }
}

/**
 * Titles in the local clean catalogue -> the TMDB override file. Given a filled-in "Uncertain
 * TMDB matches" list, records its decisions first.
 */
async function seedTmdbCommand(
  options: MainOptions,
  decisionsFile?: string
): Promise<number> {
  const tmdb = options.tmdb ?? new TmdbHttpClient(tmdbToken(options.env));
  const client = new Client({
    connectionString: catalogueDatabaseUrl(options.env),
  });
  await client.connect();
  try {
    const titles = await catalogueTitles(client);
    const seeding = await seedTmdb({
      titles,
      tmdb,
      overridesDir: overridesDir(options.env),
      runsDir: runsDir(options.env),
      decisionsFile,
      clock: options.clock ?? systemClock,
      signal: options.signal,
    });
    options.log(formatSeedingSummary(seeding));
    if (seeding.folder) {
      options.log(`Uncertain list and summary written to ${seeding.folder}`);
    }
    return seedingPassed(seeding) ? 0 : 1;
  } finally {
    await client.end();
  }
}

/** Local clean schemas -> Supabase, then reconciliation against Supabase. */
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

/**
 * `.env` -> the passwords of the app's database roles on the local dev target, which
 * `target:start` sets once the migrations are applied. `load` leaves roles alone, so they last.
 */
async function setRolePasswordsCommand({
  env,
  log,
}: MainOptions): Promise<number> {
  const passwords = rolePasswords(env);
  const targetUrl = devTargetDatabaseUrl(env);
  const client = new Client({ connectionString: targetUrl });
  await client.connect();
  try {
    await setRolePasswords(client, passwords);
    log(
      `Passwords set from .env for ${Object.keys(passwords).join(" and ")} on ` +
        databaseLocation(targetUrl)
    );
    return 0;
  } finally {
    await client.end();
  }
}

/** Both extracts, transform and load, stopping at the first that fails. */
async function runCommand(options: MainOptions): Promise<number> {
  // Missing settings fail now rather than after a long extract.
  legacyDatabaseConfig(options.env);
  websiteDatabaseUrl(options.env);
  supabaseDatabaseUrl(options.env);

  const stages = [
    ["extract", extractCommand],
    ["extract website", extractWebsiteCommand],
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
      if (args[1] === "website") {
        return extractWebsiteCommand(options);
      }
      if (args[1] !== undefined) {
        options.log(usage);
        return Promise.resolve(2);
      }
      return extractCommand(options);
    case "transform":
      return transformCommand(options);
    case "seed-tmdb":
      return seedTmdbCommand(options, args[1]);
    case "load":
      return loadCommand(options);
    case "run":
      return runCommand(options);
    case "set-role-passwords":
      return setRolePasswordsCommand(options);
    default:
      options.log(usage);
      return Promise.resolve(2);
  }
}
