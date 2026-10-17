import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { ClientBase } from "pg";
import { loadCountryList } from "./countries";
import { inTransaction } from "./database";
import {
  loadOverrides,
  recordInvalidOverrides,
  type Overrides,
} from "./overrides";
import { loadStaffFile, type StaffFile } from "./staff";

const transformDir = path.join(__dirname, "transform");

/**
 * Rebuilds the clean schemas and the bookkeeping tables from the staging schemas, the override
 * files, the Staff file and the Country list, in one transaction. The steps are the SQL files in
 * `transform/`, run in file-name order.
 */
export async function transform(
  client: ClientBase,
  overrides: Overrides,
  staff: StaffFile
): Promise<void> {
  const files = (await readdir(transformDir))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  await inTransaction(client, async () => {
    // A Title left with no Country fails a hard check, so the run ends with a report naming
    // such Titles, rather than failing at commit with none. Off only within this transaction:
    // the check is on again before it commits.
    await titleCountryCheck(client, "disable");
    await loadOverrides(client, overrides);
    await loadStaffFile(client, staff);
    await loadCountryList(client);
    for (const file of files) {
      const sql = await readFile(path.join(transformDir, file), "utf8");
      try {
        await client.query(sql);
      } catch (error) {
        const message = `transform/${file} failed: ${(error as Error).message}`;
        throw new Error(message, { cause: error });
      }
    }
    // Only now: the first step clears the bookkeeping.
    await recordInvalidOverrides(client, [
      ...overrides.problems,
      ...staff.problems,
    ]);
    await titleCountryCheck(client, "enable");
  });
}

/**
 * Turns off or on the database's check that every Title has a Country, on both tables it watches
 * (supabase/migrations/20261017120000_titles_have_a_country.sql). Nothing it would have checked
 * while off is checked once it is on again.
 */
async function titleCountryCheck(
  client: ClientBase,
  turn: "disable" | "enable"
): Promise<void> {
  for (const table of ["public.title", "public.title_country"]) {
    await client.query(`alter table ${table} ${turn} trigger title_has_a_country`);
  }
}
