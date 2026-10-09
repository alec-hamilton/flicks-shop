import type { Client } from "pg";
import {
  legacyCertification,
  legacyCertifications,
  legacyFormat,
  legacyFormats,
  legacyRelease,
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

  async function releases() {
    const { rows } = await db.query("select * from public.release order by id");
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

  describe("Releases", () => {
    it("should carry each Release over with its Title, Format and rental terms", async () => {
      await loadLegacyFixture(db, {
        certification: legacyCertifications,
        title: [legacyTitle({ titleid: 200512714 })],
        format: legacyFormats,
        release: [
          legacyRelease({
            releaseid: 4021,
            titleid: 200512714,
            formatid: "DVD",
            rental: 3,
            overdue: 1,
            defaultrentalperiod: 7,
            runningtime: 104,
          }),
        ],
      });

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect(await releases()).toEqual([
        {
          id: 4021,
          title_number: 200512714,
          format_code: "DVD",
          rental_price_pence: 300,
          overdue_rate_pence: 100,
          loan_period_days: 7,
          running_time_minutes: 104,
        },
      ]);
    });

    it.each([
      [1.99000001, 199],
      [1.98999999, 199],
      [1.005, 101],
    ])(
      "should store the float price and overdue rate %d as %d pence",
      async (pounds, pence) => {
        await loadLegacyFixture(db, {
          certification: legacyCertifications,
          title: [legacyTitle({ titleid: 1 })],
          format: legacyFormats,
          release: [
            legacyRelease({
              releaseid: 1,
              titleid: 1,
              rental: pounds,
              overdue: pounds,
            }),
          ],
        });

        await runTransform();

        expect(
          (await releases()).map((r) => [
            r.rental_price_pence,
            r.overdue_rate_pence,
          ])
        ).toEqual([[pence, pence]]);
      }
    );

    it("should give a Release with no loan period the old system's 2 days", async () => {
      await loadLegacyFixture(db, {
        certification: legacyCertifications,
        title: [legacyTitle({ titleid: 1 })],
        format: legacyFormats,
        release: [
          legacyRelease({ releaseid: 1, titleid: 1, formatid: "DVD", defaultrentalperiod: null }),
          legacyRelease({ releaseid: 2, titleid: 1, formatid: "BR", defaultrentalperiod: 0 }),
          legacyRelease({ releaseid: 3, titleid: 1, formatid: "VHS", defaultrentalperiod: -1 }),
        ],
      });

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect((await releases()).map((r) => r.loan_period_days)).toEqual([2, 2, 2]);
    });

    it("should turn placeholder 0 and -1 values into none", async () => {
      await loadLegacyFixture(db, {
        certification: legacyCertifications,
        title: [legacyTitle({ titleid: 1 })],
        format: legacyFormats,
        release: [
          legacyRelease({
            releaseid: 1,
            titleid: 1,
            formatid: "DVD",
            rental: 0,
            overdue: -1,
            runningtime: 0,
          }),
          legacyRelease({
            releaseid: 2,
            titleid: 1,
            formatid: "BR",
            rental: -1,
            overdue: 0,
            runningtime: -1,
          }),
          legacyRelease({
            releaseid: 3,
            titleid: 1,
            formatid: "VHS",
            rental: null,
            overdue: null,
            runningtime: null,
          }),
        ],
      });

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect(
        (await releases()).map((r) => [
          r.rental_price_pence,
          r.overdue_rate_pence,
          r.running_time_minutes,
        ])
      ).toEqual([
        [null, null, null],
        [null, null, null],
        [null, null, null],
      ]);
    });

    it("should reject a Release whose Title is not in the catalogue", async () => {
      await loadLegacyFixture(db, {
        certification: legacyCertifications,
        title: [
          legacyTitle({ titleid: 1 }),
          legacyTitle({ titleid: 2, title1: null }),
        ],
        format: legacyFormats,
        release: [
          legacyRelease({ releaseid: 10, titleid: 1 }),
          legacyRelease({ releaseid: 11, titleid: 2 }),
          legacyRelease({ releaseid: 12, titleid: 999 }),
          legacyRelease({ releaseid: 13, titleid: 0 }),
        ],
      });

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect((await releases()).map((r) => r.id)).toEqual([10]);
      expect(
        (await rejects()).filter((r) => r.source_table === "legacy.release")
      ).toEqual(
        ["11", "12", "13"].map((source_key) => ({
          source_table: "legacy.release",
          source_key,
          reason: "Title number is not a Title",
        }))
      );
      expect(report.tables).toContainEqual(
        expect.objectContaining({
          source: "legacy.release",
          read: 4,
          written: 1,
          rejected: { "Title number is not a Title": 3 },
          balanced: true,
        })
      );
    });

    it.each([
      [{ formatid: null }, "Release has no Format"],
      [{ formatid: "-1" }, "Release has no Format"],
      [{ formatid: "XBX" }, "Format code is not a Format"],
      [{ rental: -2.5 }, "Rental price is not positive"],
      [{ rental: 0.001 }, "Rental price is not positive"],
      [{ overdue: -2 }, "Overdue rate is not positive"],
      [{ defaultrentalperiod: -7 }, "Loan period is not positive"],
      [{ runningtime: -90 }, "Running time is not positive"],
    ])("should reject a Release with %j: %s", async (row, reason) => {
      await loadLegacyFixture(db, {
        certification: legacyCertifications,
        title: [legacyTitle({ titleid: 1 })],
        format: legacyFormats,
        release: [
          legacyRelease({ releaseid: 1, titleid: 1, formatid: "DVD" }),
          legacyRelease({ releaseid: 2, titleid: 1, formatid: "BR", ...row }),
        ],
      });

      const { exitCode } = await runTransform();

      expect(exitCode).toBe(0);
      expect((await releases()).map((r) => r.id)).toEqual([1]);
      expect(await rejects()).toEqual([
        { source_table: "legacy.release", source_key: "2", reason },
      ]);
    });

    it("should collapse Releases of the same Title and Format into the lowest-numbered one", async () => {
      await loadLegacyFixture(db, {
        certification: legacyCertifications,
        title: [legacyTitle({ titleid: 1 }), legacyTitle({ titleid: 2 })],
        format: legacyFormats,
        release: [
          legacyRelease({ releaseid: 30, titleid: 1, formatid: "DVD" }),
          legacyRelease({ releaseid: 12, titleid: 1, formatid: "dvd " }),
          legacyRelease({ releaseid: 20, titleid: 1, formatid: "DVD" }),
          legacyRelease({ releaseid: 40, titleid: 1, formatid: "BR" }),
          legacyRelease({ releaseid: 5, titleid: 2, formatid: "DVD" }),
        ],
      });

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect(
        (await releases()).map((r) => [r.id, r.title_number, r.format_code])
      ).toEqual([
        [5, 2, "DVD"],
        [12, 1, "DVD"],
        [40, 1, "BR"],
      ]);
      expect(report.tables).toContainEqual({
        source: "legacy.release",
        target: "public.release",
        read: 5,
        written: 3,
        dropped: { "Duplicate Release of the same Title and Format": 2 },
        rejected: {},
        difference: 0,
        balanced: true,
      });
    });

    it("should fail the run with a report when a legacy ReleaseID repeats", async () => {
      // The legacy primary key rules out a repeated ReleaseID, so no rule handles one.
      await loadLegacyFixture(db, {
        certification: legacyCertifications,
        title: [legacyTitle({ titleid: 1 })],
        format: legacyFormats,
        release: [
          legacyRelease({ releaseid: 1, titleid: 1, formatid: "DVD" }),
          legacyRelease({ releaseid: 1, titleid: 1, formatid: "DVD" }),
        ],
      });

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(1);
      expect(report.tables).toContainEqual(
        expect.objectContaining({
          source: "legacy.release",
          read: 2,
          written: 1,
          difference: 1,
          balanced: false,
        })
      );
    });
  });

  describe("Formats", () => {
    async function formats() {
      const { rows } = await db.query(
        "select * from public.format order by code"
      );
      return rows;
    }

    it("should resolve codes differing only by case or trailing spaces to one Format", async () => {
      await loadLegacyFixture(db, {
        certification: legacyCertifications,
        title: [
          legacyTitle({ titleid: 1 }),
          legacyTitle({ titleid: 2 }),
          legacyTitle({ titleid: 3 }),
        ],
        format: [
          legacyFormat("dvd ", "dvd (duplicate)"),
          legacyFormat("DVD", "DVD Only"),
          legacyFormat("Br", "Blu-Ray"),
        ],
        release: [
          legacyRelease({ releaseid: 1, titleid: 1, formatid: "dvd" }),
          legacyRelease({ releaseid: 2, titleid: 2, formatid: "DVD  " }),
          legacyRelease({ releaseid: 3, titleid: 3, formatid: "br" }),
        ],
      });

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await formats()).toEqual([
        { code: "BR", description: "Blu-Ray" },
        { code: "DVD", description: "DVD Only" },
      ]);
      expect((await releases()).map((r) => r.format_code)).toEqual([
        "DVD",
        "DVD",
        "BR",
      ]);
      expect(report.tables).toContainEqual({
        source: "legacy.format",
        target: "public.format",
        read: 3,
        written: 2,
        dropped: { "Duplicate Format code once trimmed and uppercased": 1 },
        rejected: {},
        difference: 0,
        balanced: true,
      });
    });

    it("should drop a Format with no Releases under a named rule", async () => {
      await loadLegacyFixture(db, {
        certification: legacyCertifications,
        title: [legacyTitle({ titleid: 1 })],
        format: [
          legacyFormat("DVD", "DVD Only"),
          legacyFormat("ALL", "All Formats"),
          legacyFormat("LD", "Laserdisc"),
        ],
        release: [
          legacyRelease({ releaseid: 1, titleid: 1, formatid: "DVD" }),
          // Its Title isn't in the catalogue, so Laserdisc has no Release that is.
          legacyRelease({ releaseid: 2, titleid: 999, formatid: "LD" }),
        ],
      });

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await formats()).toEqual([{ code: "DVD", description: "DVD Only" }]);
      expect(report.tables).toContainEqual({
        source: "legacy.format",
        target: "public.format",
        read: 3,
        written: 1,
        dropped: { "Format has no Releases": 2 },
        rejected: {},
        difference: 0,
        balanced: true,
      });
      expect(summary).toContain("    dropped 2: Format has no Releases");
    });

    it.each([" ", "0", "-1"])(
      "should reject a Format with the blank or placeholder code %j",
      async (code) => {
        await loadLegacyFixture(db, {
          certification: legacyCertifications,
          title: [legacyTitle({ titleid: 1 })],
          format: [legacyFormat("DVD"), legacyFormat(code, "None")],
          release: [legacyRelease({ releaseid: 1, titleid: 1 })],
        });

        const { exitCode } = await runTransform();

        expect(exitCode).toBe(0);
        expect(await formats()).toEqual([{ code: "DVD", description: "DVD" }]);
        expect(await rejects()).toEqual([
          {
            source_table: "legacy.format",
            source_key: code,
            reason: "Format code is blank or a placeholder",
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
      format: [...legacyFormats, legacyFormat("dvd ")],
      release: [
        legacyRelease({ releaseid: 1, titleid: 1, formatid: "DVD" }),
        legacyRelease({ releaseid: 2, titleid: 1, formatid: "dvd" }),
        legacyRelease({ releaseid: 3, titleid: 2, formatid: "DVD" }),
        legacyRelease({ releaseid: 4, titleid: 3, formatid: "BR" }),
      ],
    });

    function everythingOut() {
      const queries = [
        "select * from public.certification order by code",
        "select * from public.title order by title_number",
        "select * from public.format order by code",
        "select * from public.release order by id",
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
        ["legacy.format", 0],
        ["legacy.release", 0],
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
