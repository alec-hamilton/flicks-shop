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
        `truncate public.title, public.format, public.copy_state, public.language,
                  public.category, public.country, shop.member cascade`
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

  /**
   * Adds Titles, by Title number and name, each made in Britain (GB), as every Title must be made
   * in a Country.
   */
  function titles(...named: [number, string][]): string[] {
    return [
      `insert into public.country (code, description) values ('GB', 'Britain')
       on conflict do nothing`,
      `insert into public.title (title_number, name)
       values ${named.map(([number, name]) => `(${number}, '${name}')`).join(", ")}`,
      `insert into public.title_country (title_number, country_code)
       values ${named.map(([number]) => `(${number}, 'GB')`).join(", ")}`,
    ];
  }

  describe("a Title's Languages", () => {
    /** Title 1234 with English (GB) as its main Language and French (FR) besides. */
    const englishAndFrench = [
      ...titles([1234, "THE THIRD MAN"]),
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

  /** Adds Categories by name. */
  function categories(...names: (string | null)[]): string {
    return `insert into public.category (description)
            values ${names.map((name) => `(${name === null ? "null" : `'${name}'`})`).join(", ")}`;
  }

  describe("Categories", () => {
    it("should allow Categories with different names", async () => {
      expect(await attempt([categories("Film noir", "Film", "Noir")])).toBeNull();
    });

    it.each([
      ["no name", [categories(null)], "23502"],
      ["a blank name", [categories("  ")], "23514"],
      ["another's name", [categories("Film noir", "Film noir")], "23505"],
      ["another's name in other case", [categories("Film noir", "FILM NOIR")], "23505"],
      [
        "another's name with other spacing",
        [categories("Film noir", " Film   noir ")],
        "23505",
      ],
      [
        "its name changed to another's",
        [
          categories("Film noir", "Drama"),
          "update public.category set description = 'film noir' where description = 'Drama'",
        ],
        "23505",
      ],
    ])("should refuse a Category with %s", async (_, statements, refused) => {
      expect(await attempt(statements)).toBe(refused);
    });
  });

  describe("a Title's Categories", () => {
    /** Title 1234 in Drama, then War. */
    const dramaThenWar = [
      ...titles([1234, "THE THIRD MAN"]),
      categories("Drama", "War"),
      `insert into public.title_category (title_number, category_id, position)
       select 1234, id, row_number() over (order by id) from public.category`,
    ];

    it("should allow a Title's Categories reordered within a transaction", async () => {
      expect(
        await attempt([
          ...dramaThenWar,
          "update public.title_category set position = 3 - position",
        ])
      ).toBeNull();
    });

    it("should refuse a Title with two Categories in the same place", async () => {
      expect(
        await attempt([...dramaThenWar, "update public.title_category set position = 1"])
      ).toBe("23505");
    });
  });

  describe("Featured Titles", () => {
    /** The Third Man (1234) featured first, then Brief Encounter (5678). */
    const thirdManThenBriefEncounter = [
      ...titles([1234, "THE THIRD MAN"], [5678, "BRIEF ENCOUNTER"]),
      "insert into public.featured_title (title_number, position) values (1234, 1), (5678, 2)",
    ];

    it("should allow Featured Titles reordered in one statement", async () => {
      expect(
        await attempt([
          ...thirdManThenBriefEncounter,
          "update public.featured_title set position = 3 - position",
        ])
      ).toBeNull();
    });

    it.each([
      ["two Featured Titles in the same place", "update public.featured_title set position = 1"],
      [
        "a Title featured twice",
        "insert into public.featured_title (title_number, position) values (1234, 3)",
      ],
    ])("should refuse %s", async (_, change) => {
      expect(await attempt([...thirdManThenBriefEncounter, change])).toBe("23505");
    });
  });

  describe("a Title's Countries", () => {
    /** Britain (GB), Austria (AT) and Italy (IT). */
    const countries = `insert into public.country (code, description)
                       values ('GB', 'Britain'), ('AT', 'Austria'), ('IT', 'Italy')`;
    /** Title 1234 made in Britain and Austria, and Title 5678 made in Italy. */
    const madeInBritainAndAustria = [
      countries,
      `insert into public.title (title_number, name)
       values (1234, 'THE THIRD MAN'), (5678, 'BRIEF ENCOUNTER')`,
      `insert into public.title_country (title_number, country_code)
       values (1234, 'GB'), (1234, 'AT'), (5678, 'IT')`,
    ];

    it.each([
      ["several Countries", []],
      ["one of its Countries removed", ["delete from public.title_country where country_code = 'AT'"]],
      [
        "its Countries replaced within a transaction",
        [
          "delete from public.title_country where title_number = 1234",
          "insert into public.title_country (title_number, country_code) values (1234, 'IT')",
        ],
      ],
      [
        "a Country changed",
        ["update public.title_country set country_code = 'GB' where title_number = 5678"],
      ],
    ])("should allow a Title with %s", async (_, change) => {
      expect(await attempt([...madeInBritainAndAustria, ...change])).toBeNull();
    });

    it("should allow removing a Title with its Countries", async () => {
      expect(
        await attempt([
          ...madeInBritainAndAustria,
          "delete from public.title_country where title_number = 5678",
          "delete from public.title where title_number = 5678",
        ])
      ).toBeNull();
    });

    it.each([
      [
        "added with no Country",
        ["insert into public.title (title_number, name) values (9012, 'ODD MAN OUT')"],
      ],
      ["its last Country removed", ["delete from public.title_country where title_number = 5678"]],
      [
        "its last Country moved to another Title",
        [
          "update public.title_country set title_number = 1234 where title_number = 5678",
        ],
      ],
    ])("should refuse a Title %s", async (_, change) => {
      expect(await attempt([...madeInBritainAndAustria, ...change])).toBe("23514");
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

    /** An entry of the given kind on Holly Martins's Balance, with the given note. */
    function entryNoted(kind: string, note: string | null): string {
      return `insert into shop.balance_entry (member_id, kind, amount_pence, occurred_at, note)
              values (1042, '${kind}', 200, '2026-10-20 11:00:00+00', ${
                note === null ? "null" : `'${note}'`
              })`;
    }

    it.each([
      ["an adjustment with a note", entryNoted("adjustment", "Goodwill credit. JB")],
      ["a payment with no note", entryNoted("payment", null)],
      ["a charge with no note", entryNoted("charge", null)],
    ])("should allow %s", async (_, statement) => {
      expect(await attempt([...openedThenPaid, statement])).toBeNull();
    });

    it.each([
      ["no note", entryNoted("adjustment", null)],
      ["an empty note", entryNoted("adjustment", "")],
      ["a note of only spaces", entryNoted("adjustment", "   ")],
    ])("should refuse an adjustment with %s", async (_, statement) => {
      expect(await attempt([...openedThenPaid, statement])).toBe("23514");
    });
  });

  /**
   * The Third Man (1234) and Brief Encounter (5678), each with a DVD Release (10 and 20) and an
   * in-stock Copy (1 and 2), and Holly Martins (1042).
   */
  const catalogue = [
    ...titles([1234, "THE THIRD MAN"], [5678, "BRIEF ENCOUNTER"]),
    "insert into public.format (code, description) values ('DVD', 'DVD')",
    `insert into public.release (id, title_number, format_code, loan_period_days)
     values (10, 1234, 'DVD', 7), (20, 5678, 'DVD', 7)`,
    "insert into public.copy_state (code, description) values ('in_stock', 'In stock')",
    `insert into public.copy
       (id, label, release_id, copy_state_code, for_rent, for_sale, hidden_from_public)
     overriding system value
     values (1, '1234-XA', 10, 'in_stock', true, false, false),
            (2, '5678-XA', 20, 'in_stock', true, false, false)`,
    `insert into shop.member (id, member_number, left_off_overdue_report)
     values (1042, 1042, false)`,
  ];

  describe("a Rental", () => {
    /** Holly Martins's Rental of Copy 1 of The Third Man for a week, with the given values. */
    function rental(values: Record<string, string | number | null>): string {
      const row: Record<string, string | number | null> = {
        id: 1,
        member_id: 1042,
        title_number: 1234,
        copy_id: 1,
        copy_label: null,
        out_at: "2026-10-01 14:30:00+01",
        due_at: "2026-10-08 00:00:00+01",
        returned_at: "2026-10-04 11:15:00+01",
        ending: "returned",
        rental_price_pence: 300,
        overdue_rate_pence: 100,
        provenance: "new",
        ...values,
      };
      const literal = (v: string | number | null) =>
        v === null ? "null" : typeof v === "number" ? String(v) : `'${v}'`;
      return `insert into shop.rental (${Object.keys(row).join(", ")})
              values (${Object.values(row).map(literal).join(", ")})`;
    }

    const out = { returned_at: null, ending: null };
    const neverReturned = { returned_at: null, ending: "never_returned" };
    /** Imported from the old system, of a Copy the catalogue no longer has. */
    const withoutCopy = {
      copy_id: null,
      copy_label: "1234-XZ",
      provenance: "legacy_2001_onwards",
    };

    it.each([
      ["returned", {}],
      ["Out", out],
      ["Never returned", neverReturned],
      ["returned at the moment it went out", { returned_at: "2026-10-01 14:30:00+01" }],
      ["due at the moment it went out", { due_at: "2026-10-01 14:30:00+01" }],
      ["with no due time", { due_at: null }],
      ["free, under Special terms of 0", { rental_price_pence: 0 }],
      ["imported from 2001 onwards with no Copy", withoutCopy],
      [
        "imported from before 2001 with no Copy, price or overdue rate",
        {
          ...withoutCopy,
          ...neverReturned,
          provenance: "legacy_pre_2001",
          rental_price_pence: null,
          overdue_rate_pence: null,
        },
      ],
    ])("should allow a Rental %s", async (_, values) => {
      expect(await attempt([...catalogue, rental(values)])).toBeNull();
    });

    it.each([
      ["new with no Copy", { copy_id: null }],
      ["Out with no Copy", { ...withoutCopy, ...out }],
      ["of a Title other than its Copy's", { title_number: 5678 }],
      [
        "imported of a Title other than its Copy's",
        { title_number: 5678, provenance: "legacy_2001_onwards" },
      ],
      ["due before it went out", { due_at: "2026-10-01 14:29:00+01" }],
      ["returned before it went out", { returned_at: "2026-09-30 18:00:00+01" }],
      ["returned with no returned time", { returned_at: null }],
      ["Out with a returned time", { ending: null }],
      ["Never returned with a returned time", { ending: "never_returned" }],
      ["with an unknown ending", { ending: "lost" }],
      ["of an unknown provenance", { provenance: "website" }],
      ["with no rental price", { rental_price_pence: null }],
      ["with no overdue rate", { overdue_rate_pence: null }],
    ])("should refuse a Rental %s", async (_, values) => {
      expect(await attempt([...catalogue, rental(values)])).toBe("23514");
    });

    it("should refuse a second Rental Out on one Copy, but not a second returned one", async () => {
      const first = rental({ id: 1, ...out });
      expect(
        await attempt([...catalogue, first, rental({ id: 2 }), rental({ id: 3, ...neverReturned })])
      ).toBeNull();
      expect(await attempt([...catalogue, first, rental({ id: 2, ...out })])).toBe("23505");
    });

    it("should refuse moving a Copy to another Title unless its Rentals move too", async () => {
      const moved = "update public.copy set release_id = 20 where id = 1";
      expect(await attempt([...catalogue, rental({}), moved])).toBe("23514");
      expect(
        await attempt([
          ...catalogue,
          rental({}),
          moved,
          "update shop.rental set title_number = 5678 where copy_id = 1",
        ])
      ).toBeNull();
    });

    it("should refuse giving a Release whose Copies have Rentals another Title", async () => {
      expect(
        await attempt([
          ...catalogue,
          rental({}),
          ...titles([9012, "ODD MAN OUT"]),
          "update public.release set title_number = 9012 where id = 10",
        ])
      ).toBe("23514");
    });
  });

  describe("a Balance entry for a Rental", () => {
    /** The catalogue, Holly Martins's Rental 1 of Copy 1 of The Third Man, and Anna Schmidt (2001). */
    const rented = [
      ...catalogue,
      `insert into shop.member (id, member_number, left_off_overdue_report)
       values (2001, 2001, false)`,
      `insert into shop.rental
         (id, member_id, title_number, copy_id, out_at, due_at, rental_price_pence,
          overdue_rate_pence, provenance)
       values (1, 1042, 1234, 1, '2026-10-01 14:30:00+01', '2026-10-08 14:30:00+01', 300, 100,
               'new')`,
    ];

    /**
     * A Balance entry of the given kind on the given Member's Balance, for the given Rental, with
     * a note, as an adjustment needs.
     */
    function entry(member: number, kind: string, rental: number | null): string {
      return `insert into shop.balance_entry
                (member_id, kind, amount_pence, occurred_at, rental_id, note)
              values (${member}, '${kind}', -300, '2026-10-01 14:30:00+01', ${rental},
                      'Agreed at the counter')`;
    }

    it.each([
      ["a charge for the Member's Rental", entry(1042, "charge", 1)],
      ["a charge for no Rental", entry(1042, "charge", null)],
      ["an opening entry for no Rental", entry(1042, "opening", null)],
      ["a payment for no Rental", entry(1042, "payment", null)],
      ["an adjustment for no Rental", entry(1042, "adjustment", null)],
    ])("should allow %s", async (_, statement) => {
      expect(await attempt([...rented, statement])).toBeNull();
    });

    it.each([
      ["a charge for another Member's Rental", entry(2001, "charge", 1), "23503"],
      ["a charge for a Rental that doesn't exist", entry(1042, "charge", 2), "23503"],
      ["an opening entry for a Rental", entry(1042, "opening", 1), "23514"],
      ["a payment for a Rental", entry(1042, "payment", 1), "23514"],
      ["an adjustment for a Rental", entry(1042, "adjustment", 1), "23514"],
    ])("should refuse %s", async (_, statement, refused) => {
      expect(await attempt([...rented, statement])).toBe(refused);
    });
  });

  describe("a note", () => {
    /** The catalogue, and Holly Martins's returned Rental 1 of Copy 1 of The Third Man. */
    const subjects = [
      ...catalogue,
      `insert into shop.rental
         (id, member_id, title_number, copy_id, out_at, returned_at, ending, rental_price_pence,
          overdue_rate_pence, provenance)
       values (1, 1042, 1234, 1, '2026-10-01 14:30:00+01', '2026-10-04 11:15:00+01', 'returned',
               300, 100, 'new')`,
    ];

    /** A note about the given Member, Rental and Copy, each null for none. */
    function note(member: number | null, rental: number | null, copy: number | null): string {
      return `insert into shop.note (member_id, rental_id, copy_id, text)
              values (${member}, ${rental}, ${copy}, 'Scratched, skips at 1:02:10')`;
    }

    it.each([
      ["a Member", 1042, null, null],
      ["a Rental", null, 1, null],
      ["a Copy", null, null, 1],
    ])("should allow a note about %s", async (_, member, rental, copy) => {
      expect(await attempt([...subjects, note(member, rental, copy)])).toBeNull();
    });

    it.each([
      ["nothing", null, null, null],
      ["a Member and their Rental", 1042, 1, null],
      ["a Rental and its Copy", null, 1, 1],
      ["a Member and a Copy", 1042, null, 1],
      ["a Member, a Rental and a Copy", 1042, 1, 1],
    ])("should refuse a note about %s", async (_, member, rental, copy) => {
      expect(await attempt([...subjects, note(member, rental, copy)])).toBe("23514");
    });
  });
});
