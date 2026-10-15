import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import type { ClientBase } from "pg";
import { inTransaction } from "./database";

/** The app's database roles (ADR-0005), which a migration creates without passwords. */
export type AppRole = "catalogue_reader" | "shop_staff";

/**
 * What Postgres stores for a password, its SCRAM-SHA-256 verifier, worked out here as psql's
 * `\password` does, so the password itself never reaches the server, whose log records DDL.
 */
function scramVerifier(password: string): string {
  const iterations = 4096;
  const salt = randomBytes(16);
  const salted = pbkdf2Sync(password, salt, iterations, 32, "sha256");
  const hmac = (text: string) => createHmac("sha256", salted).update(text).digest();
  const storedKey = createHash("sha256").update(hmac("Client Key")).digest();
  const serverKey = hmac("Server Key");
  const base64 = (bytes: Buffer) => bytes.toString("base64");
  return `SCRAM-SHA-256$${iterations}:${base64(salt)}$${base64(storedKey)}:${base64(serverKey)}`;
}

/** Gives each of the app's roles its password, so it can sign in: both, or failing that neither. */
export async function setRolePasswords(
  client: ClientBase,
  passwords: Record<AppRole, string>
): Promise<void> {
  await inTransaction(client, async () => {
    for (const [role, password] of Object.entries(passwords)) {
      await client.query(
        `alter role ${role} password ${client.escapeLiteral(scramVerifier(password))}`
      );
    }
  });
}
