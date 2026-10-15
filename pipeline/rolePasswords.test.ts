import { Client, type DatabaseError } from "pg";
import {
  connectTestDatabase,
  runSetRolePasswords,
  testDatabaseUrl,
} from "./testing/testDatabase";

const passwordAuthenticationFailed = "28P01";

/** Made-up passwords, one with a quote in it. */
const readerPassword = "reader's made-up password";
const staffPassword = "staff made-up password";

/** Signs in to the test database. Returns who it signed in as, or the SQLSTATE that refused it. */
async function signIn(role: string, password: string): Promise<string> {
  const url = new URL(testDatabaseUrl());
  url.username = role;
  url.password = password;
  const client = new Client({ connectionString: url.toString() });
  try {
    await client.connect();
    const { rows } = await client.query("select current_user as name");
    return rows[0].name;
  } catch (error) {
    return (error as DatabaseError).code ?? "unknown";
  } finally {
    await client.end().catch(() => undefined);
  }
}

describe("set-role-passwords", () => {
  afterEach(async () => {
    // As the migration left them.
    const db = await connectTestDatabase();
    try {
      await db.query("alter role catalogue_reader password null");
      await db.query("alter role shop_staff password null");
    } finally {
      await db.end();
    }
  });

  it("should be what lets the app's roles sign in", async () => {
    expect([
      await signIn("catalogue_reader", readerPassword),
      await signIn("shop_staff", staffPassword),
    ]).toEqual([passwordAuthenticationFailed, passwordAuthenticationFailed]);

    expect(
      await runSetRolePasswords({
        CATALOGUE_READER_PASSWORD: readerPassword,
        SHOP_STAFF_PASSWORD: staffPassword,
      })
    ).toBe(0);

    expect([
      await signIn("catalogue_reader", readerPassword),
      await signIn("shop_staff", staffPassword),
    ]).toEqual(["catalogue_reader", "shop_staff"]);
  });

  it("should give each role its own password", async () => {
    await runSetRolePasswords({
      CATALOGUE_READER_PASSWORD: readerPassword,
      SHOP_STAFF_PASSWORD: staffPassword,
    });

    expect([
      await signIn("catalogue_reader", staffPassword),
      await signIn("shop_staff", readerPassword),
    ]).toEqual([passwordAuthenticationFailed, passwordAuthenticationFailed]);
  });

  it("should set neither password when one is missing", async () => {
    await expect(
      runSetRolePasswords({ CATALOGUE_READER_PASSWORD: readerPassword })
    ).rejects.toThrow("SHOP_STAFF_PASSWORD is not set");

    expect(await signIn("catalogue_reader", readerPassword)).toBe(
      passwordAuthenticationFailed
    );
  });
});
