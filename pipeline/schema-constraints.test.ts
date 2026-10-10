import type { Client, DatabaseError } from "pg";
import { connectTestDatabase } from "./testing/testDatabase";

/**
 * Constraints of the clean catalogue that span rows. The transform never breaks them, so they
 * are tried directly against the schema, each attempt in a transaction that is rolled back.
 */
describe("catalogue constraints", () => {
  let db: Client;

  beforeAll(async () => {
    db = await connectTestDatabase();
  });

  afterAll(async () => {
    await db.end();
  });

  /**
   * Runs statements on an empty catalogue, checks the deferred constraints as a commit would,
   * and rolls back. Returns the SQLSTATE the database refused them with, if any.
   */
  async function attempt(statements: string[]): Promise<string | null> {
    await db.query("begin");
    try {
      await db.query("truncate public.title, public.language cascade");
      for (const sql of statements) {
        await db.query(sql);
      }
      await db.query("set constraints all immediate");
      return null;
    } catch (error) {
      return (error as DatabaseError).code ?? "unknown";
    } finally {
      await db.query("rollback");
    }
  }

  describe("a Title's Languages", () => {
    /** Title 1234 with English (GB) as its main Language and French (FR) besides. */
    const englishAndFrench = [
      "insert into public.title (title_number, name) values (1234, 'THE THIRD MAN')",
      "insert into public.language (code, description) values ('GB', 'English'), ('FR', 'French')",
      `insert into public.title_language (title_number, language_code, is_main)
       values (1234, 'GB', true), (1234, 'FR', false)`,
    ];

    it.each([
      ["one main Language and others", [], null],
      ["no Languages at all", ["delete from public.title_language"], null],
      [
        "its main Language changed within a transaction",
        [
          "update public.title_language set is_main = false where language_code = 'GB'",
          "update public.title_language set is_main = true where language_code = 'FR'",
        ],
        null,
      ],
    ])("should allow a Title with %s", async (_, change, refused) => {
      expect(await attempt([...englishAndFrench, ...change])).toBe(refused);
    });

    it.each([
      [
        "two main Languages",
        ["update public.title_language set is_main = true"],
        "23505",
      ],
      [
        "Languages but no main one",
        ["update public.title_language set is_main = false where language_code = 'GB'"],
        "23514",
      ],
      [
        "its main Language removed",
        ["delete from public.title_language where language_code = 'GB'"],
        "23514",
      ],
    ])("should refuse a Title with %s", async (_, change, refused) => {
      expect(await attempt([...englishAndFrench, ...change])).toBe(refused);
    });
  });
});
