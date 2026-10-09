import type { ClientBase } from "pg";

/**
 * Runs `work` in one transaction: committed if it resolves, rolled back if it throws. `mode`
 * is added to `begin`, e.g. `isolation level repeatable read read only`.
 */
export async function inTransaction<T>(
  client: ClientBase,
  work: () => Promise<T>,
  mode = ""
): Promise<T> {
  await client.query(`begin ${mode}`);
  try {
    const result = await work();
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}
