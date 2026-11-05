import { existsSync } from "node:fs";
import path from "node:path";
import { loadEnvFile } from "node:process";
import type { config as SqlServerConfig } from "mssql";
import type { AppRole } from "./rolePasswords";

export const repoRoot = path.resolve(__dirname, "..");

export type Environment = Record<string, string | undefined>;

/** Loads secrets from the untracked `.env` at the repo root into `process.env`, if it exists. */
export function loadDotEnv(): void {
  const file = path.join(repoRoot, ".env");
  if (existsSync(file)) {
    loadEnvFile(file);
  }
}

/**
 * The local Postgres holding the staging schemas and the clean schemas. Defaults to the one
 * `supabase db start` runs. Use 127.0.0.1, not localhost: see `applyMigrations`.
 */
export function catalogueDatabaseUrl(env: Environment): string {
  return (
    env.CATALOGUE_DATABASE_URL ??
    "postgresql://postgres:postgres@127.0.0.1:54422/postgres"
  );
}

/** Hosts on this machine, as a URL's hostname gives them. */
const localHosts = ["127.0.0.1", "localhost", "[::1]"];

/**
 * The Supabase Postgres that `load` replaces the catalogue in: the local dev target in
 * `supabase/target` (`npm run target:start`). It has no default, so a load only ever goes where
 * `.env` says, and it must be on this machine. Production was loaded once, at cutover on
 * 5 November 2026, and from then holds the shop's only live data, which a load would replace.
 */
export function supabaseDatabaseUrl(env: Environment): string {
  const url = env.SUPABASE_DATABASE_URL;
  if (!url) {
    throw new Error(
      "SUPABASE_DATABASE_URL is not set. It belongs in the untracked .env."
    );
  }
  const { hostname } = new URL(url);
  if (!localHosts.includes(hostname)) {
    throw new Error(
      `Not loading: SUPABASE_DATABASE_URL names ${hostname}, which isn't on this machine. ` +
        "Production was loaded once, at cutover, and holds the shop's live data, so `load` " +
        "only ever replaces the local dev target."
    );
  }
  return url;
}

/**
 * The local dev target that `npm run target:start` runs (`supabase/target`), standing in for
 * production. `set-role-passwords` sets the app's role passwords here and nowhere else:
 * production's are set by hand.
 */
export function devTargetDatabaseUrl(env: Environment): string {
  return (
    env.DEV_TARGET_DATABASE_URL ??
    "postgresql://postgres:postgres@127.0.0.1:54522/postgres"
  );
}

/** The passwords the app's database roles sign in to the local dev target with (ADR-0005). */
export function rolePasswords(env: Environment): Record<AppRole, string> {
  const password = (name: string) => {
    const value = env[name];
    if (!value) {
      throw new Error(`${name} is not set. It belongs in the untracked .env.`);
    }
    return value;
  };
  return {
    catalogue_reader: password("CATALOGUE_READER_PASSWORD"),
    shop_staff: password("SHOP_STAFF_PASSWORD"),
  };
}

/**
 * The copy of the retiring website database that `extract website` salvages from. It has no
 * default. During development, the local copy the website's own Supabase CLI runs; on cutover
 * day, a fresh dump of the hosted project restored there.
 */
export function websiteDatabaseUrl(env: Environment): string {
  const url = env.WEBSITE_DATABASE_URL;
  if (!url) {
    throw new Error(
      "WEBSITE_DATABASE_URL is not set. It belongs in the untracked .env."
    );
  }
  return url;
}

/** A database's host, port and name, without credentials, for reports. */
export function databaseLocation(databaseUrl: string): string {
  const { hostname, port, pathname } = new URL(databaseUrl);
  return `${hostname}:${port || 5432}${pathname}`;
}

/** TMDB's API Read Access Token, which `seed-tmdb` searches with. */
export function tmdbToken(env: Environment): string {
  const token = env.TMDB_READ_ACCESS_TOKEN;
  if (!token) {
    throw new Error(
      "TMDB_READ_ACCESS_TOKEN is not set. It belongs in the untracked .env."
    );
  }
  return token;
}

/** The override files every transform applies. Tracked. */
export function overridesDir(env: Environment): string {
  return env.OVERRIDES_DIR ?? path.join(repoRoot, "overrides");
}

/**
 * The member override files every transform applies: decisions about named Members. Untracked,
 * always, so it must not be inside the tracked overrides folder.
 */
export function memberOverridesDir(env: Environment): string {
  const dir = path.resolve(
    env.MEMBER_OVERRIDES_DIR ?? path.join(repoRoot, "member-overrides")
  );
  const fromTracked = path.relative(path.resolve(overridesDir(env)), dir);
  if (
    fromTracked !== ".." &&
    !fromTracked.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(fromTracked)
  ) {
    throw new Error(
      `The member-overrides folder ${dir} is inside the tracked overrides folder. ` +
        "Decisions about Members never go in git."
    );
  }
  return dir;
}

/**
 * The Staff file every transform reads: who may use the admin. Untracked, always, since it names
 * Staff.
 */
export function staffFile(env: Environment): string {
  return env.STAFF_FILE ?? path.join(repoRoot, "staff.csv");
}

/** Where each run's reconciliation report goes. Untracked. */
export function runsDir(env: Environment): string {
  return env.RUNS_DIR ?? path.join(repoRoot, "runs");
}

/** The restored legacy backup, in the `flicks-mssql` container from docker-compose.yml. */
export function legacyDatabaseConfig(env: Environment): SqlServerConfig {
  const password = env.MSSQL_SA_PASSWORD;
  if (!password) {
    throw new Error(
      "MSSQL_SA_PASSWORD is not set. It belongs in the untracked .env."
    );
  }
  return {
    server: "127.0.0.1",
    port: 1433,
    database: "20thCFX",
    user: "sa",
    password,
    options: { encrypt: true, trustServerCertificate: true },
    requestTimeout: 10 * 60 * 1000,
  };
}
