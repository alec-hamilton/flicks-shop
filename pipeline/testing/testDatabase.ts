import { mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client, types } from "pg";
import type { Environment } from "../config";
import { main } from "../main";
import type { Reconciliation } from "../reconciliation";
import {
  createStaging,
  insertStagingRows,
  recordAsOf,
  stagingTable,
  type AsOf,
  type StagingRow,
} from "../staging";
import type { Clock, TmdbClient } from "../tmdb";
import { legacyNationality } from "./fixtures";
import { fakeClock } from "./tmdb";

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

/** Rows for each `website` staging table, keyed by staging table name. */
export type WebsiteFixture = Record<string, StagingRow[]>;

/** The as-of time every fixture's legacy data has unless a test records another. */
export const fixtureAsOf: AsOf = {
  time: "2026-10-01 18:04:12",
  takenFrom: "the backup's finish time",
};

/**
 * Replaces both staging schemas with exactly the fixtures' rows, the legacy data as of
 * `fixtureAsOf`. A legacy fixture with no Title–Country links (`nationality`) of its own links
 * each of its Titles to Britain, as every Title must be made in a Country.
 */
export async function loadStagingFixture(
  client: Client,
  legacy: LegacyFixture,
  website: WebsiteFixture = {}
): Promise<void> {
  for (const [schema, fixture] of [
    ["legacy", withCountries(legacy)],
    ["website", website],
  ] as const) {
    await createStaging(client, schema);
    for (const [name, rows] of Object.entries(fixture)) {
      await insertStagingRows(client, stagingTable(schema, name), rows);
    }
  }
  await recordAsOf(client, fixtureAsOf);
}

/**
 * A legacy fixture with each of its Titles linked to Britain, under the old system's code for it,
 * unless it has Title–Country links of its own.
 */
function withCountries(legacy: LegacyFixture): LegacyFixture {
  if (legacy.nationality) {
    return legacy;
  }
  return {
    ...legacy,
    nationality: (legacy.title ?? []).map((title, index) =>
      legacyNationality(index + 1, title.titleid as number, "GB")
    ),
  };
}

export interface TransformRun {
  exitCode: number;
  /** The machine-readable report. */
  report: Reconciliation;
  /** The readable summary. */
  summary: string;
  /** Every file the run wrote to its run folder. */
  files: string[];
  /** Each review list's content, keyed by its path in the run folder. */
  reviewLists: Record<string, string>;
}

/** Override or member override files to run with: each file's content, keyed by its name. */
export type OverrideFiles = Record<string, string>;

/** The Staff file every test's transform reads unless it passes another: one made-up Staff member. */
export const fixtureStaffFile = "Email,Name\nstaff@example.com,Shop counter\n";

/** A new temporary folder holding exactly the given files. */
async function folderOf(prefix: string, files: OverrideFiles): Promise<string> {
  const folder = await mkdtemp(path.join(tmpdir(), prefix));
  for (const [name, content] of Object.entries(files)) {
    await writeFile(path.join(folder, name), content);
  }
  return folder;
}

/**
 * Runs the `transform` command against the test database, as the CLI would, with exactly the
 * given override files, member override files and Staff file, never the real ones. A null Staff
 * file isn't there.
 */
export async function runTransform(
  overrides: OverrideFiles = {},
  memberOverrides: OverrideFiles = {},
  staff: string | null = fixtureStaffFile
): Promise<TransformRun> {
  const runs = await mkdtemp(path.join(tmpdir(), "flicks-shop-runs-"));
  const exitCode = await main(["transform"], {
    env: {
      CATALOGUE_DATABASE_URL: testDatabaseUrl(),
      RUNS_DIR: runs,
      OVERRIDES_DIR: await folderOf("flicks-shop-overrides-", overrides),
      MEMBER_OVERRIDES_DIR: await folderOf(
        "flicks-shop-member-overrides-",
        memberOverrides
      ),
      STAFF_FILE: path.join(
        await folderOf(
          "flicks-shop-staff-",
          staff === null ? {} : { "staff.csv": staff }
        ),
        "staff.csv"
      ),
    },
    log: () => undefined,
  });
  const [runFolder] = await readdir(runs);
  const folder = path.join(runs, runFolder);
  const files = await readdir(folder);
  const reviewLists: Record<string, string> = {};
  for (const file of await readdir(folder, { recursive: true })) {
    if (file.endsWith(".csv")) {
      reviewLists[file] = await readFile(path.join(folder, file), "utf8");
    }
  }
  return {
    exitCode,
    report: JSON.parse(
      await readFile(path.join(folder, "reconciliation.json"), "utf8")
    ),
    summary: await readFile(path.join(folder, "reconciliation.txt"), "utf8"),
    files,
    reviewLists,
  };
}

export interface SeedTmdbRun {
  exitCode: number;
  /** What the command logged, a line at a time. */
  log: string[];
  /** The override files after the run, keyed by name. */
  overrides: OverrideFiles;
  /** Every file the run wrote to its run folder, keyed by its path there. None if it wrote none. */
  files: Record<string, string>;
}

export interface SeedTmdbRunOptions {
  /** Override files to run with, keyed by name. */
  overrides?: OverrideFiles;
  /** The overrides folder to run with, for the test to look in mid-run. A new one if not given. */
  overridesDir?: string;
  /** Arguments after `seed-tmdb`. */
  args?: string[];
  clock?: Clock;
  signal?: AbortSignal;
}

/**
 * Runs the `seed-tmdb` command against the test database's clean catalogue, as the CLI would,
 * with a fake TMDB client and exactly the given override files.
 */
export async function runSeedTmdb(
  tmdb: TmdbClient,
  {
    overrides = {},
    overridesDir,
    args = [],
    clock = fakeClock(),
    signal,
  }: SeedTmdbRunOptions = {}
): Promise<SeedTmdbRun> {
  overridesDir ??= await mkdtemp(path.join(tmpdir(), "flicks-shop-overrides-"));
  for (const [name, content] of Object.entries(overrides)) {
    await writeFile(path.join(overridesDir, name), content);
  }
  const runs = await mkdtemp(path.join(tmpdir(), "flicks-shop-runs-"));
  const log: string[] = [];
  const exitCode = await main(["seed-tmdb", ...args], {
    env: {
      CATALOGUE_DATABASE_URL: testDatabaseUrl(),
      RUNS_DIR: runs,
      OVERRIDES_DIR: overridesDir,
    },
    log: (line) => log.push(...line.split("\n")),
    tmdb,
    clock,
    signal,
  });
  const [runFolder] = await readdir(runs);
  return {
    exitCode,
    log,
    overrides: await readFiles(overridesDir),
    files: runFolder ? await readFiles(path.join(runs, runFolder)) : {},
  };
}

/**
 * Runs the `set-role-passwords` command, as `target:start` does, with the given settings: against
 * the test database, never the dev target.
 */
export function runSetRolePasswords(env: Environment): Promise<number> {
  return main(["set-role-passwords"], {
    env: { ...env, DEV_TARGET_DATABASE_URL: testDatabaseUrl() },
    log: () => undefined,
  });
}

/** Every file under a folder, keyed by its path there. */
async function readFiles(folder: string): Promise<Record<string, string>> {
  const files: Record<string, string> = {};
  for (const entry of await readdir(folder, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (entry.isFile()) {
      const file = path.join(entry.parentPath, entry.name);
      files[path.relative(folder, file)] = await readFile(file, "utf8");
    }
  }
  return files;
}
