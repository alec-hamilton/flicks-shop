import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Client } from "pg";
import { applyMigrations } from "../migrations";

const run = promisify(execFile);

/** The image `supabase db start` runs for Postgres 17 with the pinned CLI. Already local, so no pull. */
const postgresImage = "public.ecr.aws/supabase/postgres:17.6.1.106";

async function waitForPostgres(databaseUrl: string): Promise<void> {
  const deadline = Date.now() + 60_000;
  for (;;) {
    const client = new Client({ connectionString: databaseUrl });
    try {
      await client.connect();
      await client.query("select 1");
      return;
    } catch (error) {
      if (Date.now() > deadline) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    } finally {
      await client.end().catch(() => undefined);
    }
  }
}

/** Starts one throwaway Supabase Postgres and builds it from the real migrations. */
export default async function globalSetup(): Promise<void> {
  const { stdout } = await run("docker", [
    "run",
    "--detach",
    "--rm",
    "--label",
    "flicks-shop-test",
    "--env",
    "POSTGRES_PASSWORD=postgres",
    "--publish",
    "127.0.0.1::5432",
    postgresImage,
  ]);
  const containerId = stdout.trim();
  process.env.TEST_DATABASE_CONTAINER = containerId;

  try {
    const { stdout: published } = await run("docker", [
      "port",
      containerId,
      "5432/tcp",
    ]);
    const port = published.trim().split("\n")[0].split(":").pop();
    const databaseUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres`;

    await waitForPostgres(databaseUrl);
    await applyMigrations(databaseUrl);
    process.env.TEST_DATABASE_URL = databaseUrl;
  } catch (error) {
    // Jest skips globalTeardown when globalSetup fails.
    await run("docker", ["stop", containerId]);
    throw error;
  }
}
