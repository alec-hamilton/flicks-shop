import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

const appRoot = path.resolve(import.meta.dirname, "../../..");

/**
 * The Kysely types each site's code reads the database with, generated from a database built from
 * the migrations, and the tables they cover: the admin's, the catalogue in `public` and member
 * data in `shop`, and the public website's, the catalogue alone.
 */
export const databaseTypesFiles = [
	{
		file: path.join(appRoot, "src", "admin", "server", "database.gen.ts"),
		tables: "{public,shop}.*",
	},
	{
		file: path.join(appRoot, "src", "public", "server", "database.gen.ts"),
		tables: "public.*",
	},
];

/**
 * Generates each site's Kysely types from the migrated database at `url`, or with `verify` checks
 * each generated file is still what it would generate, failing if not.
 *
 * Dates come back as the strings Postgres prints, as both sites' connections read them.
 */
export async function generateDatabaseTypes(
	url: string,
	{ verify = false } = {},
): Promise<void> {
	for (const { file, tables } of databaseTypesFiles) {
		await run(
			path.join(appRoot, "node_modules", ".bin", "kysely-codegen"),
			[
				"--dialect",
				"postgres",
				"--url",
				url,
				"--include-pattern",
				tables,
				"--date-parser",
				"string",
				"--out-file",
				file,
				...(verify ? ["--verify"] : []),
			],
			{ cwd: appRoot },
		);
	}
}
