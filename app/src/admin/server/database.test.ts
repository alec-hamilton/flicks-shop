import { expect, test } from "vitest";
import { generateDatabaseTypes } from "#/admin/testing/databaseTypes";
import { testDatabase } from "#/admin/testing/shop";

test("the Kysely types are what the migrations make: `npm run db:types` regenerates them", async () => {
	const database = await testDatabase();

	await expect(
		generateDatabaseTypes(database.url(), { verify: true }),
	).resolves.toBeUndefined();
});
