// Regenerates src/admin/server/database.gen.ts, the Kysely types for `public` and `shop`, from a
// throwaway Supabase Postgres built from the migrations. Run it after adding a migration:
// the app's tests fail until the types match the schema.

import { generateDatabaseTypes } from "../src/admin/testing/databaseTypes.ts";
import {
	databaseUrl,
	startThrowawayPostgres,
	stopThrowawayPostgres,
	templateDatabase,
} from "../src/admin/testing/postgres.ts";

const postgres = await startThrowawayPostgres();
try {
	await generateDatabaseTypes(databaseUrl(postgres.port, templateDatabase));
} finally {
	await stopThrowawayPostgres(postgres.containerId);
}
