import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

const appRoot = path.resolve(import.meta.dirname, "../../..");

/** The Kysely types for the clean schemas, generated from a database built from the migrations. */
export const databaseTypesFile = path.join(
	appRoot,
	"src",
	"admin",
	"server",
	"database.gen.ts",
);

/**
 * Generates the Kysely types for `public` and `shop` from the migrated database at `url`, or with
 * `verify` checks the generated file is still what it would generate, failing if not.
 *
 * Dates come back as the strings Postgres prints, as the shop_staff connection reads them.
 */
export async function generateDatabaseTypes(
	url: string,
	{ verify = false } = {},
): Promise<void> {
	await run(
		path.join(appRoot, "node_modules", ".bin", "kysely-codegen"),
		[
			"--dialect",
			"postgres",
			"--url",
			url,
			"--include-pattern",
			"{public,shop}.*",
			"--date-parser",
			"string",
			"--out-file",
			databaseTypesFile,
			...(verify ? ["--verify"] : []),
		],
		{ cwd: appRoot },
	);
}
