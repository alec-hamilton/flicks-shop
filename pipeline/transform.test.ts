import type { Client } from "pg";
import {
  legacyCertification,
  legacyCertifications,
  legacyTitle,
} from "./testing/fixtures";
import {
  connectTestDatabase,
  loadLegacyFixture,
  runTransform,
} from "./testing/testDatabase";

describe("transform", () => {
  let db: Client;

  beforeAll(async () => {
    db = await connectTestDatabase();
  });

  afterAll(async () => {
    await db.end();
  });

  async function titles() {
    const { rows } = await db.query(
      "select * from public.title order by title_number"
    );
    return rows;
  }

  async function rejects() {
    const { rows } = await db.query(
      "select source_table, source_key, reason from pipeline.rejected_row order by id"
    );
    return rows;
  }

  describe("Titles", () => {
    it("should keep each Title's number and carry its catalogue fields over", async () => {
      await loadLegacyFixture(db, {
        certification: legacyCertifications,
        title: [
          legacyTitle({
            titleid: 200512714,
            title1: "THE THIRD MAN",
            title2: "DER DRITTE MANN",
            titlealpha: "THIRD MAN, THE",
            description: "Holly Martins arrives in post-war Vienna.",
            keywords: "noir vienna",
            certificationid: "PG",
            yearmade: "1949-01-01 00:00:00",
            lastontv: "2005-12-26 23:15:00",
            rating: 5,
          }),
        ],
      });

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect(await titles()).toEqual([
        {
          title_number: 200512714,
          name: "THE THIRD MAN",
          second_title: "DER DRITTE MANN",
          sort_title: "THIRD MAN, THE",
          description: "Holly Martins arrives in post-war Vienna.",
          keywords: "noir vienna",
          certification_code: "PG",
          year_made: 1949,
          rating: 5,
          last_shown_on_tv: "2005-12-26 23:15:00",
        },
      ]);
    });

    it("should treat the legacy 1900 year as unknown", async () => {
      await loadLegacyFixture(db, {
        certification: legacyCertifications,
        title: [
          legacyTitle({ titleid: 1, yearmade: "1900-01-01 00:00:00" }),
          legacyTitle({ titleid: 2, yearmade: "1901-01-01 00:00:00" }),
        ],
      });

      await runTransform();

      expect((await titles()).map((t) => t.year_made)).toEqual([null, 1901]);
    });

    it("should treat rating 0 as unrated", async () => {
      await loadLegacyFixture(db, {
        certification: legacyCertifications,
        title: [
          legacyTitle({ titleid: 1, rating: 0 }),
          legacyTitle({ titleid: 2, rating: 1 }),
        ],
      });

      await runTransform();

      expect((await titles()).map((t) => t.rating)).toEqual([null, 1]);
    });

    it("should turn placeholder 0 and -1 values into none", async () => {
      await loadLegacyFixture(db, {
        certification: legacyCertifications,
        title: [
          legacyTitle({ titleid: 1, rating: -1, certificationid: "0" }),
          legacyTitle({ titleid: 2, certificationid: "-1" }),
          legacyTitle({ titleid: 3, certificationid: " " }),
        ],
      });

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect(
        (await titles()).map((t) => [
          t.title_number,
          t.rating,
          t.certification_code,
        ])
      ).toEqual([
        [1, null, null],
        [2, 5, null],
        [3, 5, null],
      ]);
    });

    it.each([
      [{ title1: null }, "Title has no name"],
      [{ title1: "  " }, "Title has no name"],
      [{ certificationid: "X" }, "Certification code is not a Certification"],
      [{ yearmade: "1066-01-01 00:00:00" }, "Year made is out of range"],
      [{ rating: 7 }, "Rating is outside 1 to 5"],
    ])("should reject a Title with %j: %s", async (row, reason) => {
      await loadLegacyFixture(db, {
        certification: legacyCertifications,
        title: [
          legacyTitle({ titleid: 1 }),
          legacyTitle({ titleid: 2, ...row }),
        ],
      });

      await runTransform();

      expect((await titles()).map((t) => t.title_number)).toEqual([1]);
      expect(await rejects()).toEqual([
        { source_table: "legacy.title", source_key: "2", reason },
      ]);
    });

    it("should reject a Title whose number is not positive", async () => {
      await loadLegacyFixture(db, {
        certification: legacyCertifications,
        title: [legacyTitle({ titleid: -3 })],
      });

      await runTransform();

      expect(await rejects()).toEqual([
        {
          source_table: "legacy.title",
          source_key: "-3",
          reason: "Title number is not positive",
        },
      ]);
    });

    it("should account for rejected Titles and still pass", async () => {
      await loadLegacyFixture(db, {
        certification: legacyCertifications,
        title: [
          legacyTitle({ titleid: 1 }),
          legacyTitle({ titleid: 2, title1: null }),
          legacyTitle({ titleid: 3, title1: null }),
          legacyTitle({ titleid: 4, rating: 9 }),
        ],
      });

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect(report.tables).toContainEqual({
        source: "legacy.title",
        target: "public.title",
        read: 4,
        written: 1,
        dropped: {},
        rejected: { "Rating is outside 1 to 5": 1, "Title has no name": 2 },
        difference: 0,
        balanced: true,
      });
    });
  });

  describe("Certifications", () => {
    async function certifications() {
      const { rows } = await db.query(
        "select * from public.certification order by code"
      );
      return rows;
    }

    it("should resolve codes differing only by case or trailing spaces to one Certification", async () => {
      await loadLegacyFixture(db, {
        certification: [
          legacyCertification("pg ", "pg (duplicate)"),
          legacyCertification("PG", "Parental guidance"),
          legacyCertification("Pg", "Pg (duplicate)"),
          legacyCertification("Uc"),
        ],
        title: [
          legacyTitle({ titleid: 1, certificationid: "pg" }),
          legacyTitle({ titleid: 2, certificationid: "PG  " }),
          legacyTitle({ titleid: 3, certificationid: "Uc" }),
        ],
      });

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect(await certifications()).toEqual([
        { code: "PG", description: "Parental guidance" },
        { code: "UC", description: "Uc" },
      ]);
      expect((await titles()).map((t) => t.certification_code)).toEqual([
        "PG",
        "PG",
        "UC",
      ]);
    });

    it("should count the duplicates it collapses as dropped by a named rule", async () => {
      await loadLegacyFixture(db, {
        certification: [legacyCertification("PG"), legacyCertification("pg ")],
        title: [],
      });

      const { report } = await runTransform();

      expect(report.tables).toContainEqual({
        source: "legacy.certification",
        target: "public.certification",
        read: 2,
        written: 1,
        dropped: {
          "Duplicate Certification code once trimmed and uppercased": 1,
        },
        rejected: {},
        difference: 0,
        balanced: true,
      });
    });

    it.each([" ", "0", "-1"])(
      "should reject a Certification with the blank or placeholder code %j",
      async (code) => {
        await loadLegacyFixture(db, {
          certification: [
            legacyCertification("PG"),
            legacyCertification(code, "None"),
          ],
          title: [],
        });

        await runTransform();

        expect(await certifications()).toEqual([
          { code: "PG", description: "PG" },
        ]);
        expect(await rejects()).toEqual([
          {
            source_table: "legacy.certification",
            source_key: code,
            reason: "Certification code is blank or a placeholder",
          },
        ]);
      }
    );
  });

  it("should give the same result when run twice", async () => {
    await loadLegacyFixture(db, {
      certification: [...legacyCertifications, legacyCertification("pg ")],
      title: [
        legacyTitle({ titleid: 1 }),
        legacyTitle({ titleid: 2, title1: null }),
        legacyTitle({ titleid: 3, certificationid: "uc" }),
      ],
    });

    function everythingOut() {
      const queries = [
        "select * from public.certification order by code",
        "select * from public.title order by title_number",
        "select * from pipeline.rejected_row order by id",
        "select * from pipeline.dropped_row order by id",
      ];
      return Promise.all(queries.map(async (q) => (await db.query(q)).rows));
    }

    const first = await runTransform();
    const firstOut = await everythingOut();
    const second = await runTransform();

    expect(await everythingOut()).toEqual(firstOut);
    expect([second.report.tables, second.report.checks]).toEqual([
      first.report.tables,
      first.report.checks,
    ]);
  });

  describe("reconciliation", () => {
    it("should fail the run when a legacy row is unaccounted for, naming the table and the difference", async () => {
      // The legacy primary key rules out a repeated Title number, so no rule handles one:
      // the second row is neither written, dropped nor rejected.
      await loadLegacyFixture(db, {
        certification: legacyCertifications,
        title: [
          legacyTitle({ titleid: 1, title1: "THE THIRD MAN" }),
          legacyTitle({ titleid: 1, title1: "THE THIRD MAN" }),
        ],
      });

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(1);
      expect(report.passed).toBe(false);
      expect(report.tables).toContainEqual(
        expect.objectContaining({
          source: "legacy.title",
          read: 2,
          written: 1,
          difference: 1,
          balanced: false,
        })
      );
      expect(summary).toMatch(
        /legacy\.title -> public\.title\n.*FAIL, 1 row unaccounted for/
      );
    });

    it("should check that no Title number differs from legacy", async () => {
      await loadLegacyFixture(db, {
        certification: legacyCertifications,
        title: [
          legacyTitle({ titleid: 7, title1: " THE THIRD  MAN" }),
          legacyTitle({ titleid: 9, title1: "BRIEF ENCOUNTER" }),
        ],
      });

      const { report, summary } = await runTransform();

      expect(report.checks).toContainEqual({
        name: "No Title number differs from legacy",
        passed: true,
        failures: 0,
        examples: [],
      });
      expect(summary).toContain("ok    No Title number differs from legacy");
    });

    it("should write the report as a readable summary and a machine-readable file", async () => {
      await loadLegacyFixture(db, {
        certification: legacyCertifications,
        title: [
          legacyTitle({ titleid: 1 }),
          legacyTitle({ titleid: 2, title1: null }),
        ],
      });

      const { files, report, summary } = await runTransform();

      expect(files.sort()).toEqual([
        "reconciliation.json",
        "reconciliation.txt",
      ]);
      expect(report.passed).toBe(true);
      expect(report.tables.map((t) => [t.source, t.read])).toEqual([
        ["legacy.certification", 4],
        ["legacy.title", 2],
      ]);
      expect(summary).toContain(
        [
          "  legacy.title -> public.title",
          "    read 2, written 1, dropped 0, rejected 1: ok",
          "    rejected 1: Title has no name",
        ].join("\n")
      );
    });
  });
});
