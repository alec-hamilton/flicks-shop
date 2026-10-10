import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { ClientBase } from "pg";
import { inTransaction } from "./database";
import {
  loadOverrides,
  recordInvalidOverrides,
  type Overrides,
} from "./overrides";

const transformDir = path.join(__dirname, "transform");

/**
 * Rebuilds the clean catalogue and the bookkeeping tables from the staging schemas and the
 * override files, in one transaction. The steps are the SQL files in `transform/`, run in
 * file-name order.
 */
export async function transform(
  client: ClientBase,
  overrides: Overrides
): Promise<void> {
  const files = (await readdir(transformDir))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  await inTransaction(client, async () => {
    await loadOverrides(client, overrides);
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
    await recordInvalidOverrides(client, overrides);
  });
}
