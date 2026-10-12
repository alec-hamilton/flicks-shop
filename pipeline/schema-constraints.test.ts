import type { Client, DatabaseError } from "pg";
import { connectTestDatabase } from "./testing/testDatabase";

/**
 * Constraints of the clean schemas that span rows. The transform never breaks them, so they
 * are tried directly against the schema, each attempt in a transaction that is rolled back.
 */
describe("clean schema constraints", () => {
  let db: Client;

  beforeAll(async () => {
    db = await connectTestDatabase();
  });

  afterAll(async () => {
    await db.end();
  });

  /**
   * Runs statements on empty clean schemas, checks the deferred constraints as a commit would,
   * and rolls back. Returns the SQLSTATE the database refused them with, if any.
   */
  async function attempt(statements: string[]): Promise<string | null> {
    await db.query("begin");
    try {
      await db.query(
        "truncate public.title, public.language, public.category, shop.member cascade"
      );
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

  describe("a Title's Categories", () => {
    /** Title 1234 in Drama (DR), then War (WA). */
    const dramaThenWar = [
      "insert into public.title (title_number, name) values (1234, 'THE THIRD MAN')",
      `insert into public.category
         (code, description, shown_in_browse, staff_favourite, adult, placeholder)
       values ('DR', 'Drama', true, false, false, false), ('WA', 'War', true, false, false, false)`,
      `insert into public.title_category (title_number, category_code, position)
       values (1234, 'DR', 1), (1234, 'WA', 2)`,
    ];

    it("should allow a Title's Categories reordered within a transaction", async () => {
      expect(
        await attempt([
          ...dramaThenWar,
          "update public.title_category set position = 2 where category_code = 'DR'",
          "update public.title_category set position = 1 where category_code = 'WA'",
        ])
      ).toBeNull();
    });

    it("should refuse a Title with two Categories in the same place", async () => {
      expect(
        await attempt([
          ...dramaThenWar,
          "update public.title_category set position = 1 where category_code = 'WA'",
        ])
      ).toBe("23505");
    });
  });

  describe("a Member's Balance entries", () => {
    /** Holly Martins, whose legacy Balance of £12.50 owing carried over, then paid off. */
    const openedThenPaid = [
      `insert into shop.member (id, member_number, left_off_overdue_report)
       values (1042, 1042, false)`,
      `insert into shop.balance_entry (member_id, kind, amount_pence, occurred_at)
       values (1042, 'opening', -1250, '2026-10-01 17:04:12+00'),
              (1042, 'payment', 1250, '2026-10-20 11:00:00+00')`,
    ];

    it("should allow one opening entry among other entries", async () => {
      expect(await attempt(openedThenPaid)).toBeNull();
    });

    it("should refuse a second opening entry", async () => {
      expect(
        await attempt([
          ...openedThenPaid,
          `insert into shop.balance_entry (member_id, kind, amount_pence, occurred_at)
           values (1042, 'opening', -1250, '2026-10-21 09:00:00+00')`,
        ])
      ).toBe("23505");
    });
  });
});
