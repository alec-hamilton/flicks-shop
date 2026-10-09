import type { Client } from "pg";
import type { StagingRow } from "./staging";
import {
  legacyCertification,
  legacyCertifications,
  legacyFormat,
  legacyFormats,
  legacyItem,
  legacyLocation,
  legacyLocations,
  legacyRelease,
  legacyStatuses,
  legacyTitle,
} from "./testing/fixtures";
import {
  connectTestDatabase,
  loadLegacyFixture,
  runTransform,
  type LegacyFixture,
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

  /** Titles 1234 and 5678 with a DVD Release each (10 and 20), and the given Copies. */
  function withCopies(
    item: StagingRow[],
    fixture: LegacyFixture = {}
  ): LegacyFixture {
    return {
      certification: legacyCertifications,
      title: [
        legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
        legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
      ],
      format: legacyFormats,
      release: [
        legacyRelease({ releaseid: 10, titleid: 1234 }),
        legacyRelease({ releaseid: 20, titleid: 5678 }),
      ],
      location: legacyLocations,
      status: legacyStatuses,
      item,
      ...fixture,
    };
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

  describe("Copies", () => {
    /** Each Copy with the Title it is reached through, by its Release. */
    async function copies() {
      const { rows } = await db.query(
        `select c.*, r.title_number
           from public.copy c
           join public.release r on r.id = c.release_id
          order by c.label`
      );
      return rows;
    }

    it("should carry each Copy over with its Release and its fields", async () => {
      await loadLegacyFixture(
        db,
        withCopies([
          legacyItem({
            itemid: "1234-XA",
            releaseid: 10,
            boughtdate: "2005-09-15 00:00:00",
            boughtprice: 12.99,
            forsale: true,
            forrent: false,
            timecode: false,
            invoice: "INV-0042",
            screenratio: 2.35,
          }),
        ])
      );

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect(await copies()).toEqual([
        {
          id: expect.any(Number),
          label: "1234-XA",
          release_id: 10,
          copy_state_code: "in_stock",
          location_code: "MA",
          bought_date: "2005-09-15",
          bought_price_pence: 1299,
          supplier_invoice_reference: "INV-0042",
          screen_ratio: "2.35",
          for_rent: false,
          for_sale: true,
          hidden_from_public: false,
          title_number: 1234,
        },
      ]);
    });

    it("should keep a Copy label exactly, only trimmed and uppercased", async () => {
      await loadLegacyFixture(
        db,
        withCopies([
          legacyItem({ itemid: " 1234-xa ", releaseid: 10 }),
          legacyItem({ itemid: "1234-Xb\t", releaseid: 10 }),
          legacyItem({ itemid: "1234 xc", releaseid: 10 }),
        ])
      );

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect((await copies()).map((c) => c.label)).toEqual([
        "1234 XC",
        "1234-XA",
        "1234-XB",
      ]);
    });

    it("should give each Copy the Copy state and Location its legacy codes call for", async () => {
      // [legacy location, home and status codes] -> [Copy state, Location]
      const cases: [string, string, string, string, string | null][] = [
        // Each location code as where the Copy is now, with a home code that isn't a place.
        ["MA", "XX", "OK", "in_stock", "MA"],
        ["IL", "XX", "OK", "in_stock", "IL"],
        ["DT", "XX", "OK", "in_stock", "DT"],
        ["CA", "XX", "OK", "in_stock", "CA"],
        ["TO", "XX", "OK", "in_stock", "TO"],
        ["BS", "XX", "OK", "in_stock", "BS"],
        ["HI", "XX", "OK", "in_stock", null],
        ["BO", "XX", "OK", "in_stock", null],
        ["RD", "XX", "OK", "in_stock", null],
        ["GB", "XX", "OK", "in_stock", null],
        ["SL", "XX", "OK", "in_stock", null],
        ["XX", "XX", "OK", "in_stock", null],
        ["AR", "XX", "OK", "damaged", null],
        ["DA", "XX", "OK", "damaged", null],
        ["TB", "XX", "OK", "damaged", null],
        ["MI", "XX", "OK", "missing", null],
        ["ST", "XX", "OK", "stolen", null],
        ["DE", "XX", "OK", "retired", null],
        // Each location code as the home code of a Copy now in Dead Title storage.
        ["DT", "MA", "OK", "in_stock", "MA"],
        ["DT", "IL", "OK", "in_stock", "IL"],
        ["DT", "DT", "OK", "in_stock", "DT"],
        ["DT", "CA", "OK", "in_stock", "CA"],
        ["DT", "TO", "OK", "in_stock", "TO"],
        ["DT", "BS", "OK", "in_stock", "BS"],
        ["DT", "HI", "OK", "in_stock", "DT"],
        ["DT", "BO", "OK", "in_stock", "DT"],
        ["DT", "RD", "OK", "in_stock", "DT"],
        ["DT", "GB", "OK", "in_stock", "DT"],
        ["DT", "SL", "OK", "in_stock", "DT"],
        ["DT", "AR", "OK", "in_stock", "DT"],
        ["DT", "DA", "OK", "in_stock", "DT"],
        ["DT", "TB", "OK", "in_stock", "DT"],
        ["DT", "MI", "OK", "in_stock", "DT"],
        ["DT", "ST", "OK", "in_stock", "DT"],
        ["DT", "DE", "OK", "retired", "DT"],
        // Each status code, in the main store.
        ["MA", "MA", "OK", "in_stock", "MA"],
        ["MA", "MA", "CK", "in_stock", "MA"],
        ["MA", "MA", "RE", "damaged", "MA"],
        ["MA", "MA", "RO", "damaged", "MA"],
        ["MA", "MA", "RP", "in_stock", "MA"],
        ["MA", "MA", "SL", "in_stock", "MA"],
        ["MA", "MA", "DA", "damaged", "MA"],
        ["MA", "MA", "XX", "in_stock", "MA"],
        // The first matching rule wins.
        ["MI", "DE", "DA", "retired", null],
        ["MI", "MA", "DA", "missing", "MA"],
        ["ST", "MA", "RE", "stolen", "MA"],
        // Codes are trimmed and uppercased first.
        ["mi ", "MA", "OK", "missing", "MA"],
        ["MA", " de", "OK", "retired", "MA"],
        ["MA", "MA", "ro", "damaged", "MA"],
        ["hi", " Il", "OK", "in_stock", "IL"],
      ];
      const label = (i: number) => `1234-${String(i).padStart(2, "0")}`;
      await loadLegacyFixture(
        db,
        withCopies(
          cases.map(([locationid, homeid, statusid], i) =>
            legacyItem({
              itemid: label(i),
              releaseid: 10,
              locationid,
              homeid,
              statusid,
            })
          )
        )
      );

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      const byLabel = new Map((await copies()).map((c) => [c.label, c]));
      expect(
        cases.map(([location, home, status], i) => {
          const copy = byLabel.get(label(i));
          return [location, home, status, copy?.copy_state_code, copy?.location_code];
        })
      ).toEqual(cases);
    });

    it("should reject the Copies of a rejected Release", async () => {
      await loadLegacyFixture(
        db,
        withCopies(
          [
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            legacyItem({ itemid: "0-XA", releaseid: 30, locationid: "DE" }),
            legacyItem({ itemid: "0-XB", releaseid: 30, locationid: "DE" }),
          ],
          {
            release: [
              legacyRelease({ releaseid: 10, titleid: 1234 }),
              legacyRelease({ releaseid: 30, titleid: 0 }),
            ],
          }
        )
      );

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect((await copies()).map((c) => c.label)).toEqual(["1234-XA"]);
      expect(
        (await rejects()).filter((r) => r.source_table === "legacy.item")
      ).toEqual(
        ["0-XA", "0-XB"].map((source_key) => ({
          source_table: "legacy.item",
          source_key,
          reason: "Release was rejected",
        }))
      );
      expect(report.tables).toContainEqual({
        source: "legacy.item",
        target: "public.copy",
        read: 3,
        written: 1,
        dropped: {},
        rejected: { "Release was rejected": 2 },
        difference: 0,
        balanced: true,
      });
    });

    it("should move the Copies of a collapsed duplicate Release onto the kept Release", async () => {
      await loadLegacyFixture(
        db,
        withCopies(
          [
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            legacyItem({ itemid: "1234-XB", releaseid: 11 }),
            legacyItem({ itemid: "1234-XC", releaseid: 12 }),
          ],
          {
            release: [
              legacyRelease({ releaseid: 10, titleid: 1234, formatid: "DVD" }),
              legacyRelease({ releaseid: 11, titleid: 1234, formatid: "dvd " }),
              legacyRelease({ releaseid: 12, titleid: 1234, formatid: "BR" }),
            ],
          }
        )
      );

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect(
        (await copies()).map((c) => [c.label, c.release_id, c.title_number])
      ).toEqual([
        ["1234-XA", 10, 1234],
        ["1234-XB", 10, 1234],
        ["1234-XC", 12, 1234],
      ]);
    });

    it.each([
      [{ itemid: " " }, "Copy has no label", " "],
      [{ itemid: null }, "Copy has no label", null],
      [{ releaseid: 0 }, "Copy has no Release", "1234-XB"],
      [{ releaseid: null }, "Copy has no Release", "1234-XB"],
      [{ releaseid: 999 }, "Release ID is not a Release", "1234-XB"],
      [{ boughtprice: -2.5 }, "Bought price is not positive", "1234-XB"],
      [{ boughtprice: 0.001 }, "Bought price is not positive", "1234-XB"],
      [{ screenratio: -1.85 }, "Screen ratio is not positive", "1234-XB"],
    ])("should reject a Copy with %j: %s", async (row: StagingRow, reason, sourceKey) => {
      await loadLegacyFixture(
        db,
        withCopies([
          legacyItem({ itemid: "1234-XA", releaseid: 10 }),
          // Retired, so rejecting it fails no hard check.
          legacyItem({
            itemid: "1234-XB",
            releaseid: 10,
            locationid: "DE",
            ...row,
          }),
        ])
      );

      const { exitCode } = await runTransform();

      expect(exitCode).toBe(0);
      expect((await copies()).map((c) => c.label)).toEqual(["1234-XA"]);
      expect(await rejects()).toEqual([
        { source_table: "legacy.item", source_key: sourceKey, reason },
      ]);
    });

    it("should turn placeholder 0 and -1 values into none", async () => {
      await loadLegacyFixture(
        db,
        withCopies([
          legacyItem({ itemid: "1234-XA", releaseid: 10, boughtprice: 0, screenratio: 0 }),
          legacyItem({ itemid: "1234-XB", releaseid: 10, boughtprice: -1, screenratio: -1 }),
          legacyItem({ itemid: "1234-XC", releaseid: 10, boughtprice: null, screenratio: null }),
        ])
      );

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect(
        (await copies()).map((c) => [c.bought_price_pence, c.screen_ratio])
      ).toEqual([
        [null, null],
        [null, null],
        [null, null],
      ]);
    });

    it("should treat an unset flag as off, as the old system does", async () => {
      await loadLegacyFixture(
        db,
        withCopies([
          legacyItem({
            itemid: "1234-XA",
            releaseid: 10,
            forrent: null,
            forsale: null,
            timecode: null,
          }),
        ])
      );

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect(
        (await copies()).map((c) => [c.for_rent, c.for_sale, c.hidden_from_public])
      ).toEqual([[false, false, false]]);
    });

    it("should reject one of two Copy labels differing only by case, and list it in the report", async () => {
      await loadLegacyFixture(
        db,
        withCopies([
          // Retired, so rejecting either fails no hard check.
          legacyItem({ itemid: "1234-xa", releaseid: 10, locationid: "DE" }),
          legacyItem({ itemid: "1234-XA", releaseid: 10, locationid: "DE" }),
        ])
      );

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(0);
      expect((await copies()).map((c) => c.label)).toEqual(["1234-XA"]);
      expect(await rejects()).toEqual([
        {
          source_table: "legacy.item",
          source_key: "1234-xa",
          reason: "Duplicate Copy label once trimmed and uppercased",
        },
      ]);
      expect(report.copyLabelCollisions).toEqual([
        { label: "1234-XA", kept: "1234-XA", rejected: "1234-xa" },
      ]);
      expect(summary).toContain(
        [
          "Copy labels colliding once trimmed and uppercased",
          '  1234-XA: kept "1234-XA", rejected "1234-xa"',
        ].join("\n")
      );
    });

    it("should keep the in-stock Copy of those whose labels collide", async () => {
      await loadLegacyFixture(
        db,
        withCopies([
          legacyItem({ itemid: "1234-XA", releaseid: 10, locationid: "DE" }),
          legacyItem({ itemid: " 1234-xa", releaseid: 10, locationid: "MI" }),
          legacyItem({ itemid: "1234-Xa", releaseid: 10, locationid: "MA" }),
        ])
      );

      const { exitCode, report } = await runTransform();

      // The missing Copy is still lost, which fails the run.
      expect(exitCode).toBe(1);
      expect(
        (await copies()).map((c) => [c.label, c.copy_state_code])
      ).toEqual([["1234-XA", "in_stock"]]);
      expect(report.copyLabelCollisions).toEqual([
        { label: "1234-XA", kept: "1234-Xa", rejected: " 1234-xa" },
        { label: "1234-XA", kept: "1234-Xa", rejected: "1234-XA" },
      ]);
    });

    it.each(["HI", "BO", "RD", "GB"])(
      "should never make the temporary drawer %s a Location, using the Copy's home code instead",
      async (drawer) => {
        await loadLegacyFixture(
          db,
          withCopies([
            legacyItem({ itemid: "1234-XA", releaseid: 10, locationid: drawer, homeid: "IL" }),
          ])
        );

        await runTransform();

        expect((await copies()).map((c) => c.location_code)).toEqual(["IL"]);
      }
    );

    it("should keep a Copy legacy marks Deleted (DE) as Retired, with its Copy label unchanged", async () => {
      await loadLegacyFixture(
        db,
        withCopies([
          legacyItem({ itemid: "1234-XA", releaseid: 10, locationid: "DE", homeid: "DE" }),
          legacyItem({ itemid: "1234-XB", releaseid: 10, locationid: "MA", homeid: "DE" }),
        ])
      );

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect(
        (await copies()).map((c) => [c.label, c.copy_state_code, c.title_number])
      ).toEqual([
        ["1234-XA", "retired", 1234],
        ["1234-XB", "retired", 1234],
      ]);
    });

    it("should keep a relabelled Copy under its Release's Title, whatever its label says", async () => {
      await loadLegacyFixture(
        db,
        withCopies([legacyItem({ itemid: "1234-XA", releaseid: 20 })])
      );

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect(
        (await copies()).map((c) => [c.label, c.release_id, c.title_number])
      ).toEqual([["1234-XA", 20, 5678]]);
    });

    it("should hide a Copy from the public when legacy marks it with Timecode", async () => {
      await loadLegacyFixture(
        db,
        withCopies([
          legacyItem({ itemid: "1234-XA", releaseid: 10, timecode: true }),
          legacyItem({ itemid: "1234-XB", releaseid: 10, timecode: false }),
        ])
      );

      await runTransform();

      expect(
        (await copies()).map((c) => [c.label, c.hidden_from_public])
      ).toEqual([
        ["1234-XA", true],
        ["1234-XB", false],
      ]);
    });

    it.each([
      [1.99000001, 199],
      [1.98999999, 199],
      [12.995, 1300],
    ])(
      "should store the float bought price %d as %d pence",
      async (pounds, pence) => {
        await loadLegacyFixture(
          db,
          withCopies([
            legacyItem({ itemid: "1234-XA", releaseid: 10, boughtprice: pounds }),
          ])
        );

        await runTransform();

        expect((await copies()).map((c) => c.bought_price_pence)).toEqual([pence]);
      }
    );
  });

  describe("Locations and Copy states", () => {
    async function locations() {
      const { rows } = await db.query(
        "select * from public.location order by code"
      );
      return rows;
    }

    it("should keep only the places a Copy lives as Locations, dropping the other codes by a named rule", async () => {
      await loadLegacyFixture(db, { location: legacyLocations });

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await locations()).toEqual([
        { code: "BS", description: "Friendly Records" },
        { code: "CA", description: "Ex-Rental Cabinet" },
        { code: "DT", description: "Dead Title storage" },
        { code: "IL", description: "Internal Lockup" },
        { code: "MA", description: "Main Store" },
        { code: "TO", description: "Lazy Dog" },
      ]);
      expect(report.tables).toContainEqual({
        source: "legacy.location",
        target: "public.location",
        read: 18,
        written: 6,
        dropped: { "Location code is not a place": 12 },
        rejected: {},
        difference: 0,
        balanced: true,
      });
      expect(summary).toContain("    dropped 12: Location code is not a place");
    });

    it("should resolve codes differing only by case or trailing spaces to one Location", async () => {
      await loadLegacyFixture(db, {
        location: [
          legacyLocation("ma ", "ma (duplicate)"),
          legacyLocation("MA", "Main Store"),
          legacyLocation("Il"),
        ],
      });

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await locations()).toEqual([
        { code: "IL", description: "Il" },
        { code: "MA", description: "Main Store" },
      ]);
      expect(report.tables).toContainEqual(
        expect.objectContaining({
          source: "legacy.location",
          dropped: { "Duplicate Location code once trimmed and uppercased": 1 },
          balanced: true,
        })
      );
    });

    it.each([" ", "0", "-1"])(
      "should reject a Location with the blank or placeholder code %j",
      async (code) => {
        await loadLegacyFixture(db, {
          location: [legacyLocation("MA"), legacyLocation(code, "None")],
        });

        const { exitCode } = await runTransform();

        expect(exitCode).toBe(0);
        expect(await locations()).toEqual([{ code: "MA", description: "MA" }]);
        expect(await rejects()).toEqual([
          {
            source_table: "legacy.location",
            source_key: code,
            reason: "Location code is blank or a placeholder",
          },
        ]);
      }
    );

    it("should have the five Copy states, and account for the legacy status codes they replace", async () => {
      await loadLegacyFixture(db, { status: legacyStatuses });

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(0);
      expect(
        (await db.query("select * from public.copy_state order by code")).rows
      ).toEqual([
        { code: "damaged", description: "Damaged" },
        { code: "in_stock", description: "In stock" },
        { code: "missing", description: "Missing" },
        { code: "retired", description: "Retired" },
        { code: "stolen", description: "Stolen" },
      ]);
      expect(report.tables).toContainEqual({
        source: "legacy.status",
        target: null,
        read: 8,
        written: 0,
        dropped: { "Status codes are mapped onto Copy states": 8 },
        rejected: {},
        difference: 0,
        balanced: true,
      });
      expect(summary).toContain(
        [
          "  legacy.status -> no clean table",
          "    read 8, written 0, dropped 8, rejected 0: ok",
        ].join("\n")
      );
    });
  });

  describe("Public visibility", () => {
    /** Each Title's public visibility and latest bought date, read as the anon role. */
    async function visibility() {
      await db.query("begin");
      try {
        await db.query("set local role anon");
        const { rows } = await db.query(
          "select * from public.title_visibility order by title_number"
        );
        return rows;
      } finally {
        await db.query("rollback");
      }
    }

    async function publiclyVisibleTitles() {
      return (await visibility())
        .filter((v) => v.publicly_visible)
        .map((v) => v.title_number);
    }

    it("should make a Title with one in-stock Copy that isn't hidden publicly visible", async () => {
      await loadLegacyFixture(
        db,
        withCopies([legacyItem({ itemid: "1234-XA", releaseid: 10 })])
      );

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect(await publiclyVisibleTitles()).toEqual([1234]);
    });

    it("should not make a Title publicly visible when its Copies are all Retired, damaged, missing or stolen", async () => {
      await loadLegacyFixture(
        db,
        withCopies([
          legacyItem({ itemid: "1234-XA", releaseid: 10, locationid: "DE" }),
          legacyItem({ itemid: "1234-XB", releaseid: 10, locationid: "DA" }),
          legacyItem({ itemid: "1234-XC", releaseid: 10, locationid: "MI" }),
          legacyItem({ itemid: "1234-XD", releaseid: 10, locationid: "ST" }),
          legacyItem({ itemid: "5678-XA", releaseid: 20 }),
        ])
      );

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect(await publiclyVisibleTitles()).toEqual([5678]);
    });

    it("should not make a Title publicly visible when its only in-stock Copies are hidden", async () => {
      await loadLegacyFixture(
        db,
        withCopies([
          legacyItem({ itemid: "1234-XA", releaseid: 10, timecode: true }),
          legacyItem({ itemid: "1234-XB", releaseid: 10, timecode: true }),
          legacyItem({ itemid: "1234-XC", releaseid: 10, locationid: "DE" }),
          legacyItem({ itemid: "5678-XA", releaseid: 20, timecode: true }),
          legacyItem({ itemid: "5678-XB", releaseid: 20 }),
        ])
      );

      await runTransform();

      expect(await publiclyVisibleTitles()).toEqual([5678]);
    });

    it("should follow a change to a Copy in the clean catalogue without another transform", async () => {
      await loadLegacyFixture(
        db,
        withCopies([
          legacyItem({ itemid: "1234-XA", releaseid: 10 }),
          legacyItem({ itemid: "5678-XA", releaseid: 20, timecode: true }),
        ])
      );
      await runTransform();

      // As the shop will once the catalogue is live.
      await db.query(
        "update public.copy set copy_state_code = 'damaged' where label = '1234-XA'"
      );
      await db.query(
        "update public.copy set hidden_from_public = false where label = '5678-XA'"
      );

      expect(await publiclyVisibleTitles()).toEqual([5678]);
    });

    it("should give each Title the latest bought date of the Copies that make it publicly visible", async () => {
      await loadLegacyFixture(
        db,
        withCopies([
          legacyItem({ itemid: "1234-XA", releaseid: 10, boughtdate: "2005-09-15 00:00:00" }),
          legacyItem({ itemid: "1234-XB", releaseid: 10, boughtdate: "2026-08-01 00:00:00" }),
          legacyItem({ itemid: "1234-XC", releaseid: 10, boughtdate: null }),
          // Newer, but neither can be rented from the public catalogue.
          legacyItem({ itemid: "1234-XD", releaseid: 10, boughtdate: "2026-09-30 00:00:00", locationid: "DE" }),
          legacyItem({ itemid: "1234-XE", releaseid: 10, boughtdate: "2026-10-01 00:00:00", timecode: true }),
          legacyItem({ itemid: "5678-XA", releaseid: 20, boughtdate: "2026-09-01 00:00:00", statusid: "DA" }),
        ])
      );

      await runTransform();

      expect(
        (await visibility()).map((v) => [v.title_number, v.latest_bought_date])
      ).toEqual([
        [1234, "2026-08-01"],
        [5678, null],
      ]);
    });

    it("should not make a Title with no Copies publicly visible", async () => {
      await loadLegacyFixture(db, withCopies([]));

      await runTransform();

      expect(await visibility()).toEqual([
        expect.objectContaining({ title_number: 1234, publicly_visible: false }),
        expect.objectContaining({ title_number: 5678, publicly_visible: false }),
      ]);
    });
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
      location: [...legacyLocations, legacyLocation("ma ")],
      status: legacyStatuses,
      item: [
        legacyItem({ itemid: "1-XA", releaseid: 1 }),
        legacyItem({ itemid: "1-XB", releaseid: 2, locationid: "HI" }),
        legacyItem({ itemid: "1-xb", releaseid: 1, locationid: "DE" }),
        legacyItem({ itemid: "2-XA", releaseid: 3, locationid: "DE" }),
        legacyItem({ itemid: "3-XA", releaseid: 4, statusid: "DA" }),
      ],
    });

    function everythingOut() {
      const queries = [
        "select * from public.certification order by code",
        "select * from public.title order by title_number",
        "select * from public.format order by code",
        "select * from public.release order by id",
        "select * from public.location order by code",
        "select * from public.copy_state order by code",
        "select * from public.copy order by id",
        "select * from pipeline.rejected_row order by id",
        "select * from pipeline.dropped_row order by id",
      ];
      return Promise.all(queries.map(async (q) => (await db.query(q)).rows));
    }

    const first = await runTransform();
    const firstOut = await everythingOut();
    const second = await runTransform();

    expect(await everythingOut()).toEqual(firstOut);
    expect(first.report.copyLabelCollisions).toHaveLength(1);
    expect([
      second.report.tables,
      second.report.checks,
      second.report.copyLabelCollisions,
    ]).toEqual([
      first.report.tables,
      first.report.checks,
      first.report.copyLabelCollisions,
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

    describe("Copy checks", () => {
      const present =
        "Every legacy Copy that isn't Retired is present with the same Copy label, under the same Title";
      const inStock = "No in-stock Copy is rejected";
      const counts =
        "Copy counts per Copy state equal the counts the mapping predicts from the legacy codes";

      /** Release 10 of Title 1234, Release 30 of Title 0 (not a Title), and the Copies. */
      function withRejectedRelease(item: StagingRow[]): LegacyFixture {
        return withCopies(item, {
          release: [
            legacyRelease({ releaseid: 10, titleid: 1234 }),
            legacyRelease({ releaseid: 30, titleid: 0 }),
          ],
        });
      }

      it("should pass when every Copy that isn't Retired comes through in its Copy state", async () => {
        await loadLegacyFixture(
          db,
          withRejectedRelease([
            legacyItem({ itemid: "1234-XA", releaseid: 10, locationid: "MA" }),
            legacyItem({ itemid: "1234-XB", releaseid: 10, locationid: "DA" }),
            legacyItem({ itemid: "1234-XC", releaseid: 10, locationid: "MI" }),
            legacyItem({ itemid: "1234-XD", releaseid: 10, locationid: "ST" }),
            legacyItem({ itemid: "1234-XE", releaseid: 10, locationid: "DE" }),
            // A Retired Copy may be rejected without failing a check.
            legacyItem({ itemid: "0-XA", releaseid: 30, locationid: "DE" }),
          ])
        );

        const { exitCode, report, summary } = await runTransform();

        expect(exitCode).toBe(0);
        for (const name of [present, inStock, counts]) {
          expect(report.checks).toContainEqual({
            name,
            passed: true,
            failures: 0,
            examples: [],
          });
          expect(summary).toContain(`ok    ${name}`);
        }
      });

      it("should fail the run when a Copy that isn't Retired is missing from the catalogue", async () => {
        await loadLegacyFixture(
          db,
          withRejectedRelease([
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            legacyItem({ itemid: "0-XA", releaseid: 30, locationid: "MI" }),
          ])
        );

        const { exitCode, report } = await runTransform();

        expect(exitCode).toBe(1);
        expect(report.checks).toContainEqual({
          name: present,
          passed: false,
          failures: 1,
          examples: ["0-XA"],
        });
        expect(report.checks).toContainEqual(
          expect.objectContaining({ name: inStock, passed: true })
        );
        expect(report.checks).toContainEqual({
          name: counts,
          passed: false,
          failures: 1,
          examples: ["missing: 1 predicted, 0 in the catalogue"],
        });
      });

      it("should fail the run when an in-stock Copy is rejected", async () => {
        await loadLegacyFixture(
          db,
          withRejectedRelease([
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            legacyItem({ itemid: "0-XA", releaseid: 30, locationid: "MA" }),
            legacyItem({ itemid: "0-XB", releaseid: 30, locationid: "DE" }),
          ])
        );

        const { exitCode, report, summary } = await runTransform();

        expect(exitCode).toBe(1);
        expect(report.checks).toContainEqual({
          name: inStock,
          passed: false,
          failures: 1,
          examples: ["0-XA"],
        });
        expect(summary).toContain(`FAIL  ${inStock}: 1 failing, e.g. 0-XA`);
      });
    });

    describe("visibility check", () => {
      const visible =
        "Every Title that has an in-stock Copy is present and publicly visible, unless its in-stock Copies are hidden";

      it("should fail the run when a Title with an in-stock Copy that isn't hidden isn't publicly visible", async () => {
        await loadLegacyFixture(
          db,
          withCopies(
            [
              legacyItem({ itemid: "1234-XA", releaseid: 10 }),
              legacyItem({ itemid: "5678-XA", releaseid: 20 }),
            ],
            {
              // 1234's only Release is rejected, and 5678 itself.
              title: [
                legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
                legacyTitle({ titleid: 5678, title1: null }),
              ],
              release: [
                legacyRelease({ releaseid: 10, titleid: 1234, formatid: "XBX" }),
                legacyRelease({ releaseid: 20, titleid: 5678 }),
              ],
            }
          )
        );

        const { exitCode, report, summary } = await runTransform();

        expect(exitCode).toBe(1);
        expect(report.checks).toContainEqual({
          name: visible,
          passed: false,
          failures: 2,
          examples: ["1234", "5678"],
        });
        expect(summary).toContain(`FAIL  ${visible}: 2 failing, e.g. 1234, 5678`);
      });

      it("should pass for a Title whose in-stock Copies are all hidden, or that has none in stock", async () => {
        await loadLegacyFixture(
          db,
          withCopies([
            legacyItem({ itemid: "1234-XA", releaseid: 10, timecode: true }),
            legacyItem({ itemid: "1234-XB", releaseid: 10, timecode: true }),
            legacyItem({ itemid: "5678-XA", releaseid: 20, locationid: "DE" }),
            legacyItem({ itemid: "5678-XB", releaseid: 20, statusid: "DA" }),
            legacyItem({ itemid: "5678-XC", releaseid: 20, locationid: "MI" }),
            legacyItem({ itemid: "5678-XD", releaseid: 20, locationid: "ST" }),
          ])
        );

        const { exitCode, report, summary } = await runTransform();

        expect(exitCode).toBe(0);
        expect(report.checks).toContainEqual({
          name: visible,
          passed: true,
          failures: 0,
          examples: [],
        });
        expect(summary).toContain(`ok    ${visible}`);
      });
    });

    it("should report how many Titles are publicly visible", async () => {
      await loadLegacyFixture(
        db,
        withCopies([
          legacyItem({ itemid: "1234-XA", releaseid: 10 }),
          legacyItem({ itemid: "5678-XA", releaseid: 20, timecode: true }),
        ])
      );

      const { report, summary } = await runTransform();

      expect(report.publiclyVisibleTitles).toBe(1);
      expect(summary).toContain(
        ["Public catalogue", "  1 Title publicly visible"].join("\n")
      );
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
        ["legacy.location", 0],
        ["legacy.status", 0],
        ["legacy.item", 0],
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
