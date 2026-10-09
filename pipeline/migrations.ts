import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { repoRoot } from "./config";

const run = promisify(execFile);

const supabaseCli = path.join(repoRoot, "node_modules", ".bin", "supabase");

/**
 * Applies any pending Supabase migrations from `supabase/migrations` to a Postgres, with the
 * Supabase CLI. The same call builds the test database and the local clean database.
 *
 * The CLI insists on TLS unless the database is on 127.0.0.1 at the port in config.toml, so
 * the migrations run from a scratch project whose config.toml names this database's port.
 */
export async function applyMigrations(databaseUrl: string): Promise<void> {
  const { port } = new URL(databaseUrl);
  const workdir = await mkdtemp(path.join(tmpdir(), "flicks-shop-migrations-"));
  try {
    const config = [
      'project_id = "flicks-shop"',
      "[db]",
      `port = ${port || 5432}`,
      "major_version = 17",
    ];
    await mkdir(path.join(workdir, "supabase"));
    await writeFile(
      path.join(workdir, "supabase", "config.toml"),
      `${config.join("\n")}\n`
    );
    await symlink(
      path.join(repoRoot, "supabase", "migrations"),
      path.join(workdir, "supabase", "migrations")
    );
    await run(supabaseCli, [
      "migration",
      "up",
      "--workdir",
      workdir,
      "--db-url",
      databaseUrl,
    ]);
  } finally {
    await rm(workdir, { recursive: true, force: true });
  }
}
