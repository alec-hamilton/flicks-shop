import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import pg from "pg";

const run = promisify(execFile);

const appRoot = path.resolve(import.meta.dirname, "../../..");

const supabaseCli = path.join(appRoot, "node_modules", ".bin", "supabase");

/** The schema's only definition, which the app shares with the pipeline (ADR-0007). */
const migrations = path.resolve(appRoot, "..", "supabase", "migrations");

/**
 * The image `supabase db start` runs for Postgres 17 with the pinned CLI, as the pipeline's tests
 * use. CI pulls its own copy of it instead, so a new image needs copying: see `.github/workflows/app.yml`.
 */
const postgresImage = "public.ecr.aws/supabase/postgres:17.6.1.106";

/**
 * The database every test's own database is cloned from, built from the migrations. Not
 * `postgres`, which can't be a template: Supabase's pg_cron and pg_net workers stay connected to it.
 */
export const templateDatabase = "shop_template";

/**
 * The passwords the throwaway server gives the app's roles, so tests connect as Staff server code
 * and public server code do.
 */
const appRolePasswords = {
	shop_staff: "shop_staff",
	catalogue_reader: "catalogue_reader",
};

/** A role the app connects as (ADR-0005). */
export type AppRole = keyof typeof appRolePasswords;

/** A throwaway Supabase Postgres in Docker, reached on 127.0.0.1 at `port`. */
export type ThrowawayPostgres = {
	containerId: string;
	port: number;
};

// Here, beside it, rather than in globalSetup.ts, which provides it, so every program with a test
// shop in it reads it: the public website's too.
declare module "vitest" {
	// biome-ignore lint/style/useConsistentTypeDefinitions: only an interface merges with the one it augments
	export interface ProvidedContext {
		/** The throwaway Supabase Postgres every test's database is cloned on. */
		postgres: { port: number };
	}
}

/** The URL of a database on the throwaway server, as `postgres` or as one of the app's roles. */
export function databaseUrl(
	port: number,
	database: string,
	role: "postgres" | AppRole = "postgres",
): string {
	const password = role === "postgres" ? "postgres" : appRolePasswords[role];
	return `postgresql://${role}:${password}@127.0.0.1:${port}/${database}`;
}

/**
 * Starts a throwaway Supabase Postgres and builds the template database from the real migrations,
 * with the app's own Supabase CLI. Stops it again if building fails.
 */
export async function startThrowawayPostgres(): Promise<ThrowawayPostgres> {
	const { stdout } = await run("docker", [
		"run",
		"--detach",
		"--rm",
		"--label",
		"flicks-shop-app-test",
		"--env",
		"POSTGRES_PASSWORD=postgres",
		"--publish",
		"127.0.0.1::5432",
		postgresImage,
	]);
	const containerId = stdout.trim();
	try {
		const { stdout: published } = await run("docker", [
			"port",
			containerId,
			"5432/tcp",
		]);
		const port = Number(published.trim().split("\n")[0]?.split(":").pop());
		await waitForPostgres(databaseUrl(port, "postgres"));
		await buildTemplate(port);
		return { containerId, port };
	} catch (error) {
		await stopThrowawayPostgres(containerId);
		throw error;
	}
}

export async function stopThrowawayPostgres(
	containerId: string,
): Promise<void> {
	await run("docker", ["stop", containerId]);
}

/**
 * Creates the template database, applies every migration to it and gives the app's roles their
 * passwords. Leaves nothing connected to it, so it can be cloned.
 */
async function buildTemplate(port: number): Promise<void> {
	await query(
		databaseUrl(port, "postgres"),
		`create database ${templateDatabase}`,
	);
	// The schema Supabase installs extensions in, which its image sets up only in `postgres`.
	await query(
		databaseUrl(port, templateDatabase),
		"create schema extensions; grant usage on schema extensions to anon, authenticated, service_role",
	);
	await applyMigrations(databaseUrl(port, templateDatabase));
	// Roles belong to the server, not a database, so every clone's roles can sign in with them.
	for (const [role, password] of Object.entries(appRolePasswords)) {
		await query(
			databaseUrl(port, "postgres"),
			`alter role ${role} password '${password}'`,
		);
	}
}

/**
 * Applies the migrations with the Supabase CLI, which insists on TLS unless the database is on
 * 127.0.0.1 at the port in config.toml: so from a scratch project whose config.toml names it.
 */
async function applyMigrations(url: string): Promise<void> {
	const workdir = await mkdtemp(
		path.join(tmpdir(), "flicks-shop-app-migrations-"),
	);
	try {
		const config = [
			'project_id = "flicks-shop-app-test"',
			"[db]",
			`port = ${new URL(url).port}`,
			"major_version = 17",
		];
		await mkdir(path.join(workdir, "supabase"));
		await writeFile(
			path.join(workdir, "supabase", "config.toml"),
			`${config.join("\n")}\n`,
		);
		await symlink(migrations, path.join(workdir, "supabase", "migrations"));
		await run(supabaseCli, [
			"migration",
			"up",
			"--workdir",
			workdir,
			"--db-url",
			url,
		]);
	} finally {
		await rm(workdir, { recursive: true, force: true });
	}
}

/** Runs one statement in its own connection. */
export async function query(url: string, sql: string): Promise<void> {
	const client = new pg.Client({ connectionString: url });
	await client.connect();
	try {
		await client.query(sql);
	} finally {
		await client.end();
	}
}

async function waitForPostgres(url: string): Promise<void> {
	const deadline = Date.now() + 60_000;
	for (;;) {
		try {
			await query(url, "select 1");
			return;
		} catch (error) {
			if (Date.now() > deadline) {
				throw error;
			}
			await new Promise((resolve) => setTimeout(resolve, 250));
		}
	}
}
