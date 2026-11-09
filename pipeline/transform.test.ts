import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Client } from "pg";
import { formatCsv, parseCsv } from "./csv";
import { main } from "./main";
import { reconcile } from "./reconciliation";
import { recordAsOf, type StagingRow } from "./staging";
import {
  legacyCategories,
  legacyCategory,
  legacyCertification,
  legacyCertifications,
  legacyCountries,
  legacyCountry,
  legacyFormat,
  legacyFormats,
  legacyItem,
  legacyItemAudit,
  legacyLanguage,
  legacyLanguages,
  legacyMember,
  legacyMemberRent,
  legacyMemberRental,
  legacyMovie,
  legacyNationality,
  legacyNote,
  legacyPerson,
  legacyRelease,
  legacyRent,
  legacyRental,
  legacyRole,
  legacyRoles,
  legacySpoken,
  legacyStatuses,
  legacyTitle,
  legacyTitleCategory,
  legacyTitlePerson,
  websiteFeatured,
  websiteLanguage,
  websiteNews,
  websiteTitle,
} from "./testing/fixtures";
import {
  connectTestDatabase,
  loadStagingFixture,
  runTransform,
  testDatabaseUrl,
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

  /**
   * The rows of a staging table keyed by integers that the transform dropped or rejected, as
   * [key, rule or reason].
   */
  async function leftOut(
    sourceTable: string,
    bookkeepingTable: "dropped_row" | "rejected_row"
  ) {
    const column = bookkeepingTable === "dropped_row" ? "rule" : "reason";
    const { rows } = await db.query(
      `select source_key, ${column} as why from pipeline.${bookkeepingTable}
        where source_table = $1 order by source_key::integer`,
      [sourceTable]
    );
    return rows.map((r) => [r.source_key, r.why]);
  }

  /** Out for days, not years, as of every fixture's as-of time: a current loan. */
  const outRecently = { outdate: "2026-09-28 16:20:00", duedate: "2026-10-05 00:00:00" };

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
      status: legacyStatuses,
      item,
      ...fixture,
    };
  }

  describe("Titles", () => {
    it("should keep each Title's number and carry its catalogue fields over", async () => {
      await loadStagingFixture(db, {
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
          alternative_title: "DER DRITTE MANN",
          sort_title: "THIRD MAN, THE",
          description: "Holly Martins arrives in post-war Vienna.",
          alternative_spellings: "noir vienna",
          certification_code: "PG",
          year_made: 1949,
          rating: 5,
          last_shown_on_tv: "2005-12-26 23:15:00",
          all_time_rental_count: 0,
          tmdb_poster_path: null,
          tmdb_media_type: null,
          tmdb_id: null,
          // Only a Title Staff add in the admin says when.
          added_at: null,
          // Filled once by its migration, as the pipeline is deleted at the end of November 2026
          // (ADR-0016).
          running_time_minutes: null,
        },
      ]);
    });

    it("should treat the legacy 1900 year as unknown", async () => {
      await loadStagingFixture(db, {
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
      await loadStagingFixture(db, {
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
      await loadStagingFixture(db, {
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
      [{ certificationid: "X" }, "Certification code is not a Certification"],
      [{ yearmade: "1066-01-01 00:00:00" }, "Year made is out of range"],
      [{ rating: 7 }, "Rating is outside 1 to 5"],
    ])("should reject a Title with %j: %s", async (row, reason) => {
      await loadStagingFixture(db, {
        certification: legacyCertifications,
        title: [
          legacyTitle({ titleid: 1 }),
          legacyTitle({ titleid: 2, ...row }),
        ],
      });

      await runTransform();

      expect((await titles()).map((t) => t.title_number)).toEqual([1]);
      expect(await leftOut("legacy.title", "rejected_row")).toEqual([["2", reason]]);
    });

    it("should reject a Title whose number is not positive", async () => {
      await loadStagingFixture(db, {
        certification: legacyCertifications,
        title: [legacyTitle({ titleid: -3 })],
      });

      await runTransform();

      expect(await leftOut("legacy.title", "rejected_row")).toEqual([
        ["-3", "Title number is not positive"],
      ]);
    });

    it("should account for rejected Titles and still pass", async () => {
      await loadStagingFixture(db, {
        certification: legacyCertifications,
        title: [
          legacyTitle({ titleid: 1 }),
          legacyTitle({ titleid: 2, yearmade: "1066-01-01 00:00:00" }),
          legacyTitle({ titleid: 3, yearmade: "1067-01-01 00:00:00" }),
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
        rejected: { "Rating is outside 1 to 5": 1, "Year made is out of range": 2 },
        difference: 0,
        balanced: true,
      });
    });
  });

  describe("Possible duplicate Titles", () => {
    const duplicateList = "review-lists/staff/possible-duplicate-titles.csv";

    /**
     * The Third Man twice in 1949 (1234 and 1235) and once in 1950 (1236), Brief Encounter twice
     * with no year made (5678 and 5679) and once in 1945 (5680), and Titles that aren't in the
     * catalogue with the same name and year as others.
     */
    function withSameNamesAndYears(): LegacyFixture {
      return withCopies(
        [
          legacyItem({ itemid: "1234-XA", releaseid: 10 }),
          legacyItem({ itemid: "1234-XB", releaseid: 10, locationid: "DE" }),
          legacyItem({ itemid: "1235-XA", releaseid: 11, locationid: "DE" }),
        ],
        {
          title: [
            legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
            legacyTitle({ titleid: 1235, title1: " the third  man", title2: "DER DRITTE MANN" }),
            legacyTitle({ titleid: 1236, title1: "THE THIRD MAN", yearmade: "1950-01-01 00:00:00" }),
            // Rejected.
            legacyTitle({ titleid: 1237, title1: "THE THIRD MAN", rating: 9 }),
            legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER", yearmade: "1900-01-01 00:00:00" }),
            legacyTitle({ titleid: 5679, title1: "Brief Encounter", yearmade: null }),
            legacyTitle({ titleid: 5680, title1: "BRIEF ENCOUNTER", yearmade: "1945-01-01 00:00:00" }),
            // Junk with no Copies, so dropped.
            legacyTitle({ titleid: 8, title1: null }),
            legacyTitle({ titleid: 9, title1: " " }),
          ],
          release: [
            legacyRelease({ releaseid: 10, titleid: 1234 }),
            legacyRelease({ releaseid: 11, titleid: 1235, formatid: "VHS" }),
            legacyRelease({ releaseid: 12, titleid: 1235, formatid: "br " }),
            legacyRelease({ releaseid: 20, titleid: 5678 }),
          ],
        }
      );
    }

    it("should list Titles with the same name, ignoring case and spacing, and year made for Dave or staff, keeping them both by default", async () => {
      await loadStagingFixture(db, withSameNamesAndYears());

      const { exitCode, report, summary, reviewLists } = await runTransform();

      expect(exitCode).toBe(0);
      expect((await titles()).map((t) => t.title_number)).toEqual([
        1234, 1235, 1236, 5678, 5679, 5680,
      ]);
      expect(reviewLists[duplicateList]).toEqual(
        [
          "﻿Title number,Name,Alternative title,Year made,Same name and year as,Formats,Copies not Retired,Default,Decision",
          "5678,BRIEF ENCOUNTER,,,5679,DVD,0,Keep both,",
          "5679,Brief Encounter,,,5678,,0,Keep both,",
          "1234,THE THIRD MAN,,1949,1235,DVD,1,Keep both,",
          '1235,the third  man,DER DRITTE MANN,1949,1234,"BR, VHS",0,Keep both,',
          "",
        ].join("\n")
      );
      expect(report.reviewLists).toContainEqual({
        file: duplicateList,
        title: "Possible duplicate Titles",
        audience: "staff",
        rows: 4,
      });
      expect(summary).toContain(`  ${duplicateList}: 4 rows, for Dave or staff`);
    });

    const decisions = "possible-duplicate-titles.csv";

    async function titleMerges() {
      const { rows } = await db.query(
        "select * from public.title_merge order by old_title_number"
      );
      return rows;
    }

    /** Each Copy, as [Copy label, Release ID, Title number]. */
    async function copyTitles() {
      const { rows } = await db.query(
        `select c.label, c.release_id, r.title_number
           from public.copy c join public.release r on r.id = c.release_id
          order by c.label`
      );
      return rows.map((r) => [r.label, r.release_id, r.title_number]);
    }

    /**
     * The Third Man twice in 1949: 1234 with DVD Release 10, and 1235 with VHS Release 11 and DVD
     * Release 12. Brief Encounter (5678) with DVD Release 20. Copies of each Release.
     */
    function withDuplicate(fixture: LegacyFixture = {}): LegacyFixture {
      return withCopies(
        [
          legacyItem({ itemid: "1234-XA", releaseid: 10 }),
          legacyItem({ itemid: "1235-xa ", releaseid: 11 }),
          legacyItem({ itemid: "1235-XB", releaseid: 12, locationid: "MI" }),
          legacyItem({ itemid: "1235-XC", releaseid: 12, locationid: "DE" }),
          legacyItem({ itemid: "5678-XA", releaseid: 20 }),
        ],
        {
          title: [
            legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
            legacyTitle({ titleid: 1235, title1: "THE THIRD MAN" }),
            legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
          ],
          release: [
            legacyRelease({ releaseid: 10, titleid: 1234 }),
            legacyRelease({ releaseid: 11, titleid: 1235, formatid: "VHS" }),
            legacyRelease({ releaseid: 12, titleid: 1235, formatid: "DVD" }),
            legacyRelease({ releaseid: 20, titleid: 5678 }),
          ],
          ...fixture,
        }
      );
    }

    it("should merge a Title into the one a saved decision says it duplicates, on every later run, recording the merge", async () => {
      await loadStagingFixture(db, withDuplicate());
      const listed = await runTransform();
      const filledIn = listed.reviewLists[duplicateList]
        .replace(/^(1235,.*,Keep both,)$/m, "$1 1234 ")
        .concat("1234,,,,,,,keep  both\n");

      for (const later of [1, 2]) {
        const run = await runTransform({ [decisions]: filledIn });

        expect([later, run.exitCode]).toEqual([later, 0]);
        expect(run.report.invalidOverrides).toEqual([]);
        expect(run.report.checks.filter((c) => !c.passed)).toEqual([]);
        expect((await titles()).map((t) => t.title_number)).toEqual([1234, 5678]);
        expect(await titleMerges()).toEqual([
          { old_title_number: 1235, surviving_title_number: 1234 },
        ]);
        expect((await releases()).map((r) => [r.id, r.title_number, r.format_code])).toEqual([
          [10, 1234, "DVD"],
          [11, 1234, "VHS"],
          [20, 5678, "DVD"],
        ]);
        // Copy labels unchanged.
        expect((await copyTitles()).map(([label, , title]) => [label, title])).toEqual([
          ["1234-XA", 1234],
          ["1235-XA", 1234],
          ["1235-XB", 1234],
          ["1235-XC", 1234],
          ["5678-XA", 5678],
        ]);
        expect(run.report.tables).toContainEqual({
          source: "legacy.title",
          target: "public.title",
          read: 3,
          written: 2,
          dropped: { "Duplicate Title merged by a reviewer": 1 },
          rejected: {},
          difference: 0,
          balanced: true,
        });
        // Still listed, kept apart by default.
        expect(run.reviewLists[duplicateList]).toEqual(listed.reviewLists[duplicateList]);
      }
    });

    it("should move a merged Title's Copies onto the surviving Title's Release of the same Format, dropping its own by a named rule", async () => {
      await loadStagingFixture(
        db,
        withDuplicate({
          release: [
            legacyRelease({ releaseid: 5, titleid: 1235, formatid: "DVD", rental: 2.5 }),
            legacyRelease({ releaseid: 10, titleid: 1234 }),
            legacyRelease({ releaseid: 11, titleid: 1235, formatid: "VHS" }),
            legacyRelease({ releaseid: 12, titleid: 1235, formatid: "dvd " }),
            legacyRelease({ releaseid: 13, titleid: 1234, formatid: "DVD" }),
            legacyRelease({ releaseid: 20, titleid: 5678 }),
          ],
          item: [
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            legacyItem({ itemid: "1234-XB", releaseid: 13 }),
            legacyItem({ itemid: "1235-XA", releaseid: 11 }),
            legacyItem({ itemid: "1235-XB", releaseid: 5, locationid: "MI" }),
            legacyItem({ itemid: "1235-XC", releaseid: 12, locationid: "DE" }),
            legacyItem({ itemid: "5678-XA", releaseid: 20 }),
          ],
        })
      );

      const { exitCode, report } = await runTransform({
        [decisions]: "Title number,Decision\n1235,1234\n",
      });

      expect(exitCode).toBe(0);
      expect(
        (await releases()).map((r) => [r.id, r.title_number, r.format_code, r.rental_price_pence])
      ).toEqual([
        [10, 1234, "DVD", 300],
        [11, 1234, "VHS", 300],
        [20, 5678, "DVD", 300],
      ]);
      expect(await copyTitles()).toEqual([
        ["1234-XA", 10, 1234],
        ["1234-XB", 10, 1234],
        ["1235-XA", 11, 1234],
        ["1235-XB", 10, 1234],
        ["1235-XC", 10, 1234],
        ["5678-XA", 20, 5678],
      ]);
      expect(report.tables).toContainEqual({
        source: "legacy.release",
        target: "public.release",
        read: 6,
        written: 3,
        dropped: {
          "Duplicate Release of the same Title and Format": 1,
          "Release of a merged Title in a Format the surviving Title has": 2,
        },
        rejected: {},
        difference: 0,
        balanced: true,
      });
    });

    it("should give the surviving Title the merged Title's credits, Categories, Countries and Languages once each, keeping its own main Language", async () => {
      await loadStagingFixture(
        db,
        withDuplicate({
          title: [
            legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
            legacyTitle({ titleid: 1235, title1: "THE THIRD MAN" }),
            legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
            legacyTitle({ titleid: 5679, title1: "BRIEF ENCOUNTER" }),
          ],
          release: [
            legacyRelease({ releaseid: 10, titleid: 1234 }),
            legacyRelease({ releaseid: 11, titleid: 1235, formatid: "VHS" }),
            legacyRelease({ releaseid: 12, titleid: 1235, formatid: "DVD" }),
            legacyRelease({ releaseid: 20, titleid: 5678 }),
            legacyRelease({ releaseid: 21, titleid: 5679, formatid: "VHS" }),
          ],
          role: legacyRoles,
          person: [
            legacyPerson(101, "ORSON", "WELLES"),
            legacyPerson(102, "CAROL", "REED"),
            legacyPerson(103, "TREVOR", "HOWARD"),
          ],
          titleperson: [
            legacyTitlePerson(1, 1234, 102, 1, 1),
            legacyTitlePerson(2, 1234, 101, 2, 2, "Harry Lime"),
            legacyTitlePerson(3, 1235, 102, 1, 1),
            legacyTitlePerson(4, 1235, 103, 2, 3, "Major Calloway"),
          ],
          category: legacyCategories,
          titlecategory: [
            legacyTitleCategory(1, 1234, "DR", 1),
            legacyTitleCategory(2, 1234, "WA", 2),
            legacyTitleCategory(3, 1235, "AA", 1),
            legacyTitleCategory(4, 1235, "dr", 2),
          ],
          country: legacyCountries,
          nationality: [
            legacyNationality(1, 1234, "GB"),
            legacyNationality(2, 1235, "gb"),
            legacyNationality(3, 1235, "US"),
            legacyNationality(4, 5679, "GB"),
          ],
          language: legacyLanguages,
          // 1234's one Release marks English as main, and 1235's two mark French. 5678 has none.
          spoken: [
            legacySpoken(1, 10, "GB"),
            legacySpoken(2, 11, "FR"),
            legacySpoken(3, 12, "FR"),
            legacySpoken(4, 12, "GB", false),
            legacySpoken(5, 21, "ES"),
            legacySpoken(6, 21, "JA", false),
          ],
        })
      );

      const { exitCode, report, reviewLists } = await runTransform({
        [decisions]: "Title number,Decision\n1235,1234\n5679,5678\n",
      });

      expect(exitCode).toBe(0);
      expect((await titles()).map((t) => t.title_number)).toEqual([1234, 5678]);
      const { rows: credits } = await db.query(
        "select * from public.credit order by title_number, person_id, role_id"
      );
      expect(credits).toEqual([
        { title_number: 1234, person_id: 101, role_id: 2, billing_order: 2, character_name: "Harry Lime", from_tmdb: false },
        { title_number: 1234, person_id: 102, role_id: 1, billing_order: 1, character_name: null, from_tmdb: false },
        { title_number: 1234, person_id: 103, role_id: 2, billing_order: 3, character_name: "Major Calloway", from_tmdb: false },
      ]);
      // The credits the merge brings together are listed as duplicates.
      expect(
        parseCsv(reviewLists["review-lists/staff/duplicate-credits.csv"])
          .slice(1)
          .map(([title, , person, , role, , group, chosen]) => [title, person, role, group, chosen])
      ).toEqual([["1234", "102", "1", "1 (billed 1); 3 (billed 1)", "1"]]);
      const { rows: categories } = await db.query(
        `select t.title_number, c.description, t.position
           from public.title_category t
           join public.category c on c.id = t.category_id
          order by t.title_number, t.position`
      );
      // Its own Categories first, in its own order.
      expect(categories).toEqual([
        { title_number: 1234, description: "Drama", position: 1 },
        { title_number: 1234, description: "War", position: 2 },
        { title_number: 1234, description: "Action/Adventure", position: 3 },
      ]);
      const { rows: countries } = await db.query(
        "select * from public.title_country order by title_number, country_code"
      );
      expect(countries).toEqual([
        { title_number: 1234, country_code: "GB" },
        { title_number: 1234, country_code: "US" },
        // A Title with no Countries of its own takes those of the Title merged into it.
        { title_number: 5678, country_code: "GB" },
      ]);
      const { rows: languages } = await db.query(
        "select * from public.title_language order by title_number, language_code"
      );
      expect(languages).toEqual([
        { title_number: 1234, language_code: "FR", is_main: false, from_tmdb: false },
        { title_number: 1234, language_code: "GB", is_main: true, from_tmdb: false },
        // A Title with no Languages of its own takes those of the Title merged into it.
        { title_number: 5678, language_code: "ES", is_main: true, from_tmdb: false },
        { title_number: 5678, language_code: "JA", is_main: false, from_tmdb: false },
      ]);
      expect(reviewLists["review-lists/developer/language-disagreements.csv"].split("\n")).toHaveLength(2);
      expect(report.tables).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            source: "legacy.titleperson",
            written: 3,
            dropped: { "Duplicate credit of the same Title, person and Role": 1 },
            rejected: {},
          }),
          expect.objectContaining({
            source: "legacy.titlecategory",
            written: 3,
            dropped: { "Duplicate Category of the same Title": 1 },
            rejected: {},
          }),
          expect.objectContaining({
            source: "legacy.nationality",
            written: 3,
            dropped: { "Duplicate Country of the same Title": 1 },
            rejected: {},
          }),
          expect.objectContaining({
            source: "legacy.spoken",
            written: 4,
            dropped: { "Duplicate Language of the same Title": 2 },
            rejected: {},
          }),
        ])
      );
    });

    it("should count the merged Title's Rentals toward the surviving Title, however they are attributed", async () => {
      await loadStagingFixture(
        db,
        withDuplicate({
          // 1235-XZ is a hard-deleted Copy of 1235.
          itemaudit: [legacyItemAudit("1235-XZ")],
          rental: [
            legacyRental("1234-XA"),
            legacyRental("1235-XA"),
            legacyRental("1235-xb "),
            legacyRental("1235-XZ"),
            legacyRental("5678-XA"),
          ],
          rent: [legacyRent("1234"), legacyRent("1235"), legacyRent(" 1235")],
        })
      );

      const { exitCode, report } = await runTransform({
        [decisions]: "Title number,Decision\n1235,1234\n",
      });

      expect(exitCode).toBe(0);
      expect((await titles()).map((t) => [t.title_number, t.all_time_rental_count])).toEqual([
        [1234, 7],
        [5678, 1],
      ]);
      expect(report.popularity).toEqual({
        attributed: 8,
        attributedBy: {
          "Pre-2001 Rental, by its Title number": 3,
          "Rental of a hard-deleted Copy, by its label's Title number": 1,
          "Rental of an existing Copy, through its Release": 4,
        },
        titlesRented: 2,
        unattributable: 0,
      });
    });

    /**
     * The Third Man three times in 1949: 1234 and 1235 as above, and 1236 with Blu-ray Release 13.
     * Also 1237, rejected, and the junk-looking "tc" (5163), which has a Copy.
     */
    function withTriplicate(): LegacyFixture {
      const fixture = withDuplicate();
      return {
        ...fixture,
        title: [
          ...fixture.title,
          legacyTitle({ titleid: 1236, title1: "THE THIRD MAN" }),
          legacyTitle({ titleid: 1237, title1: "THE THIRD MAN", rating: 9 }),
          legacyTitle({ titleid: 5163, title1: "tc" }),
        ],
        release: [
          ...fixture.release,
          legacyRelease({ releaseid: 13, titleid: 1236, formatid: "BR" }),
          legacyRelease({ releaseid: 30, titleid: 5163 }),
        ],
        item: [
          ...fixture.item,
          legacyItem({ itemid: "1236-XA", releaseid: 13 }),
          legacyItem({ itemid: "5163-XA", releaseid: 30 }),
        ],
      };
    }

    const junkNames = { "junk-title-names.csv": "Name\ntc\n" };

    it("should merge each Title in a chain of merges into the last one", async () => {
      await loadStagingFixture(db, withTriplicate());

      const { exitCode, report } = await runTransform({
        ...junkNames,
        [decisions]: "Title number,Decision\n1236,1235\n1235,1234\n",
      });

      expect(exitCode).toBe(0);
      expect(report.checks.filter((c) => !c.passed)).toEqual([]);
      expect((await titles()).map((t) => t.title_number)).toEqual([1234, 5163, 5678]);
      expect(await titleMerges()).toEqual([
        { old_title_number: 1235, surviving_title_number: 1234 },
        { old_title_number: 1236, surviving_title_number: 1234 },
      ]);
      expect((await copyTitles()).map(([label, , title]) => [label, title])).toEqual([
        ["1234-XA", 1234],
        ["1235-XA", 1234],
        ["1235-XB", 1234],
        ["1235-XC", 1234],
        ["1236-XA", 1234],
        ["5163-XA", 5163],
        ["5678-XA", 5678],
      ]);
    });

    it("should merge a junk-looking Title with Copies, taking it off the junk-looking list", async () => {
      await loadStagingFixture(db, withTriplicate());

      const { exitCode, reviewLists } = await runTransform({
        ...junkNames,
        [decisions]: "Title number,Decision\n5163,5678\n",
      });

      expect(exitCode).toBe(0);
      expect((await titles()).map((t) => t.title_number)).toEqual([1234, 1235, 1236, 5678]);
      expect(await titleMerges()).toEqual([
        { old_title_number: 5163, surviving_title_number: 5678 },
      ]);
      expect(
        reviewLists["review-lists/staff/junk-looking-titles-with-copies.csv"].split("\n")
      ).toHaveLength(2);
    });

    it.each([
      [
        "naming a Title that isn't in the catalogue",
        "Title number,Decision\n999,1234\n1237,1234\n998,Keep both\n",
        [
          { row: 2, problem: "Title 999 is not in the catalogue" },
          { row: 3, problem: "Title 1237 is not in the catalogue" },
          { row: 4, problem: "Title 998 is not in the catalogue" },
        ],
      ],
      [
        "merging a Title into one that isn't in the catalogue",
        "Title number,Decision\n1235,999\n1236,1237\n",
        [
          { row: 2, problem: "Title 999 is not in the catalogue" },
          { row: 3, problem: "Title 1237 is not in the catalogue" },
        ],
      ],
      [
        "merging a Title into one that looks like junk",
        "Title number,Decision\n1235,5163\n",
        [{ row: 2, problem: "Title 5163 looks like junk, so no Title can be merged into it" }],
      ],
      [
        "merging a Title into itself",
        "Title number,Decision\n1235,1235\n",
        [{ row: 2, problem: "Title 1235 can't duplicate itself" }],
      ],
      [
        "merging two Titles into each other",
        "Title number,Decision\n1235,1234\n1234,1235\n",
        [
          { row: 2, problem: "Title 1235 is merged in a circle: 1235 into 1234 into 1235" },
          { row: 3, problem: "Title 1234 is merged in a circle: 1234 into 1235 into 1234" },
        ],
      ],
      [
        "merging Titles round a longer circle",
        "Title number,Decision\n1234,1235\n1235,1236\n1236,1234\n",
        [
          { row: 2, problem: "Title 1234 is merged in a circle: 1234 into 1235 into 1236 into 1234" },
          { row: 3, problem: "Title 1235 is merged in a circle: 1235 into 1236 into 1234 into 1235" },
          { row: 4, problem: "Title 1236 is merged in a circle: 1236 into 1234 into 1235 into 1236" },
        ],
      ],
      [
        "with a decision that isn't Keep both or a Title number",
        "Title number,Decision\n1235,The Third Man\n",
        [{ row: 2, problem: 'Decision "The Third Man" is not Keep both or a Title number' }],
      ],
      [
        "with contradictory rows",
        "Title number,Decision\n1235,1234\n1235,keep both\n",
        [
          { row: 2, problem: "Contradicts row 3" },
          { row: 3, problem: "Contradicts row 2" },
        ],
      ],
      [
        "with no Title number column",
        "Name,Decision\nTHE THIRD MAN,1234\n",
        [{ row: 1, problem: "No Title number column" }],
      ],
    ])(
      "should fail the run on a merge decision %s, naming the file and row",
      async (_, file, problems) => {
        await loadStagingFixture(db, withTriplicate());

        const { exitCode, report } = await runTransform({ ...junkNames, [decisions]: file });

        expect(exitCode).toBe(1);
        expect(report.invalidOverrides).toEqual(problems.map((p) => ({ file: decisions, ...p })));
        // An invalid decision merges nothing.
        expect(await titleMerges()).toEqual([]);
        expect((await titles()).map((t) => t.title_number)).toEqual([
          1234, 1235, 1236, 5163, 5678,
        ]);
      }
    );

    const tmdbHeader =
      "Title number,Status,Media type,TMDB ID,Poster path,Original language,Candidates\n";

    it.each([
      [
        "junk and keep decision",
        "junk-looking-titles-with-copies.csv",
        "Title number,Decision\n1236,Keep\n",
      ],
      [
        "credit decision",
        "duplicate-credits.csv",
        "Title number,Person ID,Role ID,Decision\n1236,101,2,7\n",
      ],
      ["Language decision", "language-disagreements.csv", "Title number,Decision\n1236,GB\n"],
      ["TMDB decision", "tmdb-matches.csv", `${tmdbHeader}1236,confirmed,movie,1092,,,\n`],
    ])(
      "should fail the run on a %s naming a merged Title, naming the Title that survives it",
      async (_, file, content) => {
        await loadStagingFixture(db, withTriplicate());

        const { exitCode, report } = await runTransform({
          ...junkNames,
          [decisions]: "Title number,Decision\n1236,1235\n1235,1234\n",
          [file]: content,
        });

        expect(exitCode).toBe(1);
        expect(report.invalidOverrides).toEqual([
          { file, row: 2, problem: "Title 1236 is merged into Title 1234" },
        ]);
      }
    );

    it("should accept a TMDB match the seeder recorded for a merged Title, which decides nothing", async () => {
      await loadStagingFixture(db, withTriplicate());

      const { exitCode, report } = await runTransform({
        ...junkNames,
        [decisions]: "Title number,Decision\n1235,1234\n",
        "tmdb-matches.csv": `${tmdbHeader}1234,automatic,movie,1092,,,\n1235,none,,,,,\n`,
      });

      expect(report.invalidOverrides).toEqual([]);
      expect(exitCode).toBe(0);
    });

    describe("hard checks", () => {
      const present =
        "Every legacy Copy that isn't Retired is present with the same Copy label, under the same Title or, if it was merged, its surviving Title";
      const titleNumbers = "No Title number differs from legacy except through the merge map";

      /** Merges 1235 into 1234, then changes what the run wrote as a broken transform might. */
      async function mergeThenBreak(change: string[]) {
        await loadStagingFixture(db, withDuplicate());
        const run = await runTransform({ [decisions]: "Title number,Decision\n1235,1234\n" });
        for (const sql of change) {
          await db.query(sql);
        }
        return { run, broken: await reconcile(db, new Date()) };
      }

      it("should fail when a merged Title's Copy is anywhere but under the Title that survives it", async () => {
        const { run, broken } = await mergeThenBreak([
          "update public.copy set release_id = 20 where label = '1235-XA'",
        ]);

        expect(run.report.checks).toContainEqual({
          name: present,
          passed: true,
          failures: 0,
          examples: [],
        });
        expect(broken.passed).toBe(false);
        expect(broken.checks).toContainEqual({
          name: present,
          passed: false,
          failures: 1,
          examples: ["1235-xa "],
        });
      });

      it("should fail when a merged Title isn't in the merge map, or a Title in the catalogue is", async () => {
        const { run, broken } = await mergeThenBreak([
          "delete from public.title_merge",
          "insert into public.title_merge values (5678, 1234)",
        ]);

        expect(run.report.checks).toContainEqual({
          name: titleNumbers,
          passed: true,
          failures: 0,
          examples: [],
        });
        expect(broken.checks).toContainEqual({
          name: titleNumbers,
          passed: false,
          failures: 2,
          examples: ["1235", "5678"],
        });
      });
    });
  });

  describe("Junk Titles", () => {
    it("should drop a junk Title with no Copies under a named rule, along with its Releases", async () => {
      await loadStagingFixture(
        db,
        withCopies([legacyItem({ itemid: "1234-XA", releaseid: 10 })], {
          title: [
            legacyTitle({ titleid: 0, title1: "TEST TITLE" }),
            legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
            legacyTitle({ titleid: 2719, title1: null }),
            legacyTitle({ titleid: 2723, title1: " " }),
          ],
          release: [
            legacyRelease({ releaseid: 10, titleid: 1234 }),
            legacyRelease({ releaseid: 12, titleid: 2719, formatid: "VHS" }),
          ],
        })
      );

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(0);
      expect((await titles()).map((t) => t.title_number)).toEqual([1234]);
      expect((await releases()).map((r) => r.id)).toEqual([10]);
      expect(await rejects()).toEqual([]);
      expect(report.tables).toContainEqual({
        source: "legacy.title",
        target: "public.title",
        read: 4,
        written: 1,
        dropped: { "Junk Title with no Copies": 3 },
        rejected: {},
        difference: 0,
        balanced: true,
      });
      expect(report.tables).toContainEqual({
        source: "legacy.release",
        target: "public.release",
        read: 2,
        written: 1,
        dropped: { "Release of a dropped junk Title": 1 },
        rejected: {},
        difference: 0,
        balanced: true,
      });
      expect(summary).toContain("    dropped 3: Junk Title with no Copies");
    });

    it("should treat a name on the junk-name list as junk from the next run, ignoring case and spacing", async () => {
      await loadStagingFixture(db, {
        certification: legacyCertifications,
        title: [
          legacyTitle({ titleid: 1, title1: "THE THIRD MAN" }),
          legacyTitle({ titleid: 5163, title1: "tc" }),
          legacyTitle({ titleid: 15432, title1: " TC " }),
          legacyTitle({ titleid: 800001, title1: "SSS  SALE SSS" }),
        ],
      });

      await runTransform();
      const before = (await titles()).map((t) => t.title_number);
      const { exitCode, report } = await runTransform({
        "junk-title-names.csv": "Name\ntc\nSSS SALE SSS\n",
      });

      expect(before).toEqual([1, 5163, 15432, 800001]);
      expect(exitCode).toBe(0);
      expect((await titles()).map((t) => t.title_number)).toEqual([1]);
      expect(report.tables).toContainEqual(
        expect.objectContaining({
          source: "legacy.title",
          written: 1,
          dropped: { "Junk Title with no Copies": 3 },
          balanced: true,
        })
      );
    });

    describe("with Copies", () => {
      const junkList = "review-lists/staff/junk-looking-titles-with-copies.csv";
      const junkNames = { "junk-title-names.csv": "Name\ntc\n" };

      /**
       * Titles 1234 and 5678 with a Copy each, and the "tc" Titles 5163, 9645 and 15432, with
       * the given Copies. 5163 has Releases 30 (DVD) and 31 (VHS), 15432 has Release 40.
       */
      function withJunk(item: StagingRow[] = []): LegacyFixture {
        return withCopies(
          [
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            legacyItem({ itemid: "5678-XA", releaseid: 20 }),
            ...item,
          ],
          {
            title: [
              legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
              legacyTitle({ titleid: 5163, title1: "tc", title2: "BONUS FEATURES" }),
              legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
              legacyTitle({ titleid: 9645, title1: "tc" }),
              legacyTitle({ titleid: 15432, title1: "TC" }),
            ],
            release: [
              legacyRelease({ releaseid: 10, titleid: 1234 }),
              legacyRelease({ releaseid: 20, titleid: 5678 }),
              legacyRelease({ releaseid: 30, titleid: 5163, formatid: "DVD" }),
              legacyRelease({ releaseid: 31, titleid: 5163, formatid: "VHS" }),
              legacyRelease({ releaseid: 40, titleid: 15432 }),
            ],
          }
        );
      }

      it("should keep a junk-looking Title with Copies and list it for Dave or staff, with the default Keep", async () => {
        await loadStagingFixture(
          db,
          withJunk([
            legacyItem({ itemid: "5163-xb ", releaseid: 31, locationid: "DE" }),
            legacyItem({ itemid: "5163-XA", releaseid: 30 }),
          ])
        );

        const { exitCode, report, summary, reviewLists } =
          await runTransform(junkNames);

        expect(exitCode).toBe(0);
        expect((await titles()).map((t) => t.title_number)).toEqual([
          1234, 5163, 5678,
        ]);
        expect(reviewLists[junkList]).toEqual(
          [
            "﻿Title number,Name,Alternative title,Looks like junk because,Copies,Copies not Retired,Copy labels,Default,Decision",
            "5163,tc,BONUS FEATURES,Name is on the junk-name list,2,1,5163-XA 5163-XB,Keep,",
            "",
          ].join("\n")
        );
        expect(report.reviewLists).toContainEqual({
          file: junkList,
          title: "Junk-looking Titles with Copies",
          audience: "staff",
          rows: 1,
        });
        expect(summary).toContain(
          ["Review lists", `  ${junkList}: 1 row, for Dave or staff`].join("\n")
        );
      });

      it("should write identical review lists when run again with no changes", async () => {
        await loadStagingFixture(
          db,
          withJunk([
            legacyItem({ itemid: "15432-b", releaseid: 40 }),
            legacyItem({ itemid: "5163-XB", releaseid: 31, locationid: "MI" }),
            legacyItem({ itemid: "15432-A", releaseid: 40, locationid: "DE" }),
            legacyItem({ itemid: "5163-XA", releaseid: 30 }),
          ])
        );

        const first = await runTransform(junkNames);
        const second = await runTransform(junkNames);

        expect(first.reviewLists[junkList].split("\n").slice(1)).toEqual([
          "5163,tc,BONUS FEATURES,Name is on the junk-name list,2,2,5163-XA 5163-XB,Keep,",
          "15432,TC,,Name is on the junk-name list,2,1,15432-A 15432-B,Keep,",
          "",
        ]);
        expect(second.reviewLists).toEqual(first.reviewLists);
      });

      it("should drop a junk-looking Title on a saved Drop when all its Copies are Retired, on every later run", async () => {
        await loadStagingFixture(
          db,
          withJunk([
            legacyItem({ itemid: "5163-XA", releaseid: 30, locationid: "DE" }),
            legacyItem({ itemid: "5163-XB", releaseid: 31, homeid: "DE" }),
            legacyItem({ itemid: "15432-A", releaseid: 40 }),
          ])
        );
        const listed = await runTransform(junkNames);
        // The reviewer fills in one row and leaves the other blank.
        const filledIn = listed.reviewLists[junkList].replace(
          "5163-XA 5163-XB,Keep,",
          "5163-XA 5163-XB,Keep,Drop"
        );
        const overrides = {
          ...junkNames,
          "junk-looking-titles-with-copies.csv": filledIn,
        };

        for (const later of [1, 2]) {
          const run = await runTransform(overrides);

          expect([later, run.exitCode]).toEqual([later, 0]);
          expect(run.report.checks.every((c) => c.passed)).toBe(true);
          expect((await titles()).map((t) => t.title_number)).toEqual([
            1234, 5678, 15432,
          ]);
          expect(run.report.tables).toContainEqual(
            expect.objectContaining({
              source: "legacy.title",
              dropped: {
                "Junk Title dropped by a reviewer": 1,
                "Junk Title with no Copies": 1,
              },
              rejected: {},
              balanced: true,
            })
          );
          expect(run.report.tables).toContainEqual(
            expect.objectContaining({
              source: "legacy.release",
              written: 3,
              dropped: { "Release of a dropped junk Title": 2 },
              rejected: {},
              balanced: true,
            })
          );
          expect(run.report.tables).toContainEqual(
            expect.objectContaining({
              source: "legacy.item",
              written: 3,
              dropped: { "Copy of a dropped junk Title": 2 },
              rejected: {},
              balanced: true,
            })
          );
        }
      });

      it("should fail the run on a Drop for a Title with a Copy that isn't Retired, naming the file and row", async () => {
        await loadStagingFixture(
          db,
          withJunk([
            legacyItem({ itemid: "5163-XA", releaseid: 30, locationid: "DE" }),
            legacyItem({ itemid: "5163-XB", releaseid: 31, locationid: "MI" }),
            legacyItem({ itemid: "5163-XC", releaseid: 31, statusid: "DA" }),
          ])
        );

        const { exitCode, report, summary } = await runTransform({
          ...junkNames,
          "junk-looking-titles-with-copies.csv": "Title number,Decision\n5163,Drop\n",
        });

        expect(exitCode).toBe(1);
        expect((await titles()).map((t) => t.title_number)).toContain(5163);
        expect(report.checks).toContainEqual({
          name: "All override files and the Staff file are valid",
          passed: false,
          failures: 1,
          examples: ["junk-looking-titles-with-copies.csv row 2"],
        });
        expect(report.invalidOverrides).toEqual([
          {
            file: "junk-looking-titles-with-copies.csv",
            row: 2,
            problem:
              "Title 5163 has Copies that aren't Retired (5163-XB, 5163-XC), so it can't be dropped",
          },
        ]);
        expect(summary).toContain(
          [
            "Invalid override files and Staff file",
            "  junk-looking-titles-with-copies.csv row 2: Title 5163 has Copies that aren't Retired (5163-XB, 5163-XC), so it can't be dropped",
          ].join("\n")
        );
      });

      const decisions = "junk-looking-titles-with-copies.csv";

      it("should read a filled-in list as a spreadsheet saves it", async () => {
        await loadStagingFixture(
          db,
          withJunk([
            legacyItem({ itemid: "5163-XA", releaseid: 30, locationid: "DE" }),
            legacyItem({ itemid: "15432-A", releaseid: 40, locationid: "DE" }),
          ])
        );
        const saved = [
          "﻿Title number,Name,Alternative title,Looks like junk because,Copies,Copies not Retired,Copy labels,Default,Decision",
          '15432,"TC, ""THE"" TEST",,"Name is on the\r\njunk-name list",1,0,15432-A,Keep,',
          "5163,tc,BONUS FEATURES,Name is on the junk-name list,1,0,5163-XA,Keep, drop ",
          "",
        ].join("\r\n");

        const { exitCode, report } = await runTransform({
          ...junkNames,
          [decisions]: saved,
        });

        expect(exitCode).toBe(0);
        expect(report.invalidOverrides).toEqual([]);
        expect((await titles()).map((t) => t.title_number)).toEqual([
          1234, 5678, 15432,
        ]);
      });

      it.each([
        [
          "with no Decision column",
          { [decisions]: "Title number,Default\n5163,Drop\n" },
          [{ file: decisions, row: 1, problem: "No Decision column" }],
        ],
        [
          "with no Title number column",
          { [decisions]: "Name,Decision\ntc,Drop\n" },
          [{ file: decisions, row: 1, problem: "No Title number column" }],
        ],
        [
          "with a decision that isn't Keep or Drop",
          { [decisions]: "Title number,Decision\n5163,Bin it\n" },
          [{ file: decisions, row: 2, problem: 'Decision "Bin it" is not Keep or Drop' }],
        ],
        [
          "with a Title number that isn't a whole number",
          { [decisions]: "Title number,Decision\n51 63,Drop\n" },
          [{ file: decisions, row: 2, problem: 'Title number "51 63" is not a whole number' }],
        ],
        [
          "with a row longer than the header",
          { [decisions]: "Title number,Decision\n5163,Drop,Keep\n" },
          [{ file: decisions, row: 2, problem: "More fields than the header has" }],
        ],
        [
          "with a quoted field never closed",
          { [decisions]: 'Title number,Decision\n15432,Keep\n5163,"Drop\n' },
          [{ file: decisions, row: 3, problem: "A quoted field is never closed" }],
        ],
        [
          "with an unknown Title number",
          { [decisions]: "Title number,Decision\n99,Keep\n" },
          [{ file: decisions, row: 2, problem: "Title 99 does not exist" }],
        ],
        [
          "dropping a Title that isn't on its list",
          // A Keep for one does no harm: Keep is the default.
          { [decisions]: "Title number,Decision\n5163,Keep\n9645,Drop\n1234,Keep\n" },
          [
            {
              file: decisions,
              row: 3,
              problem: "Title 9645 is not on the list of junk-looking Titles with Copies",
            },
          ],
        ],
        [
          "with contradictory rows",
          { [decisions]: "Title number,Decision\n5163,Keep\n15432,Keep\n5163,drop\n5163,Keep\n" },
          [
            { file: decisions, row: 2, problem: "Contradicts row 4" },
            { file: decisions, row: 4, problem: "Contradicts rows 2 and 5" },
            { file: decisions, row: 5, problem: "Contradicts row 4" },
          ],
        ],
        [
          "naming a Title on the bug list",
          { "bug-title-numbers.csv": "Title number\n109272\n5163\n" },
          [
            {
              file: "bug-title-numbers.csv",
              row: 3,
              problem: "Title 5163 is a Title, so an old-system bug didn't create it",
            },
          ],
        ],
        [
          "with no Name column in the junk-name list",
          { "junk-title-names.csv": "Title\ntc\n" },
          [{ file: "junk-title-names.csv", row: 1, problem: "No Name column" }],
        ],
        [
          "under an unknown name",
          { "junk-titles.csv": "Name\ntc\n" },
          [
            {
              file: "junk-titles.csv",
              row: null,
              problem:
                "Not an override file: they are possible-duplicate-titles.csv, junk-title-names.csv, bug-title-numbers.csv, junk-looking-titles-with-copies.csv, possible-duplicate-people.csv, duplicate-credits.csv, language-disagreements.csv, title-countries.csv, tmdb-matches.csv and placeholder-lookups.csv",
            },
          ],
        ],
      ])(
        "should fail the run on an override file %s, naming the file and row",
        async (_, files, invalidOverrides) => {
          await loadStagingFixture(
            db,
            withJunk([
              legacyItem({ itemid: "5163-XA", releaseid: 30, locationid: "DE" }),
              legacyItem({ itemid: "15432-A", releaseid: 40 }),
            ])
          );

          const { exitCode, report, summary } = await runTransform({
            ...junkNames,
            ...files,
          });

          expect(exitCode).toBe(1);
          expect(report.invalidOverrides).toEqual(invalidOverrides);
          expect(report.checks).toContainEqual(
            expect.objectContaining({
              name: "All override files and the Staff file are valid",
              passed: false,
              failures: invalidOverrides.length,
            })
          );
          const [first] = invalidOverrides;
          const where = first.row === null ? first.file : `${first.file} row ${first.row}`;
          expect(summary).toContain(`  ${where}: ${first.problem}`);
          // Nothing in an invalid row is applied: both junk-looking Titles are still kept.
          expect((await titles()).map((t) => t.title_number)).toEqual(
            expect.arrayContaining([5163, 15432])
          );
        }
      );

      it("should keep a junk-looking Title with Copies whatever made it look like junk, rejecting it if it breaks a constraint", async () => {
        await loadStagingFixture(
          db,
          withCopies(
            [
              // Retired, so rejecting it fails no hard check.
              legacyItem({ itemid: "2719-XA", releaseid: 11, locationid: "DE" }),
              legacyItem({ itemid: "3001-XA", releaseid: 12 }),
            ],
            {
              title: [
                legacyTitle({ titleid: 2719, title1: " " }),
                legacyTitle({ titleid: 3001, title1: "STOCK, TAKE" }),
              ],
              release: [
                legacyRelease({ releaseid: 11, titleid: 2719 }),
                legacyRelease({ releaseid: 12, titleid: 3001 }),
              ],
            }
          )
        );

        const { exitCode, reviewLists } = await runTransform({
          "junk-title-names.csv": 'Name\n"STOCK, TAKE"\n',
        });

        expect(exitCode).toBe(0);
        expect((await titles()).map((t) => t.title_number)).toEqual([3001]);
        expect(await rejects()).toEqual([
          { source_table: "legacy.title", source_key: "2719", reason: "Title has no name" },
          { source_table: "legacy.release", source_key: "11", reason: "Title number is not a Title" },
          { source_table: "legacy.item", source_key: "2719-XA", reason: "Release was rejected" },
          // Its Country.
          { source_table: "legacy.nationality", source_key: "1", reason: "Title number is not a Title" },
        ]);
        expect(reviewLists[junkList].split("\n").slice(1)).toEqual([
          "2719,,,Name is blank,1,0,2719-XA,Keep,",
          '3001,"STOCK, TAKE",,Name is on the junk-name list,1,1,3001-XA,Keep,',
          "",
        ]);
      });
    });
  });

  describe("Releases and Copies an old-system bug created", () => {
    async function copyLabels() {
      const { rows } = await db.query("select label from public.copy order by label");
      return rows.map((r) => r.label);
    }

    it("should drop the Releases and Copies under Title 0 by a named rule, whatever their Copy state", async () => {
      await loadStagingFixture(
        db,
        withCopies(
          [
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            legacyItem({ itemid: "0-XA", releaseid: 30 }),
            legacyItem({ itemid: "0-XB", releaseid: 30, locationid: "ST" }),
            legacyItem({ itemid: "0-XC", releaseid: 30, locationid: "DE" }),
            legacyItem({ itemid: "0-A", releaseid: 31 }),
          ],
          {
            release: [
              legacyRelease({ releaseid: 10, titleid: 1234 }),
              legacyRelease({ releaseid: 20, titleid: 5678 }),
              legacyRelease({ releaseid: 30, titleid: 0 }),
              // The only Blu-ray Release.
              legacyRelease({ releaseid: 31, titleid: 0, formatid: "BR" }),
            ],
          }
        )
      );

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect(report.checks.filter((c) => !c.passed)).toEqual([]);
      expect((await releases()).map((r) => r.id)).toEqual([10, 20]);
      expect(await copyLabels()).toEqual(["1234-XA"]);
      expect(await rejects()).toEqual([]);
      expect(report.tables).toContainEqual({
        source: "legacy.release",
        target: "public.release",
        read: 4,
        written: 2,
        dropped: { "Release created by an old-system bug": 2 },
        rejected: {},
        difference: 0,
        balanced: true,
      });
      expect(report.tables).toContainEqual({
        source: "legacy.item",
        target: "public.copy",
        read: 5,
        written: 1,
        dropped: { "Copy record created by an old-system bug": 4 },
        rejected: {},
        difference: 0,
        balanced: true,
      });
      expect(report.tables).toContainEqual(
        expect.objectContaining({
          source: "legacy.format",
          written: 1,
          dropped: { "Format has no Releases": 2 },
        })
      );
    });

    it("should drop those under a Title number on the bug list from the next run", async () => {
      await loadStagingFixture(
        db,
        withCopies(
          [
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            legacyItem({ itemid: "109272-A", releaseid: 3926, locationid: "ST" }),
            legacyItem({ itemid: "109272-B", releaseid: 3926 }),
            legacyItem({ itemid: "109272-E", releaseid: 3926, locationid: "DE" }),
          ],
          {
            release: [
              legacyRelease({ releaseid: 10, titleid: 1234 }),
              legacyRelease({ releaseid: 3926, titleid: 109272, formatid: "VHS" }),
            ],
          }
        )
      );

      const before = await runTransform();
      const after = await runTransform({
        "bug-title-numbers.csv": "Title number\n109272\n",
      });

      // Without it, they look like lost Copies of a Title that doesn't exist.
      expect(before.exitCode).toBe(1);
      expect(after.exitCode).toBe(0);
      expect(await copyLabels()).toEqual(["1234-XA"]);
      expect(after.report.tables).toContainEqual(
        expect.objectContaining({
          source: "legacy.release",
          dropped: { "Release created by an old-system bug": 1 },
          rejected: {},
          balanced: true,
        })
      );
      expect(after.report.tables).toContainEqual(
        expect.objectContaining({
          source: "legacy.item",
          dropped: { "Copy record created by an old-system bug": 3 },
          rejected: {},
          balanced: true,
        })
      );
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
      await loadStagingFixture(db, {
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
      await loadStagingFixture(db, {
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
        await loadStagingFixture(db, {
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
    it("should carry each Release over with its Title, Format and rental terms, not yet moved to back-catalogue terms", async () => {
      await loadStagingFixture(db, {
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
          moved_to_back_catalogue_on: null,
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
        await loadStagingFixture(db, {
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
      await loadStagingFixture(db, {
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
      await loadStagingFixture(db, {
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
      await loadStagingFixture(db, {
        certification: legacyCertifications,
        title: [
          legacyTitle({ titleid: 1 }),
          legacyTitle({ titleid: 2, rating: 9 }),
        ],
        format: legacyFormats,
        release: [
          legacyRelease({ releaseid: 10, titleid: 1 }),
          legacyRelease({ releaseid: 11, titleid: 2 }),
          legacyRelease({ releaseid: 12, titleid: 999 }),
          legacyRelease({ releaseid: 13, titleid: 998 }),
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
      await loadStagingFixture(db, {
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
      await loadStagingFixture(db, {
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
      await loadStagingFixture(db, {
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

    it("should number a new Release after every legacy one, written or not", async () => {
      await loadStagingFixture(db, {
        certification: legacyCertifications,
        title: [legacyTitle({ titleid: 1 }), legacyTitle({ titleid: 2 })],
        format: legacyFormats,
        release: [
          // Rejected: its Title number is not a Title.
          legacyRelease({ releaseid: 4021, titleid: 999 }),
          legacyRelease({ releaseid: 12, titleid: 1, formatid: "DVD" }),
        ],
      });
      expect((await runTransform()).exitCode).toBe(0);

      // What load copies to the target, so new Releases there are numbered after them too.
      const { rows: sequences } = await db.query(
        `select last_value from pg_sequences
          where schemaname = 'public' and sequencename = 'release_id_seq'`
      );
      expect(sequences).toEqual([{ last_value: "4021" }]);
      const { rows } = await db.query(
        `insert into public.release (title_number, format_code, loan_period_days)
         values (2, 'DVD', 7)
         returning id`
      );

      expect(rows).toEqual([{ id: 4022 }]);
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
      await loadStagingFixture(db, {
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
      await loadStagingFixture(db, {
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
        await loadStagingFixture(db, {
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
      await loadStagingFixture(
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
      await loadStagingFixture(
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

    it("should give each Copy the Copy state its legacy codes call for", async () => {
      // [legacy location, home and status codes] -> Copy state
      const cases: [string, string, string, string][] = [
        // Each location code as where the Copy is now, with a home code no rule names.
        ["MA", "XX", "OK", "in_stock"],
        ["IL", "XX", "OK", "in_stock"],
        ["DT", "XX", "OK", "in_stock"],
        ["CA", "XX", "OK", "in_stock"],
        ["TO", "XX", "OK", "in_stock"],
        ["BS", "XX", "OK", "in_stock"],
        ["HI", "XX", "OK", "in_stock"],
        ["BO", "XX", "OK", "in_stock"],
        ["RD", "XX", "OK", "in_stock"],
        ["GB", "XX", "OK", "in_stock"],
        ["SL", "XX", "OK", "in_stock"],
        ["XX", "XX", "OK", "in_stock"],
        ["AR", "XX", "OK", "damaged"],
        ["DA", "XX", "OK", "damaged"],
        ["TB", "XX", "OK", "damaged"],
        ["MI", "XX", "OK", "missing"],
        ["ST", "XX", "OK", "stolen"],
        ["DE", "XX", "OK", "retired"],
        // Each location code as the home code of a Copy now in Dead Title storage.
        ["DT", "MA", "OK", "in_stock"],
        ["DT", "IL", "OK", "in_stock"],
        ["DT", "DT", "OK", "in_stock"],
        ["DT", "CA", "OK", "in_stock"],
        ["DT", "TO", "OK", "in_stock"],
        ["DT", "BS", "OK", "in_stock"],
        ["DT", "HI", "OK", "in_stock"],
        ["DT", "BO", "OK", "in_stock"],
        ["DT", "RD", "OK", "in_stock"],
        ["DT", "GB", "OK", "in_stock"],
        ["DT", "SL", "OK", "in_stock"],
        ["DT", "AR", "OK", "in_stock"],
        ["DT", "DA", "OK", "in_stock"],
        ["DT", "TB", "OK", "in_stock"],
        ["DT", "MI", "OK", "in_stock"],
        ["DT", "ST", "OK", "in_stock"],
        ["DT", "DE", "OK", "retired"],
        // Each status code, in the main store.
        ["MA", "MA", "OK", "in_stock"],
        ["MA", "MA", "CK", "in_stock"],
        ["MA", "MA", "RE", "damaged"],
        ["MA", "MA", "RO", "damaged"],
        ["MA", "MA", "RP", "in_stock"],
        ["MA", "MA", "SL", "in_stock"],
        ["MA", "MA", "DA", "damaged"],
        ["MA", "MA", "XX", "in_stock"],
        // The first matching rule wins.
        ["MI", "DE", "DA", "retired"],
        ["MI", "MA", "DA", "missing"],
        ["ST", "MA", "RE", "stolen"],
        // Codes are trimmed and uppercased first.
        ["mi ", "MA", "OK", "missing"],
        ["MA", " de", "OK", "retired"],
        ["MA", "MA", "ro", "damaged"],
      ];
      const label = (i: number) => `1234-${String(i).padStart(2, "0")}`;
      await loadStagingFixture(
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
          return [location, home, status, copy?.copy_state_code];
        })
      ).toEqual(cases);
    });

    it("should reject the Copies of a rejected Release", async () => {
      await loadStagingFixture(
        db,
        withCopies(
          [
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            legacyItem({ itemid: "999-XA", releaseid: 30, locationid: "DE" }),
            legacyItem({ itemid: "999-XB", releaseid: 30, locationid: "DE" }),
          ],
          {
            release: [
              legacyRelease({ releaseid: 10, titleid: 1234 }),
              legacyRelease({ releaseid: 30, titleid: 999 }),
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
        ["999-XA", "999-XB"].map((source_key) => ({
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
      await loadStagingFixture(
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
      await loadStagingFixture(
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
      await loadStagingFixture(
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
      await loadStagingFixture(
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
      await loadStagingFixture(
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
      await loadStagingFixture(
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

    it("should keep a Copy legacy marks Deleted (DE) as Retired, with its Copy label unchanged", async () => {
      await loadStagingFixture(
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
      await loadStagingFixture(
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
      await loadStagingFixture(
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
        await loadStagingFixture(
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

  describe("Copy states", () => {
    it("should have the five Copy states, and account for the legacy status codes they replace", async () => {
      await loadStagingFixture(db, { status: legacyStatuses });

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
      await loadStagingFixture(
        db,
        withCopies([legacyItem({ itemid: "1234-XA", releaseid: 10 })])
      );

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect(await publiclyVisibleTitles()).toEqual([1234]);
    });

    it("should not make a Title publicly visible when its Copies are all Retired, damaged, missing or stolen", async () => {
      await loadStagingFixture(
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
      await loadStagingFixture(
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
      await loadStagingFixture(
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
      await loadStagingFixture(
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
      await loadStagingFixture(db, withCopies([]));

      await runTransform();

      expect(await visibility()).toEqual([
        expect.objectContaining({ title_number: 1234, publicly_visible: false }),
        expect.objectContaining({ title_number: 5678, publicly_visible: false }),
      ]);
    });
  });

  describe("Popularity", () => {
    /** Each Title's number and all-time rental count. */
    async function rentalCounts() {
      const { rows } = await db.query(
        "select title_number, all_time_rental_count from public.title order by title_number"
      );
      return rows.map((r) => [r.title_number, r.all_time_rental_count]);
    }

    it("should count a Rental of an existing Copy toward its Release's Title, even when its label names another Title", async () => {
      await loadStagingFixture(
        db,
        withCopies(
          [
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            // Relabelled: its label names Title 1234, but its Release is 5678's.
            legacyItem({ itemid: "1234-XB", releaseid: 20 }),
          ],
          {
            rental: [
              legacyRental("1234-XA"),
              legacyRental(" 1234-xa"),
              legacyRental("1234-XB"),
            ],
          }
        )
      );

      await runTransform();

      expect(await rentalCounts()).toEqual([
        [1234, 2],
        [5678, 1],
      ]);
    });

    it("should count a Rental of a hard-deleted Copy toward the Title its label's Title number names", async () => {
      await loadStagingFixture(
        db,
        withCopies([legacyItem({ itemid: "1234-XA", releaseid: 10 })], {
          // The audit log outlives the Copies it records.
          itemaudit: [
            legacyItemAudit("1234-XA"),
            legacyItemAudit("1234-XB"),
            legacyItemAudit("5678-a "),
          ],
          rental: [
            legacyRental("1234-XA"),
            legacyRental("1234-XB"),
            legacyRental("5678-A"),
          ],
        })
      );

      await runTransform();

      expect(await rentalCounts()).toEqual([
        [1234, 2],
        [5678, 1],
      ]);
    });

    it("should count each Rental it can't attribute to a Title as unattributable, accounting for every Rental", async () => {
      await loadStagingFixture(
        db,
        withCopies(
          [
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            // Its Release's Title isn't a Title. Retired, so rejecting it fails no hard check.
            legacyItem({ itemid: "999-XA", releaseid: 30, locationid: "DE" }),
          ],
          {
            release: [
              legacyRelease({ releaseid: 10, titleid: 1234 }),
              legacyRelease({ releaseid: 20, titleid: 5678 }),
              legacyRelease({ releaseid: 30, titleid: 999 }),
            ],
            itemaudit: [
              legacyItemAudit("1234-XA"),
              legacyItemAudit("1234-XB"),
              legacyItemAudit("999-XB"),
              legacyItemAudit("XB-1234"),
            ],
            rental: [
              legacyRental("1234-XA"),
              legacyRental("1234-XB"),
              legacyRental("999-XA"),
              // Hard-deleted Copies whose labels name no Title.
              legacyRental("999-XB"),
              legacyRental("XB-1234"),
              // Labels that were never a Copy's.
              legacyRental("1234-XC"),
              legacyRental(null),
            ],
          }
        )
      );

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await rentalCounts()).toEqual([
        [1234, 2],
        [5678, 0],
      ]);
      expect(report.tables).toContainEqual({
        source: "legacy.rental",
        target: "public.title.all_time_rental_count",
        read: 7,
        written: 2,
        dropped: {
          "Unattributable Rental: its Copy's Title is not in the catalogue": 1,
          "Unattributable Rental: its hard-deleted Copy's label names no Title": 2,
          "Unattributable Rental: its label was never a Copy's": 2,
        },
        rejected: {},
        difference: 0,
        balanced: true,
      });
      expect(report.tables).toContainEqual({
        source: "legacy.itemaudit",
        target: null,
        read: 4,
        written: 0,
        dropped: { "Copy audit log labels only identify hard-deleted Copies": 4 },
        rejected: {},
        difference: 0,
        balanced: true,
      });
      expect(summary).toContain(
        [
          "  legacy.rental -> public.title.all_time_rental_count",
          "    read 7, written 2, dropped 5, rejected 0: ok",
        ].join("\n")
      );
      expect(report.checks).toContainEqual({
        name: "Every Title's all-time rental count is the number of Rentals attributed to it",
        passed: true,
        failures: 0,
        examples: [],
      });
    });

    it("should count a Rental of a Copy the catalogue leaves out toward its Title, when that Title is in the catalogue", async () => {
      await loadStagingFixture(
        db,
        withCopies(
          [
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            // Rejected, and Retired so rejecting it fails no hard check.
            legacyItem({ itemid: "1234-XB", releaseid: 10, locationid: "DE", boughtprice: -2.5 }),
          ],
          { rental: [legacyRental("1234-XA"), legacyRental("1234-XB")] }
        )
      );

      const { exitCode } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await rentalCounts()).toEqual([
        [1234, 2],
        [5678, 0],
      ]);
    });

    it("should count a Rental of a label two Copies share, once trimmed and uppercased, toward the Title of the Copy the catalogue keeps", async () => {
      await loadStagingFixture(
        db,
        withCopies(
          [
            // Retired, so the in-stock one is kept and rejecting this fails no hard check.
            legacyItem({ itemid: "1234-XA", releaseid: 10, locationid: "DE" }),
            legacyItem({ itemid: "1234-xa", releaseid: 20 }),
          ],
          { rental: [legacyRental("1234-XA")] }
        )
      );

      const { exitCode } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await rentalCounts()).toEqual([
        [1234, 0],
        [5678, 1],
      ]);
    });

    it("should count a pre-2001 Rental toward the Title its Title number names, and as unattributable otherwise", async () => {
      await loadStagingFixture(
        db,
        withCopies([], {
          rent: [
            legacyRent("1234"),
            legacyRent("1234", "1234-B"),
            legacyRent("5678      "),
            // Title numbers that aren't a Title's.
            legacyRent("999"),
            legacyRent("12A4"),
            legacyRent(null, "1234-A"),
          ],
        })
      );

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await rentalCounts()).toEqual([
        [1234, 2],
        [5678, 1],
      ]);
      expect(report.tables).toContainEqual({
        source: "legacy.rent",
        target: "public.title.all_time_rental_count",
        read: 6,
        written: 3,
        dropped: {
          "Unattributable pre-2001 Rental: its Title number is not a Title": 3,
        },
        rejected: {},
        difference: 0,
        balanced: true,
      });
    });

    it("should count a Rental whatever the member half does with it: keeping, dropping or rejecting it", async () => {
      await loadStagingFixture(
        db,
        withCopies([legacyItem({ itemid: "1234-XA", releaseid: 10 })], {
          member: [legacyMember({ memberid: 1042 })],
          itemaudit: [legacyItemAudit("5678-XZ")],
          // Extract stages each legacy Rental twice: for popularity, and for the member half.
          rental: [
            legacyRental("1234-XA"),
            legacyRental("1234-XA"),
            legacyRental("5678-XZ"),
          ],
          member_rental: [
            legacyMemberRental({ rentalid: 1, itemid: "1234-XA" }),
            // Member 7 was deleted.
            legacyMemberRental({ rentalid: 2, itemid: "1234-XA", memberid: 7 }),
            legacyMemberRental({ rentalid: 3, itemid: "5678-XZ", rentalcost: null }),
          ],
        })
      );

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect(report.tables).toContainEqual(
        expect.objectContaining({
          source: "legacy.member_rental",
          written: 1,
          dropped: { "Member deleted": 1 },
          rejected: { "Rental has no rental price": 1 },
        })
      );
      expect(await rentalCounts()).toEqual([
        [1234, 2],
        [5678, 1],
      ]);
    });

    it("should count a pre-2001 Rental whatever the member half does with it: importing or dropping it", async () => {
      await loadStagingFixture(
        db,
        withCopies([], {
          member: [legacyMember({ memberid: 1042 })],
          // The old system reused 5678 for another film.
          movie: [legacyMovie("1234", "THE THIRD MAN"), legacyMovie("5678", "THE BIG SLEEP")],
          // Extract stages each pre-2001 Rental twice: for popularity, and for the member half.
          rent: [legacyRent("1234"), legacyRent("1234"), legacyRent("5678")],
          member_rent: [
            legacyMemberRent({ rental: 1 }),
            // Member 7 was deleted.
            legacyMemberRent({ rental: 2, member_number: "7" }),
            legacyMemberRent({ rental: 3, movie_number: "5678", tape_number: "5678-A" }),
          ],
        })
      );

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect(report.tables).toContainEqual(
        expect.objectContaining({
          source: "legacy.member_rent",
          written: 1,
          dropped: { "pre-2001: no Member": 1, "pre-2001: name mismatch": 1 },
        })
      );
      expect(await rentalCounts()).toEqual([
        [1234, 2],
        [5678, 1],
      ]);
    });

    it("should report how many Rentals were attributed and how, and how many were unattributable", async () => {
      await loadStagingFixture(
        db,
        withCopies([legacyItem({ itemid: "1234-XA", releaseid: 10 })], {
          itemaudit: [legacyItemAudit("5678-XB")],
          rental: [
            legacyRental("1234-XA"),
            legacyRental("1234-XA"),
            legacyRental("5678-XB"),
            legacyRental("1234-XZ"),
          ],
          rent: [legacyRent("1234"), legacyRent("999")],
        })
      );

      const { report, summary } = await runTransform();

      expect(report.popularity).toEqual({
        attributed: 4,
        attributedBy: {
          "Pre-2001 Rental, by its Title number": 1,
          "Rental of a hard-deleted Copy, by its label's Title number": 1,
          "Rental of an existing Copy, through its Release": 2,
        },
        titlesRented: 2,
        unattributable: 2,
      });
      expect(summary).toContain(
        [
          "Popularity",
          "  4 Rentals attributed, to 2 Titles",
          "    1: Pre-2001 Rental, by its Title number",
          "    1: Rental of a hard-deleted Copy, by its label's Title number",
          "    2: Rental of an existing Copy, through its Release",
          "  2 Rentals unattributable",
        ].join("\n")
      );
    });
  });

  describe("Used Title numbers", () => {
    async function usedTitleNumbers() {
      const { rows } = await db.query(
        "select title_number from public.used_title_number order by title_number"
      );
      return rows.map((r) => r.title_number);
    }

    it("should list each Title number the old data carried that no Title has: a dropped Title's, the 1997–2001 system's, and those on Copy labels, Rentals and the old website", async () => {
      await loadStagingFixture(
        db,
        withCopies(
          [
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            // Relabelled: its label names 4411, but its Release is 1234's.
            legacyItem({ itemid: "4411-XA", releaseid: 10 }),
            // Its Release's Title isn't a Title, so the catalogue leaves it out. Retired, so
            // rejecting it fails no hard check.
            legacyItem({ itemid: "999-XA", releaseid: 30, locationid: "DE" }),
          ],
          {
            title: [
              legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
              legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
              // Junk with no Copies, so dropped.
              legacyTitle({ titleid: 9, title1: null }),
            ],
            release: [
              legacyRelease({ releaseid: 10, titleid: 1234 }),
              legacyRelease({ releaseid: 20, titleid: 5678 }),
              legacyRelease({ releaseid: 30, titleid: 999 }),
            ],
            // A hard-deleted Copy's label.
            itemaudit: [legacyItemAudit("1234-XA"), legacyItemAudit("2001-XB")],
            // A label that was never a Copy's.
            rental: [legacyRental("1234-XA"), legacyRental("3001-XC")],
            movie: [legacyMovie("4001", "THE BIG SLEEP")],
            // By its Title number and its Copy label.
            rent: [legacyRent("4002", "4003-A")],
          }
        ),
        {
          titles: [
            websiteTitle(5678, "BRIEF ENCOUNTER"),
            websiteTitle(5001, "SPEED"),
          ],
        }
      );

      const { exitCode } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await usedTitleNumbers()).toEqual([
        9, 999, 2001, 3001, 4001, 4002, 4003, 4411, 5001,
      ]);
    });

    it("should leave off a number a Title or merged Title has, and any not written as the shop writes Title numbers, or too big for one", async () => {
      await loadStagingFixture(
        db,
        withCopies(
          [
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            legacyItem({ itemid: "1235-XA", releaseid: 11 }),
            // Relabelled onto 1234's Release.
            legacyItem({ itemid: "0777-XA", releaseid: 10 }),
            legacyItem({ itemid: "XB-0888", releaseid: 10 }),
          ],
          {
            title: [
              legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
              legacyTitle({ titleid: 1235, title1: "THE THIRD MAN" }),
              legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
              // Junk with no Copies, so dropped.
              legacyTitle({ titleid: 0, title1: "TEST" }),
            ],
            release: [
              legacyRelease({ releaseid: 10, titleid: 1234 }),
              legacyRelease({ releaseid: 11, titleid: 1235 }),
              legacyRelease({ releaseid: 20, titleid: 5678 }),
            ],
            itemaudit: [legacyItemAudit("1235-XB"), legacyItemAudit("99999999999-A")],
            rental: [legacyRental("5678-XZ"), legacyRental("1235-XB"), legacyRental("-5-A")],
            movie: [legacyMovie("1234", "THE THIRD MAN"), legacyMovie("0042", "THE BIG SLEEP")],
            rent: [
              legacyRent("1235"),
              legacyRent("12A4", "12A4-A"),
              legacyRent("2147483648", "2147483648-A"),
              // Still listed.
              legacyRent("4002", null),
            ],
          }
        ),
        {
          titles: [
            websiteTitle(1235, "THE THIRD MAN"),
            websiteTitle(5678, "BRIEF ENCOUNTER"),
            websiteTitle(0, "SPEED"),
          ],
        }
      );

      const { exitCode } = await runTransform({
        "possible-duplicate-titles.csv": "Title number,Decision\n1235,1234\n",
      });

      expect(exitCode).toBe(0);
      expect(await usedTitleNumbers()).toEqual([4002]);
    });
  });

  describe("Languages", () => {
    async function languages() {
      const { rows } = await db.query("select * from public.language order by code");
      return rows;
    }

    /** Each Title's Languages, as [Title number, Language code, main]. */
    async function titleLanguages() {
      const { rows } = await db.query(
        "select * from public.title_language order by title_number, language_code"
      );
      return rows.map((r) => [r.title_number, r.language_code, r.is_main]);
    }

    it("should key each Language by its legacy code trimmed and uppercased, with no ISO 639-1 code yet", async () => {
      await loadStagingFixture(db, {
        language: [
          legacyLanguage("GB", "English"),
          legacyLanguage("Ar", "Arabic"),
          legacyLanguage("ko ", " Korean"),
          // One code to SQL Server, which ignores case and trailing spaces.
          legacyLanguage("ar ", "Arabic (duplicate)"),
          legacyLanguage(" ", "Blank"),
        ],
      });

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await languages()).toEqual([
        { code: "AR", description: "Arabic", iso_639_1_code: null },
        { code: "GB", description: "English", iso_639_1_code: null },
        { code: "KO", description: "Korean", iso_639_1_code: null },
      ]);
      expect(report.tables).toContainEqual({
        source: "legacy.language",
        target: "public.language",
        read: 5,
        written: 3,
        dropped: { "Duplicate Language code once trimmed and uppercased": 1 },
        rejected: { "Language code is blank or a placeholder": 1 },
        difference: 0,
        balanced: true,
      });
    });

    it("should lift a Release's Languages to its Title, with the one it marks as main", async () => {
      await loadStagingFixture(
        db,
        withCopies([], {
          language: legacyLanguages,
          spoken: [
            legacySpoken(1, 10, "gb "),
            legacySpoken(2, 10, "FR", false),
            legacySpoken(3, 20, "JA", null),
          ],
        })
      );

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await titleLanguages()).toEqual([
        [1234, "FR", false],
        [1234, "GB", true],
        // The only Language a Title has is its main one, marked or not.
        [5678, "JA", true],
      ]);
      expect(report.tables).toContainEqual({
        source: "legacy.spoken",
        target: "public.title_language",
        read: 3,
        written: 3,
        dropped: {},
        rejected: {},
        difference: 0,
        balanced: true,
      });
    });

    it("should leave a Title with no Language without one, and report how many in-stock Titles have none", async () => {
      await loadStagingFixture(
        db,
        withCopies(
          [
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            // Hidden, but still in stock.
            legacyItem({ itemid: "5678-XA", releaseid: 20, timecode: true }),
            legacyItem({ itemid: "9-XA", releaseid: 90, locationid: "DE" }),
          ],
          {
            title: [
              legacyTitle({ titleid: 9, title1: "THE LADYKILLERS" }),
              legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
              legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
            ],
            release: [
              legacyRelease({ releaseid: 10, titleid: 1234 }),
              legacyRelease({ releaseid: 20, titleid: 5678 }),
              legacyRelease({ releaseid: 90, titleid: 9 }),
            ],
            language: legacyLanguages,
            spoken: [legacySpoken(1, 10, "GB")],
          }
        )
      );

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await titleLanguages()).toEqual([[1234, "GB", true]]);
      expect(report.inStockTitlesWithoutLanguage).toBe(1);
      expect(summary).toContain(
        [
          "Public catalogue",
          "  1 Title publicly visible",
          "  1 in-stock Title with no Language",
        ].join("\n")
      );
    });

    it("should drop a Language row of a deleted Release under a named rule", async () => {
      await loadStagingFixture(
        db,
        withCopies([], {
          language: legacyLanguages,
          spoken: [legacySpoken(1, 10, "GB"), legacySpoken(2, 99, "FR")],
        })
      );

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await titleLanguages()).toEqual([[1234, "GB", true]]);
      expect(report.tables).toContainEqual(
        expect.objectContaining({
          source: "legacy.spoken",
          written: 1,
          dropped: { "Language of a deleted Release": 1 },
          rejected: {},
          balanced: true,
        })
      );
      expect(summary).toContain("    dropped 1: Language of a deleted Release");
    });

    it("should account for every Language row it can't lift to a Title in the catalogue", async () => {
      await loadStagingFixture(
        db,
        withCopies([], {
          title: [
            legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
            legacyTitle({ titleid: 2719, title1: null }),
          ],
          release: [
            legacyRelease({ releaseid: 10, titleid: 1234 }),
            // Rejected, though its Title is in the catalogue.
            legacyRelease({ releaseid: 11, titleid: 1234, formatid: "XBX" }),
            legacyRelease({ releaseid: 20, titleid: 1234, formatid: "VHS" }),
            legacyRelease({ releaseid: 30, titleid: 0 }),
            legacyRelease({ releaseid: 31, titleid: 2719 }),
            legacyRelease({ releaseid: 32, titleid: 999 }),
          ],
          language: legacyLanguages,
          spoken: [
            legacySpoken(1, 10, "GB"),
            legacySpoken(2, 11, "FR", false),
            legacySpoken(3, null, "GB"),
            legacySpoken(4, 30, "GB"),
            legacySpoken(5, 31, "GB"),
            legacySpoken(6, 32, "GB"),
            legacySpoken(7, 20, "ZZ"),
            legacySpoken(8, 20, " "),
          ],
        })
      );

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await titleLanguages()).toEqual([
        [1234, "FR", false],
        [1234, "GB", true],
      ]);
      expect(report.tables).toContainEqual({
        source: "legacy.spoken",
        target: "public.title_language",
        read: 8,
        written: 2,
        dropped: {
          "Language of a Release an old-system bug created": 1,
          "Language of a dropped junk Title": 1,
        },
        rejected: {
          "Language code is not a Language": 1,
          "Language row has no Language": 1,
          "Language row has no Release": 1,
          "Release's Title is not in the catalogue": 1,
        },
        difference: 0,
        balanced: true,
      });
    });

    describe("when a Title's Releases disagree", () => {
      const disagreements = "review-lists/developer/language-disagreements.csv";

      /**
       * Title 1234 with Releases 10 (DVD), 11 (VHS) and 12 (Blu-ray), Title 5678 with Releases
       * 20 (DVD) and 21 (VHS), and the given Language rows.
       */
      function withReleaseLanguages(spoken: StagingRow[]): LegacyFixture {
        return withCopies([], {
          release: [
            legacyRelease({ releaseid: 10, titleid: 1234, formatid: "DVD" }),
            legacyRelease({ releaseid: 11, titleid: 1234, formatid: "VHS" }),
            legacyRelease({ releaseid: 12, titleid: 1234, formatid: "BR" }),
            legacyRelease({ releaseid: 20, titleid: 5678, formatid: "DVD" }),
            legacyRelease({ releaseid: 21, titleid: 5678, formatid: "VHS" }),
          ],
          language: legacyLanguages,
          spoken,
        });
      }

      it("should give the Title the union of their Languages and the main Language most of them mark, and list it for the developer with that default", async () => {
        await loadStagingFixture(
          db,
          withReleaseLanguages([
            legacySpoken(1, 10, "GB"),
            legacySpoken(2, 11, "FR"),
            legacySpoken(3, 11, "GB", false),
            legacySpoken(4, 12, "FR"),
            legacySpoken(5, 12, "GE", false),
            // 5678's Releases agree on its main Language, so it isn't listed.
            legacySpoken(6, 20, "JA"),
            legacySpoken(7, 21, "JA"),
            legacySpoken(8, 21, "GB", false),
          ])
        );

        const { exitCode, report, summary, reviewLists } = await runTransform();

        expect(exitCode).toBe(0);
        expect(await titleLanguages()).toEqual([
          [1234, "FR", true],
          [1234, "GB", false],
          [1234, "GE", false],
          [5678, "GB", false],
          [5678, "JA", true],
        ]);
        expect(report.tables).toContainEqual(
          expect.objectContaining({
            source: "legacy.spoken",
            read: 8,
            written: 5,
            dropped: { "Duplicate Language of the same Title": 3 },
            rejected: {},
            balanced: true,
          })
        );
        expect(reviewLists[disagreements]).toEqual(
          [
            "﻿Title number,Name,Languages,Main Language by Release,Default,Decision",
            '1234,THE THIRD MAN,"FR (French), GB (English), GE (German)",10 DVD: GB; 11 VHS: FR; 12 BR: FR,FR,',
            "",
          ].join("\n")
        );
        expect(report.reviewLists).toContainEqual({
          file: disagreements,
          title: "Language disagreements",
          audience: "developer",
          rows: 1,
        });
        expect(summary).toContain(`  ${disagreements}: 1 row, for the developer`);
      });

      it.each([
        [
          "two Releases each mark a different one main, to the lower-numbered Release's",
          [legacySpoken(1, 10, "FR", false), legacySpoken(2, 10, "GB"), legacySpoken(3, 11, "FR")],
          "GB",
          '"FR (French), GB (English)",10 DVD: GB; 11 VHS: FR,GB,',
        ],
        [
          "one Release marks two main, to its first row",
          [legacySpoken(5, 10, "JA"), legacySpoken(6, 10, "GB")],
          "JA",
          '"GB (English), JA (Japanese)","10 DVD: GB, JA",JA,',
        ],
        [
          "none is marked main, to the first row of the lowest-numbered Release",
          [legacySpoken(7, 11, "ES", false), legacySpoken(8, 10, "GE", false), legacySpoken(9, 10, "ES", false)],
          "GE",
          '"ES (Spanish), GE (German)",10 DVD: none; 11 VHS: none,GE,',
        ],
      ])(
        "should settle a tie when %s, and list the Title",
        async (_, spoken, main, listed) => {
          await loadStagingFixture(db, withReleaseLanguages(spoken));

          const { exitCode, reviewLists } = await runTransform();

          expect(exitCode).toBe(0);
          expect(
            (await titleLanguages()).filter(([, , isMain]) => isMain)
          ).toEqual([[1234, main, true]]);
          expect(reviewLists[disagreements].split("\n").slice(1)).toEqual([
            `1234,THE THIRD MAN,${listed}`,
            "",
          ]);
        }
      );

      it("should make a saved Language decision the Title's main Language on every later run", async () => {
        await loadStagingFixture(
          db,
          withReleaseLanguages([
            legacySpoken(1, 10, "GB"),
            legacySpoken(2, 11, "FR"),
            legacySpoken(3, 12, "FR"),
          ])
        );
        const listed = await runTransform();
        // A decision copied forward twice says the same thing twice.
        const filledIn = listed.reviewLists[disagreements]
          .replace("FR,\n", "FR, gb \n")
          .concat("1234,,,,,GB\n");

        for (const later of [1, 2]) {
          const run = await runTransform({
            "language-disagreements.csv": filledIn,
          });

          expect([later, run.exitCode]).toEqual([later, 0]);
          expect(run.report.invalidOverrides).toEqual([]);
          expect(await titleLanguages()).toEqual([
            [1234, "FR", false],
            [1234, "GB", true],
          ]);
          // Still listed, with the default its Releases call for.
          expect(run.reviewLists[disagreements]).toEqual(
            listed.reviewLists[disagreements]
          );
        }
      });

      const decisions = "language-disagreements.csv";

      it.each([
        [
          "naming an unknown Title",
          "Title number,Decision\n99,GB\n",
          [{ file: decisions, row: 2, problem: "Title 99 is not in the catalogue" }],
        ],
        [
          "naming an unknown Language",
          "Title number,Decision\n1234,zz\n",
          [{ file: decisions, row: 2, problem: 'Language code "ZZ" is not a Language' }],
        ],
        [
          "naming a Language the Title doesn't have",
          "Title number,Decision\n1234,JA\n",
          [
            {
              file: decisions,
              row: 2,
              problem: "Language JA is not one of Title 1234's Languages: FR, GB",
            },
          ],
        ],
        [
          "for a Title with no Languages",
          "Title number,Decision\n5678,GB\n",
          [{ file: decisions, row: 2, problem: "Title 5678 has no Languages" }],
        ],
        [
          "with contradictory rows",
          "Title number,Decision\n1234,GB\n1234, gb\n1234,FR\n",
          [
            { file: decisions, row: 2, problem: "Contradicts row 4" },
            { file: decisions, row: 3, problem: "Contradicts row 4" },
            { file: decisions, row: 4, problem: "Contradicts rows 2 and 3" },
          ],
        ],
      ])(
        "should fail the run on a Language decision %s, naming the file and row",
        async (_, file, invalidOverrides) => {
          await loadStagingFixture(
            db,
            withReleaseLanguages([
              legacySpoken(1, 10, "GB"),
              legacySpoken(2, 11, "FR"),
              legacySpoken(3, 12, "FR"),
            ])
          );

          const { exitCode, report } = await runTransform({ [decisions]: file });

          expect(exitCode).toBe(1);
          expect(report.invalidOverrides).toEqual(invalidOverrides);
          // An invalid decision decides nothing: the main Language is the computed one.
          expect(await titleLanguages()).toEqual([
            [1234, "FR", true],
            [1234, "GB", false],
          ]);
        }
      );
    });
  });

  describe("Categories", () => {
    async function categories() {
      const { rows } = await db.query("select * from public.category order by id");
      return rows;
    }

    it("should number each Category in the order of its legacy code trimmed and uppercased, keeping its name but not the code", async () => {
      await loadStagingFixture(db, {
        category: [
          legacyCategory("Apo", "Apocalypse"),
          legacyCategory("AD ", " Adam's Faves"),
          legacyCategory("AA ", "Action/Adventure"),
          legacyCategory(" ", "Blank"),
        ],
      });

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await categories()).toEqual([
        { id: 1, description: "Action/Adventure" },
        { id: 2, description: "Adam's Faves" },
        { id: 3, description: "Apocalypse" },
      ]);
      // A Category added after a load is numbered after them.
      const { rows: sequences } = await db.query(
        `select last_value from pg_sequences
          where schemaname = 'public' and sequencename = 'category_id_seq'`
      );
      expect(sequences).toEqual([{ last_value: "3" }]);
      expect(report.tables).toContainEqual({
        source: "legacy.category",
        target: "public.category",
        read: 4,
        written: 3,
        dropped: {},
        rejected: { "Category code is blank or a placeholder": 1 },
        difference: 0,
        balanced: true,
      });
    });

    describe("names", () => {
      const categoryNames =
        "Every legacy Category has a name, and no two share one ignoring case and spacing";

      it("should fail the run on legacy Categories with no name, naming them, and reject their links", async () => {
        await loadStagingFixture(
          db,
          withCopies([], {
            title: [legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" })],
            category: [
              ...legacyCategories,
              legacyCategory("bi ", " "),
              legacyCategory("ZZ", null),
              // Its code is blank, so it's rejected for that alone.
              legacyCategory(" ", null),
            ],
            titlecategory: [
              legacyTitleCategory(1, 1234, "DR", 1),
              legacyTitleCategory(2, 1234, "BI", 2),
            ],
          })
        );

        const { exitCode, report, summary } = await runTransform();

        expect(exitCode).toBe(1);
        expect(report.checks).toContainEqual({
          name: categoryNames,
          passed: false,
          failures: 2,
          examples: ["BI: no name", "ZZ: no name"],
        });
        expect(summary).toContain(
          `FAIL  ${categoryNames}: 2 failing, e.g. BI: no name, ZZ: no name`
        );
        expect((await categories()).map((c) => c.description)).toEqual([
          "Action/Adventure",
          "Art House",
          "Drama",
          "Soft Core",
          "War",
        ]);
        expect(report.tables).toContainEqual({
          source: "legacy.category",
          target: "public.category",
          read: 8,
          written: 5,
          dropped: {},
          rejected: {
            "Category code is blank or a placeholder": 1,
            "Category has no name": 2,
          },
          difference: 0,
          balanced: true,
        });
        expect(report.tables).toContainEqual({
          source: "legacy.titlecategory",
          target: "public.title_category",
          read: 2,
          written: 1,
          dropped: {},
          rejected: { "Category was rejected": 1 },
          difference: 0,
          balanced: true,
        });
      });

      it("should fail the run on legacy Categories whose names differ only in case or spacing, naming them together, and reject their links", async () => {
        await loadStagingFixture(
          db,
          withCopies([], {
            title: [legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" })],
            category: [
              legacyCategory("NOIR", "film noir"),
              legacyCategory("AC", "Action"),
              legacyCategory("DR", "Drama"),
              legacyCategory("FN", "Film  Noir"),
              legacyCategory("ACT", " ACTION "),
              // A duplicate of AC's code, dropped, so its name is no Category's.
              legacyCategory("ac ", "Drama"),
            ],
            titlecategory: [
              legacyTitleCategory(1, 1234, "DR", 1),
              legacyTitleCategory(2, 1234, "act", 2),
            ],
          })
        );

        const { exitCode, report } = await runTransform();

        expect(exitCode).toBe(1);
        expect(report.checks).toContainEqual({
          name: categoryNames,
          passed: false,
          failures: 4,
          examples: [
            'AC: "Action"',
            'ACT: " ACTION "',
            'FN: "Film  Noir"',
            'NOIR: "film noir"',
          ],
        });
        expect((await categories()).map((c) => c.description)).toEqual(["Drama"]);
        expect(report.tables).toContainEqual({
          source: "legacy.category",
          target: "public.category",
          read: 6,
          written: 1,
          dropped: { "Duplicate Category code once trimmed and uppercased": 1 },
          rejected: {
            "Category name is another Category's, ignoring case and spacing": 4,
          },
          difference: 0,
          balanced: true,
        });
        expect(report.tables).toContainEqual(
          expect.objectContaining({
            source: "legacy.titlecategory",
            written: 1,
            rejected: { "Category was rejected": 1 },
            balanced: true,
          })
        );
        // Its link matched a legacy Category, if not one written.
        expect(report.categories.linksMatched).toEqual({
          exactly: 1,
          "once trimmed and uppercased": 1,
        });
      });
    });

    describe("on Titles", () => {
      /** Each Title's Categories in order, as [Title number, Category name, position]. */
      async function titleCategories() {
        const { rows } = await db.query(
          `select t.title_number, c.description, t.position
             from public.title_category t
             join public.category c on c.id = t.category_id
            order by t.title_number, t.position`
        );
        return rows.map((r) => [r.title_number, r.description, r.position]);
      }

      /** Titles 9, 1234 and 5678, the given Categories and the given Title–Category links. */
      function withTitleCategories(
        titlecategory: StagingRow[],
        category: StagingRow[] = legacyCategories
      ): LegacyFixture {
        return withCopies([], {
          title: [
            legacyTitle({ titleid: 9, title1: "THE LADYKILLERS" }),
            legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
            legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
          ],
          category,
          titlecategory,
        });
      }

      it("should link each Title to its Categories by their old codes, resolving codes that differ only by case or spacing", async () => {
        await loadStagingFixture(
          db,
          withTitleCategories(
            [
              legacyTitleCategory(1, 9, "ac ", 1),
              legacyTitleCategory(2, 1234, "AC", 1),
              legacyTitleCategory(3, 5678, "Ac", 1),
              legacyTitleCategory(4, 5678, " dr", 2),
            ],
            [legacyCategory("AC", "Action"), legacyCategory("DR ", "Drama")]
          )
        );

        const { exitCode, report } = await runTransform();

        expect(exitCode).toBe(0);
        expect((await categories()).map((c) => c.description)).toEqual(["Action", "Drama"]);
        expect(await titleCategories()).toEqual([
          [9, "Action", 1],
          [1234, "Action", 1],
          [5678, "Action", 1],
          [5678, "Drama", 2],
        ]);
        expect(report.tables).toContainEqual({
          source: "legacy.titlecategory",
          target: "public.title_category",
          read: 4,
          written: 4,
          dropped: {},
          rejected: {},
          difference: 0,
          balanced: true,
        });
      });

      it("should drop every link to a deleted Category under a rule of its own, whatever its Title, leaving a Title with only such links in no Category", async () => {
        await loadStagingFixture(db, {
          ...withTitleCategories([
            legacyTitleCategory(1, 1234, "DR", 1),
            legacyTitleCategory(2, 1234, "bi ", 2),
            legacyTitleCategory(3, 5678, "BI", 1),
            legacyTitleCategory(4, 5678, "%#", 2),
            legacyTitleCategory(5, 999, "ZZ", 1),
            legacyTitleCategory(6, 2719, "BI", 1),
            legacyTitleCategory(7, 1234, "WA", 3),
          ]),
          title: [
            legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
            legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
            // A junk Title with no Copies, dropped.
            legacyTitle({ titleid: 2719, title1: null }),
          ],
        });

        const { exitCode, report, summary } = await runTransform();

        expect(exitCode).toBe(0);
        expect((await categories()).map((c) => c.description)).toEqual([
          "Action/Adventure",
          "Art House",
          "Drama",
          "Soft Core",
          "War",
        ]);
        // Its deleted Category's link took no place in the Title's order.
        expect(await titleCategories()).toEqual([
          [1234, "Drama", 1],
          [1234, "War", 2],
        ]);
        expect(report.tables).toContainEqual({
          source: "legacy.titlecategory",
          target: "public.title_category",
          read: 7,
          written: 2,
          dropped: { "Category link to a deleted Category": 5 },
          rejected: {},
          difference: 0,
          balanced: true,
        });
        expect(summary).toContain("    dropped 5: Category link to a deleted Category");
        expect(report.reviewLists).toContainEqual(
          expect.objectContaining({ title: "Placeholder lookups", rows: 0 })
        );
      });

      it("should keep each Title's category order as the old system listed it: unranked first, then by rank, then in the order they were added", async () => {
        await loadStagingFixture(
          db,
          withTitleCategories([
            legacyTitleCategory(10, 1234, "WA", 2),
            legacyTitleCategory(11, 1234, "AA", 1),
            legacyTitleCategory(12, 1234, "DR", null),
            legacyTitleCategory(13, 1234, "AH", 2),
            legacyTitleCategory(14, 1234, "SC", null),
            legacyTitleCategory(15, 5678, "DR", 7),
          ])
        );

        const { exitCode } = await runTransform();

        expect(exitCode).toBe(0);
        expect(await titleCategories()).toEqual([
          [1234, "Drama", 1],
          [1234, "Soft Core", 2],
          [1234, "Action/Adventure", 3],
          [1234, "War", 4],
          [1234, "Art House", 5],
          [5678, "Drama", 1],
        ]);
      });

      it("should drop a Title's repeated Category under a named rule, keeping it at its first place", async () => {
        await loadStagingFixture(
          db,
          withTitleCategories([
            legacyTitleCategory(1, 1234, "DR", 3),
            legacyTitleCategory(2, 1234, "WA", 1),
            legacyTitleCategory(3, 1234, "dr ", 2),
            legacyTitleCategory(4, 1234, "DR", 2),
            legacyTitleCategory(5, 5678, "DR", 1),
          ])
        );

        const { exitCode, report, summary } = await runTransform();

        expect(exitCode).toBe(0);
        expect(await titleCategories()).toEqual([
          [1234, "War", 1],
          [1234, "Drama", 2],
          [5678, "Drama", 1],
        ]);
        expect(report.tables).toContainEqual({
          source: "legacy.titlecategory",
          target: "public.title_category",
          read: 5,
          written: 3,
          dropped: { "Duplicate Category of the same Title": 2 },
          rejected: {},
          difference: 0,
          balanced: true,
        });
        expect(summary).toContain("    dropped 2: Duplicate Category of the same Title");
      });

      it("should account for every link it can't write to a Title in the catalogue, rejecting those to missing Titles", async () => {
        await loadStagingFixture(db, {
          ...withTitleCategories([
            legacyTitleCategory(1, 1234, "DR", 1),
            legacyTitleCategory(2, 2719, "DR", 1),
            legacyTitleCategory(3, 3001, "DR", 1),
            legacyTitleCategory(4, 999, "DR", 1),
            legacyTitleCategory(5, null, "DR", 1),
            legacyTitleCategory(6, 1234, " ", 2),
            legacyTitleCategory(7, 1234, null, 3),
          ]),
          title: [
            legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
            // A junk Title with no Copies, dropped.
            legacyTitle({ titleid: 2719, title1: null }),
            // Rejected for its rating.
            legacyTitle({ titleid: 3001, rating: 9 }),
          ],
        });

        const { exitCode, report } = await runTransform();

        expect(exitCode).toBe(0);
        expect(await titleCategories()).toEqual([[1234, "Drama", 1]]);
        expect(report.tables).toContainEqual({
          source: "legacy.titlecategory",
          target: "public.title_category",
          read: 7,
          written: 1,
          dropped: { "Category link of a dropped junk Title": 1 },
          rejected: {
            "Category link has no Category": 2,
            "Category link has no Title": 1,
            "Title number is not a Title": 2,
          },
          difference: 0,
          balanced: true,
        });
        expect(await rejects()).toEqual(
          expect.arrayContaining([
            {
              source_table: "legacy.titlecategory",
              source_key: "4",
              reason: "Title number is not a Title",
            },
          ])
        );
      });
    });

    it("should report how each link's code matched a Category", async () => {
      await loadStagingFixture(
        db,
        withCopies([], {
          title: [
            legacyTitle({ titleid: 9, title1: "THE LADYKILLERS" }),
            legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
            legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
          ],
          category: legacyCategories,
          titlecategory: [
            legacyTitleCategory(1, 1234, "DR", 1),
            legacyTitleCategory(2, 1234, "AA ", 2),
            legacyTitleCategory(3, 5678, "aa", 1),
            legacyTitleCategory(4, 5678, "dr ", 2),
            legacyTitleCategory(5, 9, "TC", 1),
            legacyTitleCategory(6, 999, "ZZ", 1),
            legacyTitleCategory(7, 9, " ", 2),
          ],
        })
      );

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(0);
      expect(report.categories).toEqual({
        linksMatched: {
          exactly: 2,
          "once trimmed and uppercased": 2,
          "dropped as a deleted Category's": 2,
          "with no code": 1,
        },
      });
      expect(summary).toContain(
        [
          "Categories",
          "  Title–Category links by how their code matched a Category",
          "    2: exactly",
          "    2: once trimmed and uppercased",
          "    2: dropped as a deleted Category's",
          "    1: with no code",
        ].join("\n")
      );
    });
  });

  describe("Countries", () => {
    async function countries() {
      const { rows } = await db.query("select * from public.country order by code");
      return rows;
    }

    /** Each Title's Countries, as [Title number, Country code]. */
    async function titleCountries() {
      const { rows } = await db.query(
        "select * from public.title_country order by title_number, country_code"
      );
      return rows.map((r) => [r.title_number, r.country_code]);
    }

    it("should list every country TMDB knows and Wales, Scotland, Tibet and Chechnya, each keyed by its ISO code and named", async () => {
      await loadStagingFixture(db, {});

      const { exitCode } = await runTransform();

      expect(exitCode).toBe(0);
      const listed = await countries();
      // TMDB's 251, with Burma once rather than twice, and the four TMDB doesn't know.
      expect(listed).toHaveLength(254);
      expect(listed).toEqual(
        expect.arrayContaining([
          // The shop's own, named as the website had them.
          { code: "GB", description: "Britain" },
          { code: "US", description: "America" },
          { code: "JP", description: "Japan" },
          // TMDB lists Burma as both BU and MM.
          { code: "MM", description: "Burma" },
          // TMDB's own codes for a former or unlisted country.
          { code: "XI", description: "Northern Ireland" },
          { code: "YU", description: "Yugoslavia" },
          // ISO 3166-2 codes for the countries TMDB doesn't know.
          { code: "GB-WLS", description: "Wales" },
          { code: "GB-SCT", description: "Scotland" },
          { code: "CN-XZ", description: "Tibet" },
          { code: "RU-CE", description: "Chechnya" },
          // TMDB's, under TMDB's English names. The old system's CY was Wales.
          { code: "CY", description: "Cyprus" },
          { code: "SU", description: "Soviet Union" },
        ])
      );
      expect(listed.map((c) => c.code)).not.toContain("BU");
      expect(listed.filter((c) => !c.description)).toEqual([]);
    });

    it("should link each Title to its Countries once, naming each by the ISO code its old code, trimmed and uppercased, translates to, and account for every link it can't write", async () => {
      await loadStagingFixture(
        db,
        withCopies([], {
          title: [
            legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
            // A junk Title with no Copies, dropped.
            legacyTitle({ titleid: 2719, title1: null }),
            legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
          ],
          // Legacy has no key on Country, so codes can differ only in case or spacing.
          country: [...legacyCountries, legacyCountry("gb ", "GREAT BRITAIN")],
          nationality: [
            legacyNationality(1, 1234, "gb"),
            legacyNationality(2, 1234, "FR"),
            legacyNationality(3, 1234, "GB "),
            legacyNationality(4, 5678, "JA"),
            legacyNationality(5, 5678, " cy"),
            legacyNationality(6, 999, "GB"),
            legacyNationality(7, 2719, "GB"),
            legacyNationality(8, null, "GB"),
            legacyNationality(9, 5678, " "),
            // No legacy Country's code either.
            legacyNationality(10, 5678, "ZZ"),
          ],
        })
      );

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await titleCountries()).toEqual([
        [1234, "FR"],
        [1234, "GB"],
        [5678, "GB-WLS"],
        [5678, "JP"],
      ]);
      expect(report.tables).toContainEqual({
        source: "legacy.country",
        target: "public.country",
        read: 6,
        written: 6,
        dropped: {},
        rejected: {},
        difference: 0,
        balanced: true,
      });
      expect(report.tables).toContainEqual({
        source: "legacy.nationality",
        target: "public.title_country",
        read: 10,
        written: 4,
        dropped: {
          "Country link of a dropped junk Title": 1,
          "Duplicate Country of the same Title": 1,
        },
        rejected: {
          "Country code is not in the Country list": 1,
          "Country link has no Country": 1,
          "Country link has no Title": 1,
          "Title number is not a Title": 1,
        },
        difference: 0,
        balanced: true,
      });
      expect(summary).toContain("    dropped 1: Duplicate Country of the same Title");
      // Neither British row's values are kept, so there's nothing to choose between.
      expect(report.reviewLists).toContainEqual(
        expect.objectContaining({ title: "Case and spacing collisions", rows: 0 })
      );
    });

    it("should fail the run on a legacy Country whose old code the Country list doesn't know, naming the code", async () => {
      await loadStagingFixture(
        db,
        withCopies([], {
          country: [...legacyCountries, legacyCountry("zz ", "ZANZIBAR")],
          nationality: [legacyNationality(1, 1234, "GB"), legacyNationality(2, 1234, "ZZ")],
        })
      );

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(1);
      expect(report.checks).toContainEqual({
        name: "Every legacy Country's code is the old code of a Country in the Country list",
        passed: false,
        failures: 1,
        examples: ["ZZ"],
      });
      expect(summary).toContain(
        "FAIL  Every legacy Country's code is the old code of a Country in the Country list: " +
          "1 failing, e.g. ZZ"
      );
      expect(report.tables).toContainEqual(
        expect.objectContaining({
          source: "legacy.country",
          written: 5,
          rejected: { "Country code is not in the Country list": 1 },
          balanced: true,
        })
      );
      expect(report.tables).toContainEqual(
        expect.objectContaining({
          source: "legacy.nationality",
          written: 1,
          rejected: { "Country code is not in the Country list": 1 },
          balanced: true,
        })
      );
    });

    it("should fail the run on Titles left with no Country, naming them", async () => {
      await loadStagingFixture(
        db,
        withCopies([], {
          title: [
            legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
            legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
            legacyTitle({ titleid: 9012, title1: "ODD MAN OUT" }),
          ],
          country: legacyCountries,
          nationality: [
            legacyNationality(1, 1234, "GB"),
            // Not a Country, so it leaves its Title with none.
            legacyNationality(2, 9012, "ZZ"),
          ],
        })
      );

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(1);
      expect(report.checks).toContainEqual({
        name: "Every Title has at least one Country",
        passed: false,
        failures: 2,
        examples: ["5678", "9012"],
      });
      expect(summary).toContain(
        "FAIL  Every Title has at least one Country: 2 failing, e.g. 5678, 9012"
      );
      // The run commits what it wrote, for the report to account for.
      expect(await titleCountries()).toEqual([[1234, "GB"]]);
    });

    const countryDecisions = "title-countries.csv";

    it("should give each Title the Countries the Country override file names by ISO code, beside those legacy gives it", async () => {
      await loadStagingFixture(
        db,
        withCopies([], {
          country: legacyCountries,
          nationality: [legacyNationality(1, 1234, "GB")],
        })
      );

      const { exitCode, report } = await runTransform({
        [countryDecisions]: "Title number,ISO code\n5678,us\n5678, gb-wls \n1234,GB\n1234,AT\n,\n",
      });

      expect(exitCode).toBe(0);
      expect(report.invalidOverrides).toEqual([]);
      expect(await titleCountries()).toEqual([
        [1234, "AT"],
        [1234, "GB"],
        [5678, "GB-WLS"],
        [5678, "US"],
      ]);
      // Only legacy's links are legacy's to account for.
      expect(report.tables).toContainEqual({
        source: "legacy.nationality",
        target: "public.title_country",
        read: 1,
        written: 1,
        dropped: {},
        rejected: {},
        difference: 0,
        balanced: true,
      });
    });

    it.each([
      [
        "naming an unknown Title",
        "Title number,ISO code\n99,US\n",
        [{ file: countryDecisions, row: 2, problem: "Title 99 is not in the catalogue" }],
      ],
      [
        "naming a merged Title",
        "Title number,ISO code\n9012,US\n",
        [{ file: countryDecisions, row: 2, problem: "Title 9012 is merged into Title 1234" }],
      ],
      [
        "naming an unknown ISO code",
        "Title number,ISO code\n1234,zz\n",
        [{ file: countryDecisions, row: 2, problem: 'ISO code "ZZ" is not a Country\'s' }],
      ],
      [
        "with a blank ISO code",
        "Title number,ISO code\n1234, \n",
        [{ file: countryDecisions, row: 2, problem: "ISO code is blank" }],
      ],
      [
        "with no ISO code column",
        "Title number,Country\n1234,US\n",
        [{ file: countryDecisions, row: 1, problem: "No ISO code column" }],
      ],
    ])(
      "should fail the run on a Country decision %s, naming the file and row",
      async (_, file, invalidOverrides) => {
        await loadStagingFixture(
          db,
          withCopies([], {
            title: [
              legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
              legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
              legacyTitle({ titleid: 9012, title1: "THE THIRD MAN" }),
            ],
            country: legacyCountries,
            nationality: [legacyNationality(1, 1234, "GB"), legacyNationality(2, 5678, "GB")],
          })
        );

        const { exitCode, report } = await runTransform({
          "possible-duplicate-titles.csv": "Title number,Decision\n9012,1234\n",
          [countryDecisions]: file,
        });

        expect(exitCode).toBe(1);
        expect(report.invalidOverrides).toEqual(invalidOverrides);
        // An invalid decision decides nothing.
        expect(await titleCountries()).toEqual([
          [1234, "GB"],
          [5678, "GB"],
        ]);
      }
    );

    it("should reject a legacy Country with a blank code", async () => {
      await loadStagingFixture(db, {
        country: [legacyCountry("GB", "BRITAIN"), legacyCountry(" ", "BLANK")],
      });

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect(report.tables).toContainEqual({
        source: "legacy.country",
        target: "public.country",
        read: 2,
        written: 1,
        dropped: {},
        rejected: { "Country code is blank or a placeholder": 1 },
        difference: 0,
        balanced: true,
      });
    });
  });

  describe("People and credits", () => {
    async function roles() {
      const { rows } = await db.query("select * from public.role order by id");
      return rows;
    }

    async function people() {
      const { rows } = await db.query("select * from public.person order by id");
      return rows;
    }

    /** Each credit, as [Title number, person ID, Role ID, billing order, character name]. */
    async function credits() {
      const { rows } = await db.query(
        "select * from public.credit order by title_number, person_id, role_id"
      );
      return rows.map((r) => [
        r.title_number,
        r.person_id,
        r.role_id,
        r.billing_order,
        r.character_name,
      ]);
    }

    /** People 101 to 105. */
    const legacyPeople = [
      legacyPerson(101, "ORSON ", "WELLES "),
      legacyPerson(102, "CAROL ", "REED"),
      legacyPerson(103, "TREVOR ", "HOWARD"),
      legacyPerson(104, "CELIA ", "JOHNSON"),
      legacyPerson(105, "DAVID ", "LEAN"),
    ];

    /** Titles 9, 1234 and 5678, the Roles, people 101 to 105 and the given credits. */
    function withCredits(
      titleperson: StagingRow[],
      fixture: LegacyFixture = {}
    ): LegacyFixture {
      return withCopies([], {
        title: [
          legacyTitle({ titleid: 9, title1: "THE LADYKILLERS" }),
          legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
          legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
        ],
        role: legacyRoles,
        person: legacyPeople,
        titleperson,
        ...fixture,
      });
    }

    it("should credit each person on each Title in their Role, with their billing order and character name", async () => {
      await loadStagingFixture(
        db,
        withCredits(
          [
            legacyTitlePerson(1, 1234, 102, 1, 1),
            legacyTitlePerson(2, 1234, 101, 2, 2, " Harry Lime "),
            legacyTitlePerson(3, 1234, 101, 8, 3),
            legacyTitlePerson(4, 5678, 103, 2, 1, "Alec Harvey"),
            legacyTitlePerson(5, 5678, 105, 1, null),
          ],
          {
            role: [
              legacyRole(1, "Director", "Director of", "Directed by"),
              legacyRole(2, " Star ", "Starred in", "Starring"),
              legacyRole(8, "Screenplay", " ", null),
            ],
            person: [
              legacyPerson(101, "ORSON ", "WELLES ", {
                pseudonyms: "GEORGE ORSON WELLES ",
                description: " (DIRECTOR) ",
              }),
              legacyPerson(102, "CAROL ", "REED"),
              legacyPerson(103, null, "HOWARD", { pseudonyms: " " }),
              legacyPerson(105, "DAVID ", " "),
            ],
          }
        )
      );

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await roles()).toEqual([
        {
          id: 1,
          description: "Director",
          title_verb: "Director of",
          person_verb: "Directed by",
          placeholder: false,
        },
        {
          id: 2,
          description: "Star",
          title_verb: "Starred in",
          person_verb: "Starring",
          placeholder: false,
        },
        {
          id: 8,
          description: "Screenplay",
          title_verb: null,
          person_verb: null,
          placeholder: false,
        },
      ]);
      expect(await people()).toEqual([
        {
          id: 101,
          forenames: "ORSON",
          surname: "WELLES",
          pseudonyms: "GEORGE ORSON WELLES",
          biography: "(DIRECTOR)",
        },
        { id: 102, forenames: "CAROL", surname: "REED", pseudonyms: null, biography: null },
        { id: 103, forenames: null, surname: "HOWARD", pseudonyms: null, biography: null },
        { id: 105, forenames: "DAVID", surname: null, pseudonyms: null, biography: null },
      ]);
      expect(await credits()).toEqual([
        [1234, 101, 2, 2, "Harry Lime"],
        [1234, 101, 8, 3, null],
        [1234, 102, 1, 1, null],
        [5678, 103, 2, 1, "Alec Harvey"],
        [5678, 105, 1, null, null],
      ]);
      for (const [source, target, rows] of [
        ["legacy.role", "public.role", 3],
        ["legacy.person", "public.person", 4],
        ["legacy.titleperson", "public.credit", 5],
      ]) {
        expect(report.tables).toContainEqual({
          source,
          target,
          read: rows,
          written: rows,
          dropped: {},
          rejected: {},
          difference: 0,
          balanced: true,
        });
      }
    });

    it("should drop a credit of person 0, or of no person, under a named rule", async () => {
      await loadStagingFixture(
        db,
        withCredits([
          legacyTitlePerson(1, 1234, 101, 2, 1),
          legacyTitlePerson(2, 1234, 0, 2, 2),
          legacyTitlePerson(3, 5678, 0, 1, 1),
          legacyTitlePerson(4, 5678, -1, 2, 2),
          legacyTitlePerson(5, 5678, null, 2, 3),
        ])
      );

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await credits()).toEqual([[1234, 101, 2, 1, null]]);
      expect(report.tables).toContainEqual(
        expect.objectContaining({
          source: "legacy.titleperson",
          read: 5,
          written: 1,
          dropped: { "Credit of no person": 4 },
          rejected: {},
          balanced: true,
        })
      );
      expect(summary).toContain("    dropped 4: Credit of no person");
    });

    it("should account for every credit it can't write, rejecting those to missing Titles", async () => {
      await loadStagingFixture(
        db,
        withCredits(
          [
            legacyTitlePerson(1, 1234, 101, 2, 1),
            legacyTitlePerson(2, 999, 101, 2, 1),
            legacyTitlePerson(3, 3001, 101, 2, 1),
            legacyTitlePerson(4, 2719, 101, 2, 1),
            legacyTitlePerson(5, null, 101, 2, 1),
            legacyTitlePerson(6, 5678, 999, 2, 1),
            legacyTitlePerson(7, 5678, 102, null, 2),
            legacyTitlePerson(8, 5678, 102, 0, 3),
            legacyTitlePerson(9, 5678, 103, 2, -5),
          ],
          {
            title: [
              legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
              // A junk Title with no Copies, dropped.
              legacyTitle({ titleid: 2719, title1: null }),
              // Rejected for its rating.
              legacyTitle({ titleid: 3001, rating: 9 }),
              legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
            ],
          }
        )
      );

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await credits()).toEqual([[1234, 101, 2, 1, null]]);
      expect(report.tables).toContainEqual({
        source: "legacy.titleperson",
        target: "public.credit",
        read: 9,
        written: 1,
        dropped: { "Credit of a dropped junk Title": 1 },
        rejected: {
          "Billing order is not positive": 1,
          "Credit has no Role": 2,
          "Credit has no Title": 1,
          "Person ID is not a person": 1,
          "Title number is not a Title": 2,
        },
        difference: 0,
        balanced: true,
      });
      expect(await rejects()).toEqual(
        expect.arrayContaining([
          {
            source_table: "legacy.titleperson",
            source_key: "2",
            reason: "Title number is not a Title",
          },
        ])
      );
    });

    it("should drop a person with no credits in the catalogue under a named rule, and reject one with no name along with their credits", async () => {
      await loadStagingFixture(
        db,
        withCredits(
          [
            legacyTitlePerson(1, 1234, 101, 2, 1),
            legacyTitlePerson(2, 999, 102, 1, 1),
            legacyTitlePerson(3, 5678, 104, 2, 1),
            legacyTitlePerson(4, 5678, 106, 2, 2),
            legacyTitlePerson(5, 5678, 0, 2, 3),
          ],
          {
            person: [
              legacyPerson(101, "ORSON ", "WELLES "),
              // Credited only on a Title that doesn't exist.
              legacyPerson(102, "CAROL ", "REED"),
              // Never credited.
              legacyPerson(103, "TREVOR ", "HOWARD"),
              legacyPerson(104, null, " "),
              legacyPerson(105, null, null),
              legacyPerson(106, "CELIA", null),
            ],
          }
        )
      );

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect((await people()).map((p) => p.id)).toEqual([101, 106]);
      expect(await credits()).toEqual([
        [1234, 101, 2, 1, null],
        [5678, 106, 2, 2, null],
      ]);
      expect(report.tables).toContainEqual({
        source: "legacy.person",
        target: "public.person",
        read: 6,
        written: 2,
        dropped: { "Person with no credits in the catalogue": 3 },
        rejected: { "Person has no name": 1 },
        difference: 0,
        balanced: true,
      });
      expect(report.tables).toContainEqual(
        expect.objectContaining({
          source: "legacy.titleperson",
          written: 2,
          dropped: { "Credit of no person": 1 },
          rejected: { "Person was rejected": 1, "Title number is not a Title": 1 },
          balanced: true,
        })
      );
    });

    it("should number a new person after every legacy one, written or not", async () => {
      await loadStagingFixture(
        db,
        withCredits([legacyTitlePerson(1, 1234, 101, 2, 1)], {
          person: [
            // Dropped: never credited.
            legacyPerson(30876, "TREVOR ", "HOWARD"),
            legacyPerson(101, "ORSON ", "WELLES "),
          ],
        })
      );
      expect((await runTransform()).exitCode).toBe(0);

      // What load copies to the target, so new people there are numbered after them too.
      const { rows: sequences } = await db.query(
        `select last_value from pg_sequences
          where schemaname = 'public' and sequencename = 'person_id_seq'`
      );
      expect(sequences).toEqual([{ last_value: "30876" }]);
      const { rows } = await db.query(
        `insert into public.person (forenames, surname) values ('Celia', 'Johnson')
         returning id`
      );

      expect(rows).toEqual([{ id: 30877 }]);
    });

    describe("with the same name as another person", () => {
      const peopleList = "review-lists/staff/possible-duplicate-people.csv";

      /**
       * Orson Welles three times (101, 107 and 108) and Carol Reed twice (102 and 109), with a
       * credit each, and an Orson Welles with no credits (111).
       */
      function withSameNames(): LegacyFixture {
        return withCredits(
          [
            legacyTitlePerson(1, 1234, 102, 1, 1),
            legacyTitlePerson(2, 1234, 101, 2, 2, "Harry Lime"),
            legacyTitlePerson(3, 9, 107, 2, 1),
            legacyTitlePerson(4, 5678, 108, 8, 1),
            legacyTitlePerson(5, 5678, 109, 1, 2),
            legacyTitlePerson(6, 5678, 110, 1, 3),
            legacyTitlePerson(7, 1234, 107, 2, 3),
            legacyTitlePerson(8, 1234, 107, 2, 4),
          ],
          {
            person: [
              legacyPerson(101, "ORSON ", "WELLES "),
              legacyPerson(102, "CAROL ", "REED"),
              legacyPerson(107, "orson ", "welles", { pseudonyms: "ORSON WELLES JR" }),
              legacyPerson(108, null, "ORSON  WELLES"),
              legacyPerson(109, "CAROLREED", null),
              legacyPerson(110, "DAVID ", "LEAN"),
              legacyPerson(111, "ORSON", "WELLES"),
            ],
          }
        );
      }

      it("should list people with the same name, ignoring case and spacing, for Dave or staff, keeping them both by default", async () => {
        await loadStagingFixture(db, withSameNames());

        const { exitCode, report, summary, reviewLists } = await runTransform();

        expect(exitCode).toBe(0);
        expect((await people()).map((p) => p.id)).toEqual([101, 102, 107, 108, 109, 110]);
        expect(reviewLists[peopleList]).toEqual(
          [
            "﻿Person ID,Name,Pseudonyms,Same name as,Credits,Example credits,Default,Decision",
            '102,CAROL REED,,109,1,"1234 THE THIRD MAN (1949), Director",Keep both,',
            '109,CAROLREED,,102,1,"5678 BRIEF ENCOUNTER (1949), Director",Keep both,',
            '101,ORSON WELLES,,"107, 108",1,"1234 THE THIRD MAN (1949), Star",Keep both,',
            '107,orson welles,ORSON WELLES JR,"101, 108",2,"9 THE LADYKILLERS (1949), Star; 1234 THE THIRD MAN (1949), Star",Keep both,',
            '108,ORSON  WELLES,,"101, 107",1,"5678 BRIEF ENCOUNTER (1949), Screenplay",Keep both,',
            "",
          ].join("\n")
        );
        expect(report.reviewLists).toContainEqual({
          file: peopleList,
          title: "Possible duplicate people",
          audience: "staff",
          rows: 5,
        });
        expect(summary).toContain(`  ${peopleList}: 5 rows, for Dave or staff`);
      });

      const decisions = "possible-duplicate-people.csv";

      it("should merge a person into the one a saved decision says they duplicate, on every later run, keeping one credit per Title and Role", async () => {
        await loadStagingFixture(db, withSameNames());
        const listed = await runTransform();
        const filledIn = listed.reviewLists[peopleList]
          .replace(/^(10[78],.*,Keep both,)$/gm, "$1101")
          .replace(/^(109,.*,Keep both,)$/m, "$1 102 ")
          .concat("101,,,,,,,keep  both\n");

        for (const later of [1, 2]) {
          const run = await runTransform({ [decisions]: filledIn });

          expect([later, run.exitCode]).toEqual([later, 0]);
          expect(run.report.invalidOverrides).toEqual([]);
          expect((await people()).map((p) => p.id)).toEqual([101, 102, 110]);
          // 107's credits in 1234 join 101's, which is billed best.
          expect(await credits()).toEqual([
            [9, 101, 2, 1, null],
            [1234, 101, 2, 2, "Harry Lime"],
            [1234, 102, 1, 1, null],
            [5678, 101, 8, 1, null],
            [5678, 102, 1, 2, null],
            [5678, 110, 1, 3, null],
          ]);
          expect(run.report.tables).toContainEqual(
            expect.objectContaining({
              source: "legacy.person",
              written: 3,
              dropped: {
                "Duplicate person merged by a reviewer": 3,
                "Person with no credits in the catalogue": 1,
              },
              rejected: {},
              balanced: true,
            })
          );
          expect(run.report.tables).toContainEqual(
            expect.objectContaining({
              source: "legacy.titleperson",
              written: 6,
              dropped: { "Duplicate credit of the same Title, person and Role": 2 },
              rejected: {},
              balanced: true,
            })
          );
          // Still listed, kept apart by default.
          expect(run.reviewLists[peopleList]).toEqual(listed.reviewLists[peopleList]);
          // The credits the merge brings together are listed as duplicates.
          expect(
            parseCsv(run.reviewLists["review-lists/staff/duplicate-credits.csv"])
              .slice(1)
              .map(([title, , person, , role, , credits, chosen]) => [
                title,
                person,
                role,
                credits,
                chosen,
              ])
          ).toEqual([
            ["1234", "101", "2", "2 (billed 2, as Harry Lime); 7 (billed 3); 8 (billed 4)", "2"],
          ]);
        }
      });

      it("should apply credit decisions to the credits a merge brings together", async () => {
        await loadStagingFixture(db, withSameNames());

        const { exitCode, report } = await runTransform({
          [decisions]: "Person ID,Decision\n107,101\n",
          "duplicate-credits.csv": "Title number,Person ID,Role ID,Decision\n1234,101,2,7\n",
        });

        expect(exitCode).toBe(0);
        expect(report.invalidOverrides).toEqual([]);
        expect(await credits()).toContainEqual([1234, 101, 2, 3, null]);
      });

      it.each([
        [
          "naming an unknown person",
          "Person ID,Decision\n999,101\n998,Keep both\n",
          [
            { file: decisions, row: 2, problem: "Person 999 is not in the catalogue" },
            { file: decisions, row: 3, problem: "Person 998 is not in the catalogue" },
          ],
        ],
        [
          "saying a person duplicates one who isn't in the catalogue",
          "Person ID,Decision\n107,999\n108,111\n",
          [
            { file: decisions, row: 2, problem: "Person 999 is not in the catalogue" },
            { file: decisions, row: 3, problem: "Person 111 is not in the catalogue" },
          ],
        ],
        [
          "saying a person duplicates themself",
          "Person ID,Decision\n107,107\n",
          [{ file: decisions, row: 2, problem: "Person 107 can't duplicate itself" }],
        ],
        [
          "saying a person duplicates one who duplicates another",
          "Person ID,Decision\n107,108\n108,101\n",
          [
            {
              file: decisions,
              row: 2,
              problem: "Person 108 is itself a duplicate of person 101",
            },
          ],
        ],
        [
          "saying two people duplicate each other",
          "Person ID,Decision\n107,101\n101,107\n",
          [
            {
              file: decisions,
              row: 2,
              problem: "Person 101 is itself a duplicate of person 107",
            },
            {
              file: decisions,
              row: 3,
              problem: "Person 107 is itself a duplicate of person 101",
            },
          ],
        ],
        [
          "with a decision that isn't Keep both or a Person ID",
          "Person ID,Decision\n107,Orson\n",
          [{ file: decisions, row: 2, problem: 'Decision "Orson" is not Keep both or a Person ID' }],
        ],
        [
          "with contradictory rows",
          "Person ID,Decision\n107,101\n107,Keep both\n107, 101\n",
          [
            { file: decisions, row: 2, problem: "Contradicts row 3" },
            { file: decisions, row: 3, problem: "Contradicts rows 2 and 4" },
            { file: decisions, row: 4, problem: "Contradicts row 3" },
          ],
        ],
        [
          "with no Person ID column",
          "Name,Decision\nORSON WELLES,101\n",
          [{ file: decisions, row: 1, problem: "No Person ID column" }],
        ],
      ])(
        "should fail the run on a person decision %s, naming the file and row",
        async (_, file, invalidOverrides) => {
          await loadStagingFixture(db, withSameNames());

          const { exitCode, report } = await runTransform({ [decisions]: file });

          expect(exitCode).toBe(1);
          expect(report.invalidOverrides).toEqual(invalidOverrides);
          // An invalid decision merges no one.
          expect((await people()).map((p) => p.id)).toContain(107);
        }
      );
    });

    describe("when a person is credited twice in the same Title and Role", () => {
      const duplicateList = "review-lists/staff/duplicate-credits.csv";

      /**
       * Orson Welles (101) starring in Title 1234 three times, Trevor Howard (103) twice in
       * 5678 with the same billing, and duplicates that are rejected or dropped anyway.
       */
      function withDuplicateCredits(): LegacyFixture {
        return withCredits([
          legacyTitlePerson(1, 1234, 101, 2, 5, "Harry"),
          legacyTitlePerson(2, 1234, 101, 2, 2, "Harry Lime"),
          legacyTitlePerson(3, 1234, 101, 8, 3),
          legacyTitlePerson(4, 1234, 101, 2, null),
          legacyTitlePerson(5, 5678, 103, 2, 1),
          legacyTitlePerson(6, 5678, 103, 2, 1, "Alec"),
          legacyTitlePerson(7, 5678, 104, 2, 2),
          legacyTitlePerson(8, 999, 101, 2, 1),
          legacyTitlePerson(9, 999, 101, 2, 2),
          legacyTitlePerson(10, 5678, 0, 2, 1),
          legacyTitlePerson(11, 5678, 0, 2, 2),
        ]);
      }

      it("should keep the best-billed credit, the first if they tie, and list the group for Dave or staff with it as the default", async () => {
        await loadStagingFixture(db, withDuplicateCredits());

        const { exitCode, report, summary, reviewLists } = await runTransform();

        expect(exitCode).toBe(0);
        expect(await credits()).toEqual([
          [1234, 101, 2, 2, "Harry Lime"],
          [1234, 101, 8, 3, null],
          [5678, 103, 2, 1, null],
          [5678, 104, 2, 2, null],
        ]);
        expect(report.tables).toContainEqual({
          source: "legacy.titleperson",
          target: "public.credit",
          read: 11,
          written: 4,
          dropped: {
            "Credit of no person": 2,
            "Duplicate credit of the same Title, person and Role": 3,
          },
          rejected: { "Title number is not a Title": 2 },
          difference: 0,
          balanced: true,
        });
        expect(reviewLists[duplicateList]).toEqual(
          [
            "﻿Title number,Name,Person ID,Person,Role ID,Role,Credits,Default,Decision",
            '1234,THE THIRD MAN,101,ORSON WELLES,2,Star,"2 (billed 2, as Harry Lime); 1 (billed 5, as Harry); 4 (unbilled)",2,',
            '5678,BRIEF ENCOUNTER,103,TREVOR HOWARD,2,Star,"5 (billed 1); 6 (billed 1, as Alec)",5,',
            "",
          ].join("\n")
        );
        expect(report.reviewLists).toContainEqual({
          file: duplicateList,
          title: "Duplicate credits",
          audience: "staff",
          rows: 2,
        });
        expect(summary).toContain(`  ${duplicateList}: 2 rows, for Dave or staff`);
      });

      const decisions = "duplicate-credits.csv";

      it("should keep the credit a saved decision chooses instead, on every later run", async () => {
        await loadStagingFixture(db, withDuplicateCredits());
        const listed = await runTransform();
        // A decision copied forward twice says the same thing twice.
        const filledIn = listed.reviewLists[duplicateList]
          .replace("4 (unbilled)\",2,", "4 (unbilled)\",2, 1 ")
          .concat("5678,,103,,2,,,,6\n")
          .concat(" 5678 ,, 103,, 2,,,, 6\n");

        for (const later of [1, 2]) {
          const run = await runTransform({ [decisions]: filledIn });

          expect([later, run.exitCode]).toEqual([later, 0]);
          expect(run.report.invalidOverrides).toEqual([]);
          expect(await credits()).toEqual([
            [1234, 101, 2, 5, "Harry"],
            [1234, 101, 8, 3, null],
            [5678, 103, 2, 1, "Alec"],
            [5678, 104, 2, 2, null],
          ]);
          expect(run.report.tables).toContainEqual(
            expect.objectContaining({
              source: "legacy.titleperson",
              written: 4,
              dropped: {
                "Credit of no person": 2,
                "Duplicate credit of the same Title, person and Role": 3,
              },
              balanced: true,
            })
          );
          // Still listed, with the best-billed credit as the default.
          expect(run.reviewLists[duplicateList]).toEqual(listed.reviewLists[duplicateList]);
        }
      });

      it.each([
        [
          "naming an unknown Title",
          "Title number,Person ID,Role ID,Decision\n99,101,2,1\n",
          [{ file: decisions, row: 2, problem: "Title 99 is not in the catalogue" }],
        ],
        [
          "naming an unknown person",
          "Title number,Person ID,Role ID,Decision\n1234,999,2,1\n",
          [{ file: decisions, row: 2, problem: "Person 999 is not in the catalogue" }],
        ],
        [
          "naming an unknown Role",
          "Title number,Person ID,Role ID,Decision\n1234,101,99,1\n",
          [{ file: decisions, row: 2, problem: "Role 99 is not a Role" }],
        ],
        [
          "choosing a credit from outside the group",
          "Title number,Person ID,Role ID,Decision\n1234,101,2,3\n1234,101,8,8\n",
          [
            {
              file: decisions,
              row: 2,
              problem: "Credit 3 is not a credit of person 101 as Role 2 in Title 1234",
            },
            {
              file: decisions,
              row: 3,
              problem: "Credit 8 is not a credit of person 101 as Role 8 in Title 1234",
            },
          ],
        ],
        [
          "with a Decision that isn't a whole number",
          "Title number,Person ID,Role ID,Decision\n1234,101,2,the first\n",
          [{ file: decisions, row: 2, problem: 'Decision "the first" is not a whole number' }],
        ],
        [
          "with a Person ID that isn't a whole number",
          "Title number,Person ID,Role ID,Decision\n1234,WELLES,2,1\n",
          [{ file: decisions, row: 2, problem: 'Person ID "WELLES" is not a whole number' }],
        ],
        [
          "with no Role ID column",
          "Title number,Person ID,Decision\n1234,101,1\n",
          [{ file: decisions, row: 1, problem: "No Role ID column" }],
        ],
        [
          "with contradictory rows",
          "Title number,Person ID,Role ID,Decision\n1234,101,2,1\n1234, 101 ,2,4\n",
          [
            { file: decisions, row: 2, problem: "Contradicts row 3" },
            { file: decisions, row: 3, problem: "Contradicts row 2" },
          ],
        ],
      ])(
        "should fail the run on a credit decision %s, naming the file and row",
        async (_, file, invalidOverrides) => {
          await loadStagingFixture(db, withDuplicateCredits());

          const { exitCode, report } = await runTransform({ [decisions]: file });

          expect(exitCode).toBe(1);
          expect(report.invalidOverrides).toEqual(invalidOverrides);
          // An invalid decision decides nothing: the best-billed credit is kept.
          expect(await credits()).toContainEqual([1234, 101, 2, 2, "Harry Lime"]);
        }
      );
    });

    it("should report the groups of duplicate credits, in legacy and written, and the placeholder Roles", async () => {
      await loadStagingFixture(
        db,
        withCredits([
          legacyTitlePerson(1, 1234, 101, 2, 2),
          legacyTitlePerson(2, 1234, 101, 2, 3),
          legacyTitlePerson(3, 5678, 103, 2, 1),
          legacyTitlePerson(4, 5678, 103, 2, 1),
          legacyTitlePerson(5, 5678, 103, 2, 4),
          legacyTitlePerson(6, 9, 104, 3, 1),
          legacyTitlePerson(7, 9, 105, 12, 1),
          legacyTitlePerson(8, 9, 0, 2, 1),
          legacyTitlePerson(9, 9, 0, 2, 1),
        ])
      );

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(0);
      // Person 0's credits are dropped by rule, so their group isn't written.
      expect(report.credits).toEqual({
        duplicateGroupsInLegacy: 3,
        duplicateGroupsWritten: 2,
        placeholderRoles: 2,
      });
      expect(summary).toContain(
        [
          "Credits",
          "  3 groups of legacy credits with the same Title, person and Role",
          "  2 groups of duplicate credits, each written as one",
          "  2 placeholder Roles",
        ].join("\n")
      );
    });

    describe("with Role IDs legacy has no Role for", () => {
      const placeholderList = "review-lists/developer/placeholder-lookups.csv";
      const decisions = "placeholder-lookups.csv";

      /** Credits in Roles 3 and 12, which legacy has lost, and 13 on a missing Title only. */
      function withUnknownRoles(): LegacyFixture {
        return withCredits([
          legacyTitlePerson(1, 1234, 101, 2, 1),
          legacyTitlePerson(2, 1234, 103, 3, 2),
          legacyTitlePerson(3, 5678, 103, 3, 2),
          legacyTitlePerson(4, 5678, 104, 12, 3),
          legacyTitlePerson(5, 999, 105, 13, 1),
        ]);
      }

      /** Each placeholder Role, as [ID, description, title verb]. */
      async function placeholders() {
        return (await roles())
          .filter((r) => r.placeholder)
          .map((r) => [r.id, r.description, r.title_verb]);
      }

      it("should recreate Role 3 as Supporting and the others as flagged placeholders, and list them for the developer", async () => {
        await loadStagingFixture(db, withUnknownRoles());

        const { exitCode, report, summary, reviewLists } = await runTransform();

        expect(exitCode).toBe(0);
        // Role 3 as the old system's sp_load_roles created it.
        expect(await placeholders()).toEqual([
          [3, "Supporting", "Supporting role in"],
          [12, null, null],
          // Its only credit is rejected, but its Role still resolves.
          [13, null, null],
        ]);
        expect((await roles()).find((r) => r.id === 3)).toEqual({
          id: 3,
          description: "Supporting",
          title_verb: "Supporting role in",
          person_verb: null,
          placeholder: true,
        });
        expect(await credits()).toEqual([
          [1234, 101, 2, 1, null],
          [1234, 103, 3, 2, null],
          [5678, 103, 3, 2, null],
          [5678, 104, 12, 3, null],
        ]);
        expect(report.tables).toContainEqual(
          expect.objectContaining({ source: "legacy.role", read: 4, written: 4, balanced: true })
        );
        expect(reviewLists[placeholderList]).toEqual(
          [
            "﻿Lookup,Code,Name from,Titles,Example Titles,Default,Decision",
            "Role,3,Old system's sp_load_roles,2,1234 THE THIRD MAN; 5678 BRIEF ENCOUNTER,Supporting,",
            "Role,12,,1,5678 BRIEF ENCOUNTER,,",
            "Role,13,,0,,,",
            "",
          ].join("\n")
        );
        expect(summary).toContain(`  ${placeholderList}: 3 rows, for the developer`);
      });

      it("should give a placeholder Role the name a saved decision gives it, on every later run", async () => {
        await loadStagingFixture(db, withUnknownRoles());
        const listed = await runTransform();
        const filledIn = listed.reviewLists[placeholderList]
          .replace("5678 BRIEF ENCOUNTER,,", "5678 BRIEF ENCOUNTER,, Cinematographer ")
          .concat("role, 3 ,,,,,Supporting actor\n");

        for (const later of [1, 2]) {
          const run = await runTransform({ [decisions]: filledIn });

          expect([later, run.exitCode]).toEqual([later, 0]);
          expect(run.report.invalidOverrides).toEqual([]);
          expect(await placeholders()).toEqual([
            [3, "Supporting actor", "Supporting role in"],
            [12, "Cinematographer", null],
            [13, null, null],
          ]);
          // Still listed, with the name it would have without a decision.
          expect(run.reviewLists[placeholderList]).toEqual(listed.reviewLists[placeholderList]);
        }
      });

      it.each([
        [
          "naming a Role that isn't a placeholder",
          "Lookup,Code,Decision\nRole,2,Lead\nRole,99,Grip\n",
          [
            { file: decisions, row: 2, problem: "Role 2 is not a placeholder Role" },
            { file: decisions, row: 3, problem: "Role 99 is not a placeholder Role" },
          ],
        ],
        [
          "with a Role code that isn't a whole number",
          "Lookup,Code,Decision\nRole,SUP,Supporting\n",
          [{ file: decisions, row: 2, problem: 'Code "SUP" is not a whole number' }],
        ],
        [
          // A link to a deleted Category is dropped, so no Category is a placeholder (ADR-0010).
          "naming a Category",
          "Lookup,Code,Decision\nCategory,BI,Black Cinema\n",
          [{ file: decisions, row: 2, problem: 'Lookup "Category" is not Role' }],
        ],
        [
          "naming a kind of lookup there are no placeholders of",
          "Lookup,Code,Decision\nGenre,BI,Black Cinema\n",
          [{ file: decisions, row: 2, problem: 'Lookup "Genre" is not Role' }],
        ],
        [
          "with a blank code",
          "Lookup,Code,Decision\nRole, ,Supporting actor\n",
          [{ file: decisions, row: 2, problem: "Code is blank" }],
        ],
        [
          "with no Code column",
          "Lookup,Decision\nRole,Supporting actor\n",
          [{ file: decisions, row: 1, problem: "No Code column" }],
        ],
        [
          "with contradictory rows",
          "Lookup,Code,Decision\nRole,12,Cinematographer\nrole, 12 ,Cinematographer\nRole,12,Camera\n",
          [
            { file: decisions, row: 2, problem: "Contradicts row 4" },
            { file: decisions, row: 3, problem: "Contradicts row 4" },
            { file: decisions, row: 4, problem: "Contradicts rows 2 and 3" },
          ],
        ],
      ])(
        "should fail the run on a placeholder decision %s, naming the file and row",
        async (_, file, invalidOverrides) => {
          await loadStagingFixture(db, withUnknownRoles());

          const { exitCode, report } = await runTransform({ [decisions]: file });

          expect(exitCode).toBe(1);
          expect(report.invalidOverrides).toEqual(invalidOverrides);
          // An invalid decision renames nothing.
          expect((await roles()).map((r) => [r.id, r.description])).toEqual([
            [1, "Director"],
            [2, "Star"],
            [3, "Supporting"],
            [4, "Producer"],
            [8, "Screenplay"],
            [12, null],
            [13, null],
          ]);
        }
      );
    });
  });

  describe("TMDB matches", () => {
    const tmdbMatches = "tmdb-matches.csv";
    const header = [
      "Title number",
      "Status",
      "Media type",
      "TMDB ID",
      "Poster path",
      "Original language",
      "Candidates",
    ];
    const ladykillers = JSON.stringify([
      {
        media_type: "movie",
        id: 5506,
        title: "The Ladykillers",
        original_title: "The Ladykillers",
        year: 1955,
        poster_path: null,
        original_language: "en",
        vote_count: 12,
      },
    ]);

    /** Titles 1234, 4411 and 5678, and the junk Title 9645, which has no Copies and is dropped. */
    const withTitles: LegacyFixture = {
      certification: legacyCertifications,
      title: [
        legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
        legacyTitle({ titleid: 4411, title1: "HAMLET" }),
        legacyTitle({ titleid: 5678, title1: "THE LADYKILLERS" }),
        legacyTitle({ titleid: 9645, title1: "tc" }),
      ],
    };

    function file(...rows: string[][]): string {
      return formatCsv([header, ...rows]);
    }

    /** Each Title's TMDB film or series and poster, as [Title number, media type, ID, poster]. */
    async function tmdbOfTitles() {
      const { rows } = await db.query(
        `select title_number, tmdb_media_type, tmdb_id, tmdb_poster_path
           from public.title order by title_number`
      );
      return rows.map((r) => [r.title_number, r.tmdb_media_type, r.tmdb_id, r.tmdb_poster_path]);
    }

    it("should give a Title its automatic match's TMDB film or series and poster, and an uncertain match with no decision nothing", async () => {
      await loadStagingFixture(db, withTitles);

      const { exitCode } = await runTransform({
        [tmdbMatches]: file(
          ["1234", "automatic", "movie", "1092", "/third-man.jpg", "en", ""],
          ["4411", "automatic", "tv", "2021", "", "", ""],
          ["5678", "uncertain", "", "", "", "", ladykillers],
          ["9645", "none", "", "", "", "", ""]
        ),
      });

      expect(exitCode).toBe(0);
      expect(await tmdbOfTitles()).toEqual([
        [1234, "movie", 1092, "/third-man.jpg"],
        // TMDB has no poster for it.
        [4411, "tv", 2021, null],
        [5678, null, null, null],
        [9645, null, null, null],
      ]);
    });

    it("should rank a poster salvaged from the website above an automatic match, keeping the match only where it has the same poster", async () => {
      await loadStagingFixture(db, withTitles, {
        titles: [
          websiteTitle(1234, "THE THIRD MAN", "/third-man-website.jpg"),
          websiteTitle(4411, "HAMLET", "/hamlet.jpg"),
          websiteTitle(5678, "THE LADYKILLERS", "/ladykillers.jpg"),
        ],
      });

      const { exitCode, report } = await runTransform({
        [tmdbMatches]: file(
          ["1234", "automatic", "movie", "1092", "/third-man.jpg", "en", ""],
          ["5678", "automatic", "movie", "5506", "/ladykillers.jpg", "en", ""]
        ),
      });

      expect(exitCode).toBe(0);
      expect(await tmdbOfTitles()).toEqual([
        // The match has another poster, so it may be another film.
        [1234, null, null, "/third-man-website.jpg"],
        [4411, null, null, "/hamlet.jpg"],
        [5678, "movie", 5506, "/ladykillers.jpg"],
        [9645, null, null, null],
      ]);
      expect(report.tables).toContainEqual(
        expect.objectContaining({ source: "website.titles", read: 3, written: 3, balanced: true })
      );
    });

    it("should count a website title under a clashing Title number as dropped, even when the Title's automatic match has its poster", async () => {
      // The website named it apart from the shop, so nothing of it is salvaged, though TMDB's
      // match gives the Title the same poster.
      await loadStagingFixture(db, withTitles, {
        titles: [websiteTitle(5678, "LADYKILLERS", "/ladykillers.jpg")],
      });

      const { exitCode, report } = await runTransform({
        [tmdbMatches]: file(["5678", "automatic", "movie", "5506", "/ladykillers.jpg", "en", ""]),
      });

      expect(exitCode).toBe(0);
      expect(await tmdbOfTitles()).toContainEqual([5678, "movie", 5506, "/ladykillers.jpg"]);
      expect(report.tables).toContainEqual({
        source: "website.titles",
        target: "public.title",
        read: 1,
        written: 0,
        dropped: { "Title number is a different film in the shop": 1 },
        rejected: {},
        difference: 0,
        balanced: true,
      });
    });

    // A reviewer's decision replaces the seeder's row for the Title, so it outranks an automatic
    // match by being the only row: two rows of one Title contradict each other.
    it("should rank a reviewer's decision above a poster salvaged from the website, even one saying none of the candidates is the Title", async () => {
      await loadStagingFixture(db, withTitles, {
        titles: [
          websiteTitle(1234, "THE THIRD MAN", "/third-man-website.jpg"),
          websiteTitle(4411, "HAMLET", "/hamlet.jpg"),
          websiteTitle(5678, "THE LADYKILLERS", "/ladykillers.jpg"),
        ],
      });

      const { exitCode, report } = await runTransform({
        [tmdbMatches]: file(
          ["1234", "confirmed", "movie", "1092", "/third-man.jpg", "en", ""],
          ["4411", "confirmed", "", "", "", "", ladykillers],
          ["5678", "confirmed", "movie", "5506", "/ladykillers.jpg", "en", ladykillers]
        ),
      });

      expect(exitCode).toBe(0);
      expect(await tmdbOfTitles()).toEqual([
        [1234, "movie", 1092, "/third-man.jpg"],
        [4411, null, null, null],
        [5678, "movie", 5506, "/ladykillers.jpg"],
        [9645, null, null, null],
      ]);
      expect(report.tables).toContainEqual({
        source: "website.titles",
        target: "public.title",
        read: 3,
        written: 1,
        dropped: { "A reviewer's TMDB decision outranks it": 2 },
        rejected: {},
        difference: 0,
        balanced: true,
      });
    });

    it("should apply the file without calling TMDB", async () => {
      await loadStagingFixture(db, withTitles);
      const fetch = jest
        .spyOn(globalThis, "fetch")
        .mockRejectedValue(new Error("transform must not reach the network"));

      try {
        const { exitCode } = await runTransform({
          [tmdbMatches]: file(["1234", "automatic", "movie", "1092", "/third-man.jpg", "en", ""]),
        });

        expect(exitCode).toBe(0);
        expect(fetch).not.toHaveBeenCalled();
      } finally {
        fetch.mockRestore();
      }
    });

    describe("for Titles with no Language", () => {
      /**
       * Titles 1234, 4411 and 5678, with a DVD Release each for 1234 and 5678, 10 and 20, and
       * Languages, most with ISO codes.
       */
      function withLanguages(spoken: StagingRow[]) {
        return loadStagingFixture(
          db,
          {
            certification: legacyCertifications,
            title: [
              legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
              legacyTitle({ titleid: 4411, title1: "HAMLET" }),
              legacyTitle({ titleid: 5678, title1: "THE LADYKILLERS" }),
            ],
            format: legacyFormats,
            release: [
              legacyRelease({ releaseid: 10, titleid: 1234 }),
              legacyRelease({ releaseid: 20, titleid: 5678 }),
            ],
            language: [
              ...legacyLanguages,
              legacyLanguage("MN", "Mandarin"),
              legacyLanguage("CN", "Cantonese"),
            ],
            spoken,
          },
          {
            languages: [
              websiteLanguage(1, "English", "en"),
              websiteLanguage(2, "French", "fr"),
              websiteLanguage(3, "German", "de"),
              // ISO 639-1 doesn't tell these apart.
              websiteLanguage(4, "Mandarin", "zh"),
              websiteLanguage(5, "Cantonese", "zh"),
            ],
          }
        );
      }

      /** Each Title's Languages, as [Title number, Language code, main, from TMDB]. */
      async function titleLanguages() {
        const { rows } = await db.query(
          "select * from public.title_language order by title_number, language_code"
        );
        return rows.map((r) => [r.title_number, r.language_code, r.is_main, r.from_tmdb]);
      }

      it("should give a Title with no Language its TMDB match's original language as its main Language, leaving a Title with Languages untouched", async () => {
        await withLanguages([legacySpoken(1, 10, "GB")]);

        const { exitCode, report } = await runTransform({
          [tmdbMatches]: file(
            ["1234", "automatic", "movie", "1092", "", "de", ""],
            ["4411", "confirmed", "movie", "10549", "", "en", ""],
            ["5678", "automatic", "movie", "5506", "", "fr", ""]
          ),
        });

        expect(exitCode).toBe(0);
        expect(await titleLanguages()).toEqual([
          [1234, "GB", true, false],
          // A Title with no Releases has no Languages from them either.
          [4411, "GB", true, true],
          [5678, "FR", true, true],
        ]);
        expect(report.tables).toContainEqual(
          expect.objectContaining({ source: "legacy.spoken", read: 1, written: 1, balanced: true })
        );
      });

      it("should leave a Title without a Language when its original language matches no one Language, and report them by original language", async () => {
        await withLanguages([]);

        const { exitCode, report, summary } = await runTransform({
          [tmdbMatches]: file(
            // Japanese has no ISO code.
            ["1234", "automatic", "movie", "1092", "/third-man.jpg", "ja", ""],
            ["4411", "automatic", "movie", "10549", "", "zh", ""],
            ["5678", "automatic", "movie", "5506", "", "fr", ""]
          ),
        });

        expect(exitCode).toBe(0);
        expect(await titleLanguages()).toEqual([[5678, "FR", true, true]]);
        expect(report.tmdbMatches).toEqual({
          titlesWithMatch: 3,
          titlesWithPoster: 1,
          languagesFromTmdb: 1,
          unmatchedOriginalLanguages: { ja: 1, zh: 1 },
        });
        expect(summary).toContain(
          [
            "TMDB",
            "  3 Titles with a TMDB film or series",
            "  1 Title with a poster",
            "  1 Title with no Language given TMDB's original language",
            "  2 Titles whose original language matches no one Language, left without one: " +
              "ja (1), zh (1)",
          ].join("\n")
        );
      });
    });

    it("should accept a file a person wrote, with or without facts, deciding nothing for a Title the catalogue leaves out", async () => {
      // 4411 is confirmed as none of its candidates.
      await loadStagingFixture(db, withTitles);

      const { exitCode, report } = await runTransform({
        "junk-title-names.csv": "Name\ntc\n",
        [tmdbMatches]: file(
          ["1234", "automatic", "movie", "1092", "/third-man.jpg", "en", ""],
          ["5678", "Confirmed", "movie", "5506", "", "", ladykillers],
          ["4411", "confirmed", "", "", "", "", ladykillers],
          ["9645", "none", "", "", "", "", ""],
          ["5678", "confirmed", "movie", "5506", "", "", ""],
          ["", "", "", "", "", "", ""]
        ),
      });

      expect(report.invalidOverrides).toEqual([]);
      expect(exitCode).toBe(0);
      expect((await titles()).map((t) => t.title_number)).toEqual([
        1234, 4411, 5678,
      ]);
    });

    it.each([
      [
        "with no Status column",
        "Title number,Media type,TMDB ID,Poster path,Original language,Candidates\n1234,movie,1092,,,\n",
        [{ row: 1, problem: "No Status column" }],
      ],
      [
        "with a Status that isn't one",
        file(["1234", "probable", "movie", "1092", "", "", ""]),
        [{ row: 2, problem: 'Status "probable" is not confirmed, automatic, uncertain or none' }],
      ],
      [
        "with a match that isn't a film or series",
        file(["1234", "automatic", "person", "1092", "", "", ""]),
        [{ row: 2, problem: 'Media type "person" is not movie or tv' }],
      ],
      [
        "with an automatic match that names no film or series",
        file(["1234", "automatic", "", "", "", "", ""]),
        [{ row: 2, problem: 'Media type "" is not movie or tv' }],
      ],
      [
        "with a match with no TMDB ID",
        file(["1234", "confirmed", "movie", "", "", "", ""]),
        [{ row: 2, problem: 'TMDB ID "" is not a whole number' }],
      ],
      [
        "with a poster path that isn't TMDB's",
        file(["1234", "automatic", "movie", "1092", "https://example.com/third-man.jpg", "", ""]),
        [{ row: 2, problem: 'Poster path "https://example.com/third-man.jpg" is not a TMDB poster path' }],
      ],
      [
        "with a poster path that isn't at the root of TMDB's image server",
        file(["1234", "automatic", "movie", "1092", "/w500/third-man.jpg", "", ""]),
        [{ row: 2, problem: 'Poster path "/w500/third-man.jpg" is not a TMDB poster path' }],
      ],
      [
        "with an original language that isn't a two-letter code",
        file(["1234", "automatic", "movie", "1092", "", "English", ""]),
        [{ row: 2, problem: 'Original language "English" is not a two-letter code' }],
      ],
      [
        "with an uncertain match that names a film",
        file(["5678", "uncertain", "movie", "5506", "", "", ladykillers]),
        [
          {
            row: 2,
            problem:
              "Status uncertain names no TMDB film or series, so Media type, TMDB ID, Poster path and Original language must be blank",
          },
        ],
      ],
      [
        "with an uncertain match with no candidates",
        file(["5678", "uncertain", "", "", "", "", ""]),
        [{ row: 2, problem: "An uncertain match has no Candidates" }],
      ],
      [
        "with candidates that aren't TMDB candidates",
        file(["5678", "uncertain", "", "", "", "", '[{"id":5506}]']),
        [{ row: 2, problem: "Candidates is not a list of TMDB candidates" }],
      ],
      [
        "naming a Title that doesn't exist",
        file(["99", "none", "", "", "", "", ""]),
        [{ row: 2, problem: "Title 99 does not exist" }],
      ],
      [
        "with contradictory rows",
        file(
          ["1234", "automatic", "movie", "1092", "", "", ""],
          ["1234", "none", "", "", "", "", ""]
        ),
        [
          { row: 2, problem: "Contradicts row 3" },
          { row: 3, problem: "Contradicts row 2" },
        ],
      ],
    ])(
      "should fail the run on a TMDB override file %s, naming the file and row",
      async (_, content, problems) => {
        await loadStagingFixture(db, withTitles);

        const { exitCode, report, summary } = await runTransform({ [tmdbMatches]: content });

        expect(exitCode).toBe(1);
        const invalidOverrides = problems.map((p) => ({ file: tmdbMatches, ...p }));
        expect(report.invalidOverrides).toEqual(invalidOverrides);
        const [first] = invalidOverrides;
        expect(summary).toContain(`  ${first.file} row ${first.row}: ${first.problem}`);
      }
    );
  });

  describe("Case and spacing collisions", () => {
    const collisionList = "review-lists/developer/case-and-spacing-collisions.csv";

    it("should make lookup rows whose codes collide once trimmed and uppercased one row, with the first row's values, and list them for the developer", async () => {
      await loadStagingFixture(db, {
        ...withCopies([], {
          title: [
            legacyTitle({ titleid: 9, title1: "THE LADYKILLERS" }),
            legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
            legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
          ],
        }),
        certification: [
          ...legacyCertifications,
          legacyCertification("pg ", "Parental guidance"),
        ],
        category: [
          legacyCategory("ac ", "action"),
          legacyCategory("AC", "Action"),
          legacyCategory("Ac", "Action (old)"),
          legacyCategory("DR", "Drama"),
        ],
        titlecategory: [
          legacyTitleCategory(1, 9, "ac ", 1),
          legacyTitleCategory(2, 1234, "AC", 1),
          legacyTitleCategory(3, 5678, "Ac", 1),
        ],
      });

      const { exitCode, report, summary, reviewLists } = await runTransform();

      expect(exitCode).toBe(0);
      const { rows: categories } = await db.query(
        "select description from public.category order by id"
      );
      expect(categories).toEqual([{ description: "Action" }, { description: "Drama" }]);
      const { rows: links } = await db.query(
        `select t.title_number, c.description
           from public.title_category t
           join public.category c on c.id = t.category_id
          order by t.title_number`
      );
      expect(links).toEqual([
        { title_number: 9, description: "Action" },
        { title_number: 1234, description: "Action" },
        { title_number: 5678, description: "Action" },
      ]);
      expect(report.tables).toContainEqual(
        expect.objectContaining({
          source: "legacy.category",
          written: 2,
          dropped: { "Duplicate Category code once trimmed and uppercased": 2 },
          balanced: true,
        })
      );
      // Each legacy row as it was, the one whose values were kept first.
      expect(parseCsv(reviewLists[collisionList])).toEqual([
        ["Lookup", "Code", "Legacy rows", "Default", "Decision"],
        [
          "Certification",
          "PG",
          [
            '{"description": "PG", "certificationid": "PG"}',
            '{"description": "Parental guidance", "certificationid": "pg "}',
          ].join("\n"),
          '"PG"',
          "",
        ],
        [
          "Category",
          "AC",
          [
            '{"categoryid": "AC", "description": "Action"}',
            '{"categoryid": "Ac", "description": "Action (old)"}',
            '{"categoryid": "ac ", "description": "action"}',
          ].join("\n"),
          '"AC"',
          "",
        ],
      ]);
      expect(summary).toContain(`  ${collisionList}: 2 rows, for the developer`);
    });

    it.each([
      [
        "Format",
        {
          format: [...legacyFormats, legacyFormat("dvd ", "DVD (old)")],
          release: [legacyRelease({ releaseid: 10, titleid: 1234 })],
        },
      ],
      ["Language", { language: [...legacyLanguages, legacyLanguage("Gb", "english")] }],
    ])(
      "should list a %s collision too",
      async (lookup, fixture) => {
        await loadStagingFixture(db, withCopies([], fixture));

        const { exitCode, reviewLists } = await runTransform();

        expect(exitCode).toBe(0);
        expect(
          parseCsv(reviewLists[collisionList])
            .slice(1)
            .map(([kind]) => kind)
        ).toEqual([lookup]);
      }
    );

    it("should not list a collision of codes the catalogue leaves out", async () => {
      await loadStagingFixture(
        db,
        withCopies([], {
          // Neither Format has a Release.
          format: [legacyFormat("VHS"), legacyFormat("vhs ")],
          release: [],
        })
      );

      const { exitCode, reviewLists } = await runTransform();

      expect(exitCode).toBe(0);
      expect(parseCsv(reviewLists[collisionList])).toHaveLength(1);
    });
  });

  it("should give the same result when run twice", async () => {
    await loadStagingFixture(db, {
      certification: [...legacyCertifications, legacyCertification("pg ")],
      title: [
        legacyTitle({ titleid: 1 }),
        legacyTitle({ titleid: 2, title1: null }),
        legacyTitle({ titleid: 3, certificationid: "uc" }),
        legacyTitle({ titleid: 4, title1: " the third man" }),
      ],
      format: [...legacyFormats, legacyFormat("dvd ")],
      release: [
        legacyRelease({ releaseid: 1, titleid: 1, formatid: "DVD" }),
        legacyRelease({ releaseid: 2, titleid: 1, formatid: "dvd" }),
        legacyRelease({ releaseid: 3, titleid: 2, formatid: "DVD" }),
        legacyRelease({ releaseid: 4, titleid: 3, formatid: "BR" }),
      ],
      status: legacyStatuses,
      item: [
        legacyItem({ itemid: "1-XA", releaseid: 1 }),
        legacyItem({ itemid: "1-XB", releaseid: 2, locationid: "HI" }),
        legacyItem({ itemid: "1-xb", releaseid: 1, locationid: "DE" }),
        legacyItem({ itemid: "2-XA", releaseid: 3, locationid: "DE" }),
        legacyItem({ itemid: "3-XA", releaseid: 4, statusid: "DA" }),
        legacyItem({ itemid: "1-XC", releaseid: 1 }),
      ],
      itemaudit: [legacyItemAudit("1-XA"), legacyItemAudit("3-XZ")],
      rental: [
        legacyRental("1-XA"),
        legacyRental("1-xb"),
        legacyRental("3-XZ"),
        legacyRental("2-XA"),
        legacyRental("9-XA"),
      ],
      rent: [legacyRent("1"), legacyRent("3"), legacyRent("7")],
      language: [...legacyLanguages, legacyLanguage("gb ")],
      spoken: [
        legacySpoken(1, 1, "GB"),
        legacySpoken(2, 1, "FR", false),
        legacySpoken(3, 2, "FR"),
        legacySpoken(4, 3, "GB"),
        legacySpoken(5, 77, "GB"),
      ],
      category: [...legacyCategories, legacyCategory("dr ", "Dramas")],
      titlecategory: [
        legacyTitleCategory(1, 1, "WA", 2),
        legacyTitleCategory(2, 1, "dr", null),
        legacyTitleCategory(3, 1, "DR", 1),
        legacyTitleCategory(4, 3, "bi", 1),
        legacyTitleCategory(5, 3, "%#", 2),
        legacyTitleCategory(6, 2, "TC", 1),
        legacyTitleCategory(7, 77, "AA", 1),
      ],
      country: [...legacyCountries, legacyCountry("us ", "USA")],
      nationality: [
        legacyNationality(1, 1, "GB"),
        legacyNationality(2, 1, "gb"),
        legacyNationality(3, 3, "us"),
        legacyNationality(4, 77, "FR"),
      ],
      role: legacyRoles,
      person: [
        legacyPerson(1, "ORSON ", "WELLES"),
        legacyPerson(2, "orson", "welles "),
        legacyPerson(3, null, " "),
        legacyPerson(4, "CAROL", "REED"),
        legacyPerson(5, "DAVID", "LEAN"),
      ],
      titleperson: [
        legacyTitlePerson(1, 1, 1, 2, 2),
        legacyTitlePerson(2, 1, 1, 2, 1),
        legacyTitlePerson(3, 1, 2, 3, 3),
        legacyTitlePerson(4, 1, 0, 2, 3),
        legacyTitlePerson(5, 77, 4, 1, 1),
        legacyTitlePerson(6, 1, 3, 12, 4),
      ],
      member: [
        legacyMember({ memberid: 1, forenames: " ", joindate: "1967-12-31 00:00:00" }),
        legacyMember({ memberid: 2, cardid: 64183, specterms: 0, showoverdues: 0 }),
        legacyMember({ memberid: 3, cardid: 64183 }),
      ],
      member_rental: [
        legacyMemberRental({ rentalid: 1, itemid: "1-XA", memberid: 1, ...outRecently, indate: null }),
        legacyMemberRental({ rentalid: 2, itemid: "1-xb", memberid: 2, indate: "2012-03-01 10:00:00" }),
        legacyMemberRental({ rentalid: 3, itemid: "1-XZ", memberid: 2, indate: null }),
        legacyMemberRental({ rentalid: 4, itemid: "9-XA", memberid: 1 }),
        legacyMemberRental({ rentalid: 5, itemid: "1-XA", memberid: 9 }),
        legacyMemberRental({ rentalid: 6, itemid: "3-XA", memberid: 3 }),
        // Open since 2012, so on the Shelf checks list.
        legacyMemberRental({ rentalid: 7, itemid: "1-XC", memberid: 1, indate: null }),
      ],
    });

    function everythingOut() {
      const queries = [
        "select * from public.certification order by code",
        "select * from public.title order by title_number",
        "select * from public.format order by code",
        "select * from public.release order by id",
        "select * from public.copy_state order by code",
        "select * from public.copy order by id",
        "select * from public.language order by code",
        "select * from public.title_language order by title_number, language_code",
        "select * from public.category order by id",
        "select * from public.title_category order by title_number, position",
        "select * from public.country order by code",
        "select * from public.title_country order by title_number, country_code",
        "select * from public.role order by id",
        "select * from public.person order by id",
        "select * from public.credit order by title_number, person_id, role_id",
        "select * from public.title_merge order by old_title_number",
        "select * from shop.member order by id",
        "select * from shop.rental order by id",
        "select * from pipeline.rejected_row order by id",
        "select * from pipeline.dropped_row order by id",
        "select * from pipeline.review_list_row order by id",
      ];
      return Promise.all(queries.map(async (q) => (await db.query(q)).rows));
    }

    const first = await runTransform();
    const firstOut = await everythingOut();
    const second = await runTransform();

    expect(await everythingOut()).toEqual(firstOut);
    expect(first.report.copyLabelCollisions).toHaveLength(1);
    expect(first.report.reviewLists).toContainEqual(
      expect.objectContaining({ title: "Language disagreements", rows: 1 })
    );
    expect(first.report.reviewLists).toContainEqual(
      expect.objectContaining({ title: "Placeholder lookups", rows: 2 })
    );
    expect(first.report.reviewLists).toContainEqual(
      expect.objectContaining({ title: "Duplicate credits", rows: 1 })
    );
    expect(first.report.reviewLists).toContainEqual(
      expect.objectContaining({ title: "Possible duplicate people", rows: 2 })
    );
    expect(first.report.reviewLists).toContainEqual(
      expect.objectContaining({ title: "Possible duplicate Titles", rows: 2 })
    );
    expect(first.report.reviewLists).toContainEqual(
      expect.objectContaining({ title: "Case and spacing collisions", rows: 4 })
    );
    expect(second.reviewLists).toEqual(first.reviewLists);
    expect([
      second.report.tables,
      second.report.checks,
      second.report.copyLabelCollisions,
      second.report.popularity,
      second.report.categories,
      second.report.credits,
      second.report.members,
      second.report.rentals,
    ]).toEqual([
      first.report.tables,
      first.report.checks,
      first.report.copyLabelCollisions,
      first.report.popularity,
      first.report.categories,
      first.report.credits,
      first.report.members,
      first.report.rentals,
    ]);
    expect(first.report.rentals).toMatchObject({ count: 4, out: 1, neverReturned: 1 });
    expect(first.report.reviewLists).toContainEqual(
      expect.objectContaining({ title: "Shelf checks", rows: 1 })
    );
  });

  describe("Website salvage", () => {
    async function posters() {
      const { rows } = await db.query(
        "select title_number, tmdb_poster_path from public.title order by title_number"
      );
      return rows.map((r) => [r.title_number, r.tmdb_poster_path]);
    }

    it("should give a Title the website's TMDB poster path under its Title number when the names match, ignoring case, spacing and punctuation", async () => {
      await loadStagingFixture(
        db,
        {
          certification: legacyCertifications,
          title: [
            legacyTitle({ titleid: 1234, title1: "KON-TIKI" }),
            legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
          ],
        },
        {
          titles: [
            websiteTitle(1234, "Kon Tiki", "/kon-tiki.jpg"),
            websiteTitle(5678, "BRIEF ENCOUNTER", null),
          ],
        }
      );

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await posters()).toEqual([
        [1234, "/kon-tiki.jpg"],
        [5678, null],
      ]);
      expect(report.tables).toContainEqual({
        source: "website.titles",
        target: "public.title",
        read: 2,
        written: 1,
        dropped: { "No TMDB poster path": 1 },
        rejected: {},
        difference: 0,
        balanced: true,
      });
    });
    it("should salvage nothing under a clashing Title number, where the website has a different film", async () => {
      // The website was edited apart from the shop: its 1234 is now a different film.
      await loadStagingFixture(
        db,
        {
          certification: legacyCertifications,
          title: [
            legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
            legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
          ],
        },
        {
          titles: [
            websiteTitle(1234, "SPEED", "/speed.jpg"),
            websiteTitle(5678, "BRIEF ENCOUNTER (1945)", "/brief-encounter.jpg"),
          ],
        }
      );

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await posters()).toEqual([
        [1234, null],
        [5678, null],
      ]);
      expect(report.tables).toContainEqual(
        expect.objectContaining({
          source: "website.titles",
          written: 0,
          dropped: { "Title number is a different film in the shop": 2 },
          balanced: true,
        })
      );
      expect(summary).toContain(
        [
          "  website.titles -> public.title",
          "    read 2, written 0, dropped 2, rejected 0: ok",
          "    dropped 2: Title number is a different film in the shop",
        ].join("\n")
      );
    });

    it("should salvage nothing under a Title number the catalogue has no Title for", async () => {
      // 9645 is a junk Title with no Copies, so it is dropped; legacy has no Title 4411.
      await loadStagingFixture(
        db,
        {
          certification: legacyCertifications,
          title: [
            legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
            legacyTitle({ titleid: 9645, title1: "tc" }),
          ],
        },
        {
          titles: [
            websiteTitle(9645, "TC", "/tc.jpg"),
            websiteTitle(4411, "HAMLET", "/hamlet.jpg"),
          ],
        }
      );

      const { exitCode, report } = await runTransform({
        "junk-title-names.csv": "Name\ntc\n",
      });

      expect(exitCode).toBe(0);
      expect(await posters()).toEqual([[1234, null]]);
      expect(report.tables).toContainEqual(
        expect.objectContaining({
          source: "website.titles",
          written: 0,
          dropped: { "Title number is not a Title in the catalogue": 2 },
          balanced: true,
        })
      );
    });
    it("should reject a poster path that isn't a file path on TMDB's image server", async () => {
      await loadStagingFixture(
        db,
        {
          certification: legacyCertifications,
          title: [legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" })],
        },
        {
          titles: [
            websiteTitle(1234, "THE THIRD MAN", "https://image.tmdb.org/t/p/w500/third-man.jpg"),
          ],
        }
      );

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await posters()).toEqual([[1234, null]]);
      expect(await rejects()).toEqual([
        {
          source_table: "website.titles",
          source_key: "1234",
          reason: "TMDB poster path is not a file path on TMDB's image server",
        },
      ]);
      expect(report.tables).toContainEqual(
        expect.objectContaining({ source: "website.titles", written: 0, balanced: true })
      );
    });
    it("should copy the website's News and Featured items as they are", async () => {
      await loadStagingFixture(
        db,
        {},
        {
          news: [
            websiteNews({
              id: 3,
              title: "Quiz night",
              content: "  Film quiz at the Lazy Dog, first Tuesday of the month.\n",
              button_title: "Book a table",
              button_link: "https://example.com/quiz",
              created_at: "2025-03-08T23:11:51.000Z",
              updated_at: "2025-07-24T00:44:22.880Z",
            }),
            websiteNews({ id: 1 }),
          ],
          featured: [
            websiteFeatured(2, "There's always music in the air..."),
            websiteFeatured(7, null),
          ],
        }
      );

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      const { rows: news } = await db.query("select * from public.news_item order by id");
      expect(news).toEqual([
        {
          id: 1,
          title: "Open late on Fridays",
          content: "We're now open until 10pm every Friday.",
          button_title: null,
          button_link: null,
          created_at: new Date("2025-03-25T06:39:23.884Z"),
          updated_at: new Date("2025-03-25T06:39:23.884Z"),
        },
        {
          id: 3,
          title: "Quiz night",
          content: "  Film quiz at the Lazy Dog, first Tuesday of the month.\n",
          button_title: "Book a table",
          button_link: "https://example.com/quiz",
          created_at: new Date("2025-03-08T23:11:51.000Z"),
          updated_at: new Date("2025-07-24T00:44:22.880Z"),
        },
      ]);
      const { rows: featured } = await db.query("select * from public.featured_item order by id");
      expect(featured).toEqual([
        {
          id: "2",
          description: "There's always music in the air...",
          created_at: new Date("2025-03-25T06:39:23.884Z"),
          updated_at: new Date("2025-07-24T00:44:22.880Z"),
        },
        {
          id: "7",
          description: null,
          created_at: new Date("2025-03-25T06:39:23.884Z"),
          updated_at: new Date("2025-07-24T00:44:22.880Z"),
        },
      ]);
      expect(report.tables).toContainEqual(
        expect.objectContaining({ source: "website.news", target: "public.news_item", read: 2, written: 2, balanced: true })
      );
      expect(report.tables).toContainEqual(
        expect.objectContaining({ source: "website.featured", target: "public.featured_item", read: 2, written: 2, balanced: true })
      );
    });
    it("should number a new News item and Featured item after every website one", async () => {
      await loadStagingFixture(
        db,
        {},
        {
          news: [websiteNews({ id: 3 }), websiteNews({ id: 1 })],
          featured: [websiteFeatured(7, "Our picks"), websiteFeatured(2, null)],
        }
      );
      expect((await runTransform()).exitCode).toBe(0);

      // What load copies to the target, so items Staff post there are numbered after them too.
      const { rows: sequences } = await db.query(
        `select sequencename, last_value from pg_sequences
          where schemaname = 'public' and sequencename in ('news_item_id_seq', 'featured_item_id_seq')
          order by sequencename`
      );
      expect(sequences).toEqual([
        { sequencename: "featured_item_id_seq", last_value: "7" },
        { sequencename: "news_item_id_seq", last_value: "3" },
      ]);
      const { rows: news } = await db.query(
        `insert into public.news_item (title, content, created_at)
         values ('Halloween double bill', 'Two tiny screenings on the 31st.', now())
         returning id`
      );
      expect(news).toEqual([{ id: 4 }]);
      const { rows: featured } = await db.query(
        `insert into public.featured_item (description, created_at)
         values ('Spooky season', now())
         returning id`
      );
      expect(featured).toEqual([{ id: "8" }]);
    });
    it("should leave Featured Titles empty, for Staff to pick in the admin", async () => {
      await loadStagingFixture(
        db,
        { certification: legacyCertifications, title: [legacyTitle({ titleid: 1234 })] },
        { featured: [websiteFeatured(2, "Our picks")] }
      );

      expect((await runTransform()).exitCode).toBe(0);
      const { rows } = await db.query("select * from public.featured_title");
      expect(rows).toEqual([]);
    });
    it("should give Languages the website's ISO 639-1 codes, matched by name ignoring case and spacing, and report those left without one", async () => {
      await loadStagingFixture(
        db,
        { language: [...legacyLanguages, legacyLanguage("CN", "Cantonese")] },
        {
          languages: [
            websiteLanguage(1, "english", "en"),
            websiteLanguage(2, " French ", "fr"),
            // Another of the same name, with a different code, after the first.
            websiteLanguage(3, "French", "fy"),
            websiteLanguage(4, "Japanese", " JA"),
            websiteLanguage(5, "German", null),
            websiteLanguage(6, "Chinese", "zh"),
            websiteLanguage(7, "Spanish", "spa"),
          ],
        }
      );

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(0);
      const { rows } = await db.query(
        "select code, iso_639_1_code from public.language order by code"
      );
      expect(rows.map((r) => [r.code, r.iso_639_1_code])).toEqual([
        ["CN", null],
        ["ES", null],
        ["FR", "fr"],
        ["GB", "en"],
        ["GE", null],
        ["JA", "ja"],
      ]);
      expect(await rejects()).toEqual([
        {
          source_table: "website.languages",
          source_key: "7",
          reason: "ISO 639-1 code is not two letters",
        },
      ]);
      expect(report.tables).toContainEqual({
        source: "website.languages",
        target: "public.language",
        read: 7,
        written: 3,
        dropped: {
          "Another website Language of the same name has a different ISO code": 1,
          "No ISO code": 1,
          "No Language of that name": 1,
        },
        rejected: { "ISO 639-1 code is not two letters": 1 },
        difference: 0,
        balanced: true,
      });
      // Countries are keyed by their ISO codes already, so none is reported.
      expect(report.withoutIsoCode).toEqual({ languages: ["CN", "ES", "GE"] });
      expect(summary).toContain(
        [
          "ISO codes from the website",
          "  3 Languages with no ISO 639-1 code: CN, ES, GE",
          "",
          "TMDB",
        ].join("\n")
      );
    });

    it("should fail reconciliation when a salvaged poster is not on its Title", async () => {
      await loadStagingFixture(
        db,
        {
          certification: legacyCertifications,
          title: [legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" })],
        },
        { titles: [websiteTitle(1234, "THE THIRD MAN", "/third-man.jpg")] }
      );
      expect((await runTransform()).exitCode).toBe(0);

      await db.query("update public.title set tmdb_poster_path = null");
      const broken = await reconcile(db, new Date());

      expect(broken.passed).toBe(false);
      expect(broken.tables).toContainEqual(
        expect.objectContaining({
          source: "website.titles",
          written: 0,
          difference: 1,
          balanced: false,
        })
      );
    });
  });

  describe("Members", () => {
    async function members() {
      const { rows } = await db.query("select * from shop.member order by id");
      return rows;
    }

    it("should carry every Member over with their details, keyed by their legacy ID", async () => {
      await loadStagingFixture(db, {
        member: [
          legacyMember({
            memberid: 1042,
            cardid: 1042,
            forenames: "Holly",
            surname: "Martins",
            address: "Flat 2\r\n15 Stadtpark Road\r\nBristol",
            hometel: "0117 496 0123",
            worktel: "0117 496 0456",
            mobile: "07700 900123",
            email: "holly.martins@example.com",
            joindate: "1999-04-01 00:00:00",
            addrdate: "2024-05-12 14:30:00",
            emaildate: "2019-01-20 09:15:00",
            studentdate: "2001-06-30 00:00:00",
            specterms: -1,
            showoverdues: 1,
          }),
        ],
      });

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect(await members()).toEqual([
        {
          id: 1042,
          member_number: 1042,
          forenames: "Holly",
          surname: "Martins",
          address: "Flat 2\r\n15 Stadtpark Road\r\nBristol",
          home_phone: "0117 496 0123",
          work_phone: "0117 496 0456",
          mobile_phone: "07700 900123",
          email: "holly.martins@example.com",
          join_date: "1999-04-01",
          address_confirmed_date: "2024-05-12",
          email_confirmed_date: "2019-01-20",
          student_until: "2001-06-30",
          special_terms_pence: null,
          left_off_overdue_report: false,
        },
      ]);
    });

    it("should store blank names, address, phones and email as none, trimming the rest", async () => {
      await loadStagingFixture(db, {
        member: [
          legacyMember({
            memberid: 7,
            forenames: " ",
            surname: "",
            address: " \r\n",
            hometel: "",
            worktel: " ",
            mobile: "\t",
            email: "  ",
          }),
          legacyMember({
            memberid: 8,
            forenames: " Anna ",
            surname: "Schmidt\r\n",
            address: "\r\n3 Josefstadt Lane\r\nBristol ",
            hometel: " 0117 496 0789",
            worktel: "0117 496 0790 ",
            mobile: " 07700 900456 ",
            email: "anna.schmidt@example.com ",
          }),
        ],
      });

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect(
        (await members()).map((m) => [
          m.id,
          m.forenames,
          m.surname,
          m.address,
          m.home_phone,
          m.work_phone,
          m.mobile_phone,
          m.email,
        ])
      ).toEqual([
        [7, null, null, null, null, null, null, null],
        [
          8,
          "Anna",
          "Schmidt",
          "3 Josefstadt Lane\r\nBristol",
          "0117 496 0789",
          "0117 496 0790",
          "07700 900456",
          "anna.schmidt@example.com",
        ],
      ]);
    });

    it("should treat the legacy 1967-12-31 join date as unknown", async () => {
      await loadStagingFixture(db, {
        member: [
          legacyMember({ memberid: 1, joindate: "1967-12-31 00:00:00" }),
          legacyMember({ memberid: 2, joindate: "1968-01-01 00:00:00" }),
          legacyMember({ memberid: 3, joindate: null }),
        ],
      });

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect((await members()).map((m) => [m.id, m.join_date])).toEqual([
        [1, null],
        [2, "1968-01-01"],
        [3, null],
      ]);
    });

    it("should take each Member's Member number from legacy `CardId`, where it differs from their ID", async () => {
      await loadStagingFixture(db, {
        member: [
          legacyMember({ memberid: 5, cardid: 5 }),
          legacyMember({ memberid: 6, cardid: 64183 }),
          legacyMember({ memberid: -12, cardid: -64184 }),
        ],
      });

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect((await members()).map((m) => [m.id, m.member_number])).toEqual([
        [-12, -64184],
        [5, 5],
        [6, 64183],
      ]);
    });

    it("should let Members share an email", async () => {
      await loadStagingFixture(db, {
        member: [
          legacyMember({ memberid: 1, forenames: "Holly", email: "martins@example.com" }),
          legacyMember({ memberid: 2, forenames: "Anna", email: "martins@example.com" }),
        ],
      });

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect((await members()).map((m) => [m.forenames, m.email])).toEqual([
        ["Holly", "martins@example.com"],
        ["Anna", "martins@example.com"],
      ]);
    });

    it.each([
      [-1, null],
      [-2.5, null],
      [0, 0],
      [1, 100],
      [2.99, 299],
      [null, null],
    ])(
      "should carry legacy Special terms of %p over as %p pence, where only 0 or more is a price",
      async (specterms, pence) => {
        await loadStagingFixture(db, {
          member: [legacyMember({ memberid: 1, specterms })],
        });

        const run = await runTransform();

        expect(run.exitCode).toBe(0);
        expect((await members()).map((m) => m.special_terms_pence)).toEqual([pence]);
      }
    );

    it("should leave the Members the old system left off the overdue report off it", async () => {
      await loadStagingFixture(db, {
        member: [
          legacyMember({ memberid: 1, showoverdues: 0 }),
          legacyMember({ memberid: 2, showoverdues: 1 }),
          legacyMember({ memberid: 3, showoverdues: null }),
        ],
      });

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect((await members()).map((m) => [m.id, m.left_off_overdue_report])).toEqual([
        [1, true],
        [2, false],
        [3, true],
      ]);
    });

    it("should reject a Member whose Member number is another Member's, or who has none, with a reason", async () => {
      await loadStagingFixture(db, {
        member: [
          legacyMember({ memberid: 1, cardid: 500 }),
          legacyMember({ memberid: 2, cardid: 500 }),
          legacyMember({ memberid: 3, cardid: 3 }),
          legacyMember({ memberid: 4, cardid: null }),
        ],
      });

      const { report, summary } = await runTransform();

      expect((await members()).map((m) => [m.id, m.member_number])).toEqual([
        [1, 500],
        [3, 3],
      ]);
      expect(await rejects()).toEqual([
        {
          source_table: "legacy.member",
          source_key: "2",
          reason: "Member number is another Member's",
        },
        {
          source_table: "legacy.member",
          source_key: "4",
          reason: "Member has no Member number",
        },
      ]);
      expect(report.tables).toContainEqual({
        source: "legacy.member",
        target: "shop.member",
        read: 4,
        written: 2,
        dropped: {},
        rejected: {
          "Member has no Member number": 1,
          "Member number is another Member's": 1,
        },
        difference: 0,
        balanced: true,
      });
      expect(summary).toContain(
        [
          "  legacy.member -> shop.member",
          "    read 4, written 2, dropped 0, rejected 2: ok",
        ].join("\n")
      );
    });

    it("should report how many Members there are, with a Member number other than their ID, with Special terms and left off the overdue report", async () => {
      await loadStagingFixture(db, {
        member: [
          legacyMember({ memberid: 1 }),
          legacyMember({ memberid: 2, cardid: 64183, specterms: 0 }),
          legacyMember({ memberid: 3, cardid: 64184, specterms: 2.5 }),
          legacyMember({ memberid: 4, showoverdues: 0 }),
        ],
      });

      const { report, summary } = await runTransform();

      expect(report.members).toEqual({
        count: 4,
        memberNumberNotId: 2,
        withSpecialTerms: 2,
        leftOffOverdueReport: 1,
        owing: 0,
        inCredit: 0,
        balancesSetByReview: 0,
      });
      expect(summary).toContain(
        [
          "Members",
          "  4 Members",
          "  2 with a Member number other than their legacy ID",
          "  2 with Special terms",
          "  1 left off the overdue report",
        ].join("\n")
      );
    });

    it("should number a new Member after every legacy one, whatever their Member number", async () => {
      await loadStagingFixture(db, {
        member: [legacyMember({ memberid: 1042 }), legacyMember({ memberid: 7, cardid: 64183 })],
      });
      expect((await runTransform()).exitCode).toBe(0);

      // What load copies to the target, so new Members there are numbered after them too.
      const { rows: sequences } = await db.query(
        `select last_value from pg_sequences
          where schemaname = 'shop' and sequencename = 'member_id_seq'`
      );
      expect(sequences).toEqual([{ last_value: "1042" }]);
      const { rows } = await db.query(
        `insert into shop.member (member_number, forenames, surname, left_off_overdue_report)
         values (64200, 'Anna', 'Schmidt', false)
         returning id`
      );

      expect(rows).toEqual([{ id: 1043 }]);
    });

    describe("hard checks", () => {
      const present = "Every legacy Member is present with the same Member number";
      const noPassword = 'No column in public or shop has a name containing "password"';

      it("should pass when every Member comes through with their Member number, and no column holds a password", async () => {
        await loadStagingFixture(db, {
          member: [
            legacyMember({ memberid: 1 }),
            legacyMember({ memberid: 2, cardid: 64183 }),
          ],
        });

        const { exitCode, report, summary } = await runTransform();

        expect(exitCode).toBe(0);
        for (const name of [present, noPassword]) {
          expect(report.checks).toContainEqual({
            name,
            passed: true,
            failures: 0,
            examples: [],
          });
          expect(summary).toContain(`ok    ${name}`);
        }
      });

      it("should fail the run when a legacy Member is rejected", async () => {
        await loadStagingFixture(db, {
          member: [
            legacyMember({ memberid: 1, cardid: 500 }),
            legacyMember({ memberid: 2, cardid: 500 }),
            legacyMember({ memberid: 3, cardid: null }),
          ],
        });

        const { exitCode, report, summary } = await runTransform();

        expect(exitCode).toBe(1);
        expect(report.checks).toContainEqual({
          name: present,
          passed: false,
          failures: 2,
          examples: ["2", "3"],
        });
        expect(summary).toContain(`FAIL  ${present}: 2 failing, e.g. 2, 3`);
      });

      it("should fail when a Member is missing or their Member number differs from legacy", async () => {
        await loadStagingFixture(db, {
          member: [
            legacyMember({ memberid: 1 }),
            legacyMember({ memberid: 2, cardid: 64183 }),
            legacyMember({ memberid: 3 }),
          ],
        });
        expect((await runTransform()).exitCode).toBe(0);

        await db.query("update shop.member set member_number = 2 where id = 2");
        await db.query("delete from shop.member where id = 3");
        const broken = await reconcile(db, new Date());

        expect(broken.passed).toBe(false);
        expect(broken.checks).toContainEqual({
          name: present,
          passed: false,
          failures: 2,
          examples: ["2", "3"],
        });
      });

      it("should fail when a column in public or shop has a name containing password", async () => {
        await loadStagingFixture(db, { member: [legacyMember({ memberid: 1 })] });
        expect((await runTransform()).exitCode).toBe(0);

        await db.query("begin");
        try {
          await db.query("alter table shop.member add column legacy_password text");
          await db.query('alter table public.title add column "PasswordHint" text');
          const broken = await reconcile(db, new Date());

          expect(broken.passed).toBe(false);
          expect(broken.checks).toContainEqual({
            name: noPassword,
            passed: false,
            failures: 2,
            examples: ["public.title.PasswordHint", "shop.member.legacy_password"],
          });
        } finally {
          await db.query("rollback");
        }
      });
    });
  });

  describe("Opening Balances", () => {
    async function balanceEntries() {
      const { rows } = await db.query(
        `select member_id, kind, amount_pence, occurred_at, note, rental_id
           from shop.balance_entry
          order by member_id, id`
      );
      return rows;
    }

    async function balances() {
      const { rows } = await db.query(
        "select member_id, balance_pence from shop.balance order by member_id"
      );
      return rows;
    }

    it("should carry a Member's legacy Balance over as one opening Balance entry, dated at the legacy data's as-of time and for no Rental", async () => {
      await loadStagingFixture(db, {
        member: [legacyMember({ memberid: 1042, balance: -12.5 })],
      });
      await recordAsOf(db, {
        time: "2026-07-15 09:30:00",
        takenFrom: "the latest Rental out-date",
      });

      const run = await runTransform();

      expect(run.exitCode).toBe(0);
      expect(await balanceEntries()).toEqual([
        {
          member_id: 1042,
          kind: "opening",
          amount_pence: -1250,
          // 09:30 in Bristol, in British Summer Time.
          occurred_at: new Date("2026-07-15T08:30:00Z"),
          note: null,
          rental_id: null,
        },
      ]);
      expect(await balances()).toEqual([{ member_id: 1042, balance_pence: -1250 }]);
    });

    it.each([
      ["owing", -2.9999999999999996, -300],
      ["in credit", 0.30000000000000004, 30],
      ["owing half a penny", -1.005, -101],
      ["in credit by half a penny", 1.005, 101],
      ["owing a typing error's worth", -59904.64, -5990464],
    ])(
      "should round a float Balance %s, legacy %p, to %p pence",
      async (_, balance, pence) => {
        await loadStagingFixture(db, {
          member: [legacyMember({ memberid: 1, balance })],
        });

        const run = await runTransform();

        expect(run.exitCode).toBe(0);
        expect((await balanceEntries()).map((e) => [e.kind, e.amount_pence])).toEqual([
          ["opening", pence],
        ]);
        expect(await balances()).toEqual([{ member_id: 1, balance_pence: pence }]);
      }
    );

    it.each([0, null, 0.004, -0.0049])(
      "should give a Member whose legacy Balance is %p, which is 0 in pence, no entry and a Balance of 0",
      async (balance) => {
        await loadStagingFixture(db, {
          member: [legacyMember({ memberid: 1, balance })],
        });

        const run = await runTransform();

        expect(run.exitCode).toBe(0);
        expect(await balanceEntries()).toEqual([]);
        expect(await balances()).toEqual([{ member_id: 1, balance_pence: 0 }]);
      }
    );

    it("should give a rejected Member no entry", async () => {
      await loadStagingFixture(db, {
        member: [
          legacyMember({ memberid: 1, cardid: 500, balance: -4 }),
          legacyMember({ memberid: 2, cardid: 500, balance: -7 }),
        ],
      });

      await runTransform();

      expect((await balanceEntries()).map((e) => [e.member_id, e.amount_pence])).toEqual([
        [1, -400],
      ]);
    });

    it("should report how many Members owe and how many are in credit", async () => {
      await loadStagingFixture(db, {
        member: [
          legacyMember({ memberid: 1, balance: -12.5 }),
          legacyMember({ memberid: 2, balance: -0.5 }),
          legacyMember({ memberid: 3, balance: 4 }),
          legacyMember({ memberid: 4, balance: 0.001 }),
          legacyMember({ memberid: 5, balance: null }),
        ],
      });

      const { report, summary } = await runTransform();

      expect(report.members).toMatchObject({ count: 5, owing: 2, inCredit: 1 });
      expect(summary).toContain(["  2 owing", "  1 in credit"].join("\n"));
    });

    describe("hard check", () => {
      const equalsLegacy =
        "Every Member's Balance equals their legacy Balance, in pence, or the reviewed amount in its place";

      it("should pass when every Member's Balance carries over", async () => {
        await loadStagingFixture(db, {
          member: [
            legacyMember({ memberid: 1, balance: -12.5 }),
            legacyMember({ memberid: 2, balance: 1.005 }),
            legacyMember({ memberid: 3, balance: 0 }),
            legacyMember({ memberid: 4, balance: null }),
          ],
        });

        const { exitCode, report, summary } = await runTransform();

        expect(exitCode).toBe(0);
        expect(report.checks).toContainEqual({
          name: equalsLegacy,
          passed: true,
          failures: 0,
          examples: [],
        });
        expect(summary).toContain(`ok    ${equalsLegacy}`);
      });

      it("should fail when a Member's Balance differs from their legacy Balance in pence", async () => {
        await loadStagingFixture(db, {
          member: [
            legacyMember({ memberid: 1, balance: -12.5 }),
            legacyMember({ memberid: 2, balance: -2.9999999999999996 }),
            legacyMember({ memberid: 3, balance: 0 }),
            legacyMember({ memberid: 4, balance: 7.25 }),
          ],
        });
        expect((await runTransform()).exitCode).toBe(0);

        await db.query(
          "update shop.balance_entry set amount_pence = -299 where member_id = 2"
        );
        await db.query(
          `insert into shop.balance_entry (member_id, kind, amount_pence, occurred_at, note)
           values (3, 'adjustment', 50, now(), 'Goodwill credit')`
        );
        await db.query("delete from shop.balance_entry where member_id = 4");
        const broken = await reconcile(db, new Date());

        expect(broken.passed).toBe(false);
        expect(broken.checks).toContainEqual({
          name: equalsLegacy,
          passed: false,
          failures: 3,
          examples: ["2", "3", "4"],
        });
      });
    });
  });

  describe("Large Balances", () => {
    const largeBalancesList = "review-lists/staff/large-balances.csv";

    it("should list every Balance over £100 either way for Dave or staff, keeping it as-is by default", async () => {
      await loadStagingFixture(db, {
        member: [
          legacyMember({ memberid: 1042, balance: -59904.64 }),
          legacyMember({ memberid: 2, balance: 100 }),
          legacyMember({ memberid: 3, forenames: "Anna", surname: "Schmidt", balance: -100.01 }),
          legacyMember({ memberid: 4, cardid: 7004, forenames: " ", surname: "Kurtz", balance: 20210.5 }),
          // £100.00 once rounded to pence.
          legacyMember({ memberid: 5, balance: -100.004 }),
          legacyMember({ memberid: 6, balance: null }),
        ],
        member_rental: [
          legacyMemberRental({ rentalid: 1, itemid: "1234-XA", outdate: "2019-05-03 10:00:00" }),
          legacyMemberRental({ rentalid: 2, itemid: "1234-XB", outdate: "2024-11-08 14:12:00" }),
          legacyMemberRental({ rentalid: 3, itemid: "1234-XC", outdate: "2012-03-02 00:00:00", memberid: 4 }),
          legacyMemberRental({ rentalid: 4, itemid: "1234-XD", outdate: "2025-06-01 00:00:00", memberid: 2 }),
        ],
      });

      const { exitCode, report, summary, reviewLists } = await runTransform();

      expect(exitCode).toBe(0);
      expect(reviewLists[largeBalancesList]).toEqual(
        [
          "﻿Member number,Name,Legacy Balance,Last Rental date,Default,Decision",
          "3,Anna Schmidt,-100.01,,As-is,",
          "1042,Holly Martins,-59904.64,2024-11-08,As-is,",
          "7004,Kurtz,20210.50,2012-03-02,As-is,",
          "",
        ].join("\n")
      );
      expect(report.reviewLists).toContainEqual({
        file: largeBalancesList,
        title: "Large Balances",
        audience: "staff",
        rows: 3,
      });
      expect(summary).toContain(`  ${largeBalancesList}: 3 rows, for Dave or staff`);
      // As-is: every Balance is its legacy Balance.
      const { rows } = await db.query(
        "select member_id, balance_pence from shop.balance order by member_id"
      );
      expect(rows).toEqual([
        { member_id: 2, balance_pence: 10000 },
        { member_id: 3, balance_pence: -10001 },
        { member_id: 4, balance_pence: 2021050 },
        { member_id: 5, balance_pence: -10000 },
        { member_id: 6, balance_pence: 0 },
        { member_id: 1042, balance_pence: -5990464 },
      ]);
    });

    describe("decisions", () => {
      const decisions = "large-balances.csv";

      /** Holly Martins (1042), Anna Schmidt (3) and Kurtz (Member number 7004), all on the list. */
      const largeBalanceMembers: LegacyFixture = {
        member: [
          legacyMember({ memberid: 1042, balance: -59904.64 }),
          legacyMember({ memberid: 3, forenames: "Anna", surname: "Schmidt", balance: -100.01 }),
          legacyMember({ memberid: 4, cardid: 7004, forenames: null, surname: "Kurtz", balance: 20210.5 }),
          legacyMember({ memberid: 5, balance: -12.5 }),
        ],
      };

      async function balances() {
        const { rows } = await db.query(
          `select b.member_id, b.balance_pence, e.amount_pence as opening_pence
             from shop.balance b
             left join shop.balance_entry e on e.member_id = b.member_id and e.kind = 'opening'
            order by b.member_id`
        );
        return rows;
      }

      it("should set a Balance to zero or to an amount in pounds on a saved decision, on every later run", async () => {
        await loadStagingFixture(db, largeBalanceMembers);
        const listed = await runTransform();
        // Dave corrects one typing error, zeroes another and leaves Anna Schmidt's blank.
        const filledIn = listed.reviewLists[largeBalancesList]
          .replace("1042,Holly Martins,-59904.64,,As-is,", "1042,Holly Martins,-59904.64,,As-is,-599.04")
          .replace("7004,Kurtz,20210.50,,As-is,", "7004,Kurtz,20210.50,,As-is,Zero");

        for (const later of [1, 2]) {
          const run = await runTransform({}, { [decisions]: filledIn });

          expect([later, run.exitCode]).toEqual([later, 0]);
          expect(run.report.invalidOverrides).toEqual([]);
          expect(run.report.checks.every((c) => c.passed)).toBe(true);
          // A Balance set to zero needs no opening entry.
          expect(await balances()).toEqual([
            { member_id: 3, balance_pence: -10001, opening_pence: -10001 },
            { member_id: 4, balance_pence: 0, opening_pence: null },
            { member_id: 5, balance_pence: -1250, opening_pence: -1250 },
            { member_id: 1042, balance_pence: -59904, opening_pence: -59904 },
          ]);
          expect(run.report.members).toMatchObject({ balancesSetByReview: 2 });
          expect(run.summary).toContain("  2 Balances set by review");
          // The list still shows the legacy Balances, for the decisions to stay beside.
          expect(run.reviewLists[largeBalancesList]).toEqual(listed.reviewLists[largeBalancesList]);
        }
      });

      it("should fail the Balance hard check when a reviewed Member's Balance is neither the reviewed amount nor their legacy Balance", async () => {
        await loadStagingFixture(db, largeBalanceMembers);
        const run = await runTransform(
          {},
          { [decisions]: "Member number,Decision\n1042,-599.04\n7004,Zero\n3,-50\n" }
        );
        expect(run.exitCode).toBe(0);

        // 1042's matches neither, 7004's is their legacy Balance instead of the reviewed zero,
        // and 3's is still the reviewed amount.
        await db.query("update shop.balance_entry set amount_pence = -59900 where member_id = 1042");
        await db.query(
          `insert into shop.balance_entry (member_id, kind, amount_pence, occurred_at)
           values (4, 'opening', 2021050, now())`
        );
        const broken = await reconcile(db, new Date());

        expect(broken.passed).toBe(false);
        expect(broken.checks).toContainEqual({
          name: "Every Member's Balance equals their legacy Balance, in pence, or the reviewed amount in its place",
          passed: false,
          failures: 2,
          examples: ["4", "1042"],
        });
      });

      it.each([
        ["-599.04", -59904],
        ["-£1,599.04", -159904],
        ["£12.5", 1250],
        ["+0.99", 99],
        ["-7", -700],
        [" zero ", null],
        ["ZERO", null],
        ["0.00", null],
        ["As is", -5990464],
        ["as-is", -5990464],
      ])(
        "should read the decision %p as a Balance of %p pence, null for none",
        async (decision, pence) => {
          await loadStagingFixture(db, largeBalanceMembers);

          const { exitCode, report } = await runTransform(
            {},
            { [decisions]: formatCsv([["Member number", "Decision"], ["1042", decision]]) }
          );

          expect(exitCode).toBe(0);
          expect(report.invalidOverrides).toEqual([]);
          expect(await balances()).toContainEqual({
            member_id: 1042,
            balance_pence: pence ?? 0,
            opening_pence: pence,
          });
        }
      );

      it.each([
        [
          "with no Decision column",
          { [decisions]: "Member number,Default\n1042,Zero\n" },
          [{ file: decisions, row: 1, problem: "No Decision column" }],
        ],
        [
          "with no Member number column",
          { [decisions]: "Name,Decision\nHolly Martins,Zero\n" },
          [{ file: decisions, row: 1, problem: "No Member number column" }],
        ],
        [
          "with a Member number that isn't a whole number",
          { [decisions]: "Member number,Decision\n10 42,Zero\n" },
          [{ file: decisions, row: 2, problem: 'Member number "10 42" is not a whole number' }],
        ],
        [
          "with a decision that isn't As-is, Zero or an amount in pounds",
          { [decisions]: "Member number,Decision\n1042,Write off\n7004,20.505\n3,£1.000\n" },
          [
            { file: decisions, row: 2, problem: 'Decision "Write off" is not As-is, Zero or an amount in pounds' },
            { file: decisions, row: 3, problem: 'Decision "20.505" is not As-is, Zero or an amount in pounds' },
            { file: decisions, row: 4, problem: 'Decision "£1.000" is not As-is, Zero or an amount in pounds' },
          ],
        ],
        [
          "with an amount too large for a Balance",
          { [decisions]: "Member number,Decision\n1042,-21474836.48\n" },
          [
            {
              file: decisions,
              row: 2,
              problem: 'Decision "-21474836.48" is not As-is, Zero or an amount in pounds',
            },
          ],
        ],
        [
          "naming no Member",
          // Member 4's Member number is 7004.
          { [decisions]: "Member number,Decision\n99,Zero\n4,As-is\n" },
          [
            { file: decisions, row: 2, problem: "No Member has Member number 99" },
            { file: decisions, row: 3, problem: "No Member has Member number 4" },
          ],
        ],
        [
          "changing a Balance that isn't on the list",
          { [decisions]: "Member number,Decision\n5,-1.00\n" },
          [{ file: decisions, row: 2, problem: "Member number 5 is not on the Large Balances list" }],
        ],
        [
          "with contradictory rows",
          // Zero and 0 agree.
          { [decisions]: "Member number,Decision\n1042,Zero\n7004,As-is\n1042,-599.04\n1042,0\n" },
          [
            { file: decisions, row: 2, problem: "Contradicts row 4" },
            { file: decisions, row: 4, problem: "Contradicts rows 2 and 5" },
            { file: decisions, row: 5, problem: "Contradicts row 4" },
          ],
        ],
        [
          "under an unknown name",
          { "large-balance.csv": "Member number,Decision\n1042,Zero\n" },
          [
            {
              file: "large-balance.csv",
              row: null,
              problem: "Not a member override file: they are large-balances.csv and shelf-checks.csv",
            },
          ],
        ],
      ])(
        "should fail the run on a member override file %s, naming the file and row, and apply nothing in it",
        async (_, files, invalidOverrides) => {
          await loadStagingFixture(db, largeBalanceMembers);

          const { exitCode, report, summary } = await runTransform({}, files);

          expect(exitCode).toBe(1);
          expect(report.invalidOverrides).toEqual(invalidOverrides);
          expect(report.checks).toContainEqual(
            expect.objectContaining({
              name: "All override files and the Staff file are valid",
              passed: false,
              failures: invalidOverrides.length,
            })
          );
          const [first] = invalidOverrides;
          const where = first.row === null ? first.file : `${first.file} row ${first.row}`;
          expect(summary).toContain(`  ${where}: ${first.problem}`);
          // Nothing in an invalid row is applied, so every Balance is its legacy Balance.
          expect(await balances()).toEqual(
            expect.arrayContaining([
              { member_id: 3, balance_pence: -10001, opening_pence: -10001 },
              { member_id: 4, balance_pence: 2021050, opening_pence: 2021050 },
              { member_id: 1042, balance_pence: -5990464, opening_pence: -5990464 },
            ])
          );
        }
      );

      it("should fail the run on a member override file in the tracked overrides folder, never reading it", async () => {
        await loadStagingFixture(db, largeBalanceMembers);

        const { exitCode, report } = await runTransform({
          [decisions]: "Member number,Decision\n1042,Zero\n",
        });

        expect(exitCode).toBe(1);
        expect(report.invalidOverrides).toEqual([
          {
            file: decisions,
            row: null,
            problem:
              "A member override file: it names Members, so it belongs in the untracked member-overrides folder, never in git",
          },
        ]);
        expect(await balances()).toContainEqual({
          member_id: 1042,
          balance_pence: -5990464,
          opening_pence: -5990464,
        });
      });

      it("should refuse a member-overrides folder inside the tracked overrides folder", async () => {
        const overridesDir = await mkdtemp(path.join(tmpdir(), "flicks-shop-overrides-"));

        await expect(
          main(["transform"], {
            env: {
              CATALOGUE_DATABASE_URL: testDatabaseUrl(),
              RUNS_DIR: await mkdtemp(path.join(tmpdir(), "flicks-shop-runs-")),
              OVERRIDES_DIR: overridesDir,
              MEMBER_OVERRIDES_DIR: path.join(overridesDir, "members"),
            },
            log: () => undefined,
          })
        ).rejects.toThrow(
          `The member-overrides folder ${path.join(overridesDir, "members")} is inside the tracked overrides folder`
        );
      });
    });
  });

  describe("Rentals", () => {
    /** Each Rental, with its Copy's label in place of the Copy's internal ID. */
    async function rentals() {
      const { rows } = await db.query(
        `select r.id, r.member_id, r.title_number, c.label as copy, r.copy_label, r.out_at,
                r.due_at, r.returned_at, r.ending, r.rental_price_pence, r.overdue_rate_pence,
                r.provenance
           from shop.rental r
           left join public.copy c on c.id = r.copy_id
          order by r.id`
      );
      return rows;
    }

    /** Holly Martins (1042) and Anna Schmidt (1043), with The Third Man's Copy 1234-XA. */
    function withMembers(fixture: LegacyFixture): LegacyFixture {
      return withCopies([legacyItem({ itemid: "1234-XA", releaseid: 10 })], {
        member: [
          legacyMember({ memberid: 1042 }),
          legacyMember({ memberid: 1043, forenames: "Anna", surname: "Schmidt" }),
        ],
        ...fixture,
      });
    }

    it("should carry a Rental of a clean Copy over with its Member, Copy, Title and times, keyed by its legacy rental ID", async () => {
      await loadStagingFixture(
        db,
        withMembers({
          member_rental: [
            legacyMemberRental({
              rentalid: 7,
              itemid: " 1234-xa",
              memberid: 1043,
              outdate: "2019-07-05 14:30:00",
              duedate: "2019-07-12 00:00:00",
              indate: "2019-07-08 11:15:00",
            }),
          ],
        })
      );

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await rentals()).toEqual([
        {
          id: 7,
          member_id: 1043,
          title_number: 1234,
          copy: "1234-XA",
          // As legacy wrote it, trimmed.
          copy_label: "1234-xa",
          // The shop's local time in Bristol, in British Summer Time.
          out_at: new Date("2019-07-05T13:30:00Z"),
          due_at: new Date("2019-07-11T23:00:00Z"),
          returned_at: new Date("2019-07-08T10:15:00Z"),
          ending: "returned",
          rental_price_pence: 300,
          overdue_rate_pence: 100,
          provenance: "legacy_2001_onwards",
        },
      ]);
      expect(report.tables).toContainEqual({
        source: "legacy.member_rental",
        target: "shop.rental",
        read: 1,
        written: 1,
        dropped: {},
        rejected: {},
        difference: 0,
        balanced: true,
      });
      expect(summary).toContain(
        [
          "  legacy.member_rental -> shop.rental",
          "    read 1, written 1, dropped 0, rejected 0: ok",
        ].join("\n")
      );
    });

    it("should number a new Rental after every legacy one", async () => {
      await loadStagingFixture(
        db,
        withMembers({
          member_rental: [
            legacyMemberRental({ rentalid: 993240, itemid: "1234-XA" }),
            legacyMemberRental({ rentalid: 7, itemid: "1234-XA" }),
          ],
        })
      );
      expect((await runTransform()).exitCode).toBe(0);

      // What load copies to the target, so new Rentals there are numbered after them too.
      const { rows: sequences } = await db.query(
        `select last_value from pg_sequences
          where schemaname = 'shop' and sequencename = 'rental_id_seq'`
      );
      expect(sequences).toEqual([{ last_value: "993240" }]);
      const { rows } = await db.query(
        `insert into shop.rental
           (member_id, title_number, copy_id, out_at, due_at, rental_price_pence,
            overdue_rate_pence, provenance)
         select 1042, 1234, id, now(), now() + interval '7 days', 300, 100, 'new'
           from public.copy where label = '1234-XA'
         returning id`
      );

      expect(rows).toEqual([{ id: 993241 }]);
    });

    it("should give a Rental of a Copy the old system hard-deleted no Copy, keeping its label as written and taking its Title from the label's Title number", async () => {
      await loadStagingFixture(
        db,
        withMembers({
          member_rental: [
            legacyMemberRental({ rentalid: 1, itemid: "5678-xz " }),
            // Relabelled: its label names 1234, but its clean Copy's Release is 5678's.
            legacyMemberRental({ rentalid: 2, itemid: "1234-XB" }),
          ],
          item: [
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            legacyItem({ itemid: "1234-XB", releaseid: 20 }),
          ],
        })
      );

      const { exitCode } = await runTransform();

      expect(exitCode).toBe(0);
      expect(
        (await rentals()).map((r) => [r.id, r.title_number, r.copy, r.copy_label])
      ).toEqual([
        [1, 5678, null, "5678-xz"],
        [2, 5678, "1234-XB", "1234-XB"],
      ]);
    });

    it("should give a Rental that went out over a week before its Copy was bought no Copy, as an earlier disc's with the same label, taking its Title from the label", async () => {
      // In British Summer Time, so the day in Bristol starts an hour before the day in UTC.
      const out = (outdate: string) => ({
        outdate,
        duedate: "2019-07-10 00:00:00",
        indate: "2019-07-05 10:00:00",
      });
      await loadStagingFixture(
        db,
        withMembers({
          item: [
            legacyItem({ itemid: "1234-XA", releaseid: 10, boughtdate: "2019-07-10 00:00:00" }),
            legacyItem({ itemid: "1234-XB", releaseid: 10, boughtdate: null }),
            // Relabelled: its label names 1234, but its Release is 5678's.
            legacyItem({ itemid: "1234-XC", releaseid: 20, boughtdate: "2019-07-10 00:00:00" }),
          ],
          member_rental: [
            // 8 days before, in Bristol.
            legacyMemberRental({ rentalid: 1, itemid: "1234-xa ", ...out("2019-07-02 23:30:00") }),
            // 7 days before in Bristol, though 8 in UTC: a bought date typed in late.
            legacyMemberRental({ rentalid: 2, itemid: "1234-XA", ...out("2019-07-03 00:30:00") }),
            // A Copy with no bought date keeps all its Rentals.
            legacyMemberRental({ rentalid: 3, itemid: "1234-XB", ...out("2019-07-02 23:30:00") }),
            legacyMemberRental({ rentalid: 4, itemid: "1234-XC", ...out("2019-07-02 23:30:00") }),
          ],
        })
      );

      const { exitCode } = await runTransform();

      expect(exitCode).toBe(0);
      expect(
        (await rentals()).map((r) => [r.id, r.title_number, r.copy, r.copy_label, r.ending])
      ).toEqual([
        [1, 1234, null, "1234-xa", "returned"],
        [2, 1234, "1234-XA", "1234-XA", "returned"],
        [3, 1234, "1234-XB", "1234-XB", "returned"],
        [4, 1234, null, "1234-XC", "returned"],
      ]);
    });

    it("should keep an open Rental on its Copy, Out, though it went out over a week before the Copy was bought", async () => {
      await loadStagingFixture(
        db,
        withMembers({
          item: [
            legacyItem({ itemid: "1234-XA", releaseid: 10, boughtdate: "2026-10-07 00:00:00" }),
          ],
          member_rental: [
            legacyMemberRental({ rentalid: 1, itemid: "1234-XA", ...outRecently, indate: null }),
          ],
        })
      );

      const { exitCode } = await runTransform();

      expect(exitCode).toBe(0);
      expect((await rentals()).map((r) => [r.id, r.copy, r.ending])).toEqual([
        [1, "1234-XA", null],
      ]);
    });

    it("should report how many Rentals are an earlier disc's, and how many open ones it kept on their Copy though they went out over a week before it was bought", async () => {
      await loadStagingFixture(
        db,
        withMembers({
          item: [
            legacyItem({ itemid: "1234-XA", releaseid: 10, boughtdate: "2026-10-07 00:00:00" }),
          ],
          member_rental: [
            legacyMemberRental({ rentalid: 1, itemid: "1234-XA" }),
            legacyMemberRental({ rentalid: 2, itemid: "1234-XA", ...outRecently, indate: null }),
            // Hard-deleted.
            legacyMemberRental({ rentalid: 3, itemid: "1234-XZ" }),
          ],
        })
      );

      const { report, summary } = await runTransform();

      expect(report.rentals).toEqual(
        expect.objectContaining({
          withCopy: 1,
          withoutCopy: 2,
          ofAnEarlierDisc: 1,
          openFromBeforeCopyBought: 1,
        })
      );
      expect(summary).toContain(
        [
          "  1 of a Copy in the catalogue",
          "    1 open in legacy, though it went out over a week before its Copy was bought",
          "  2 of a Copy no longer in it, under its label's Title",
          "    1 an earlier disc's, out over a week before the Copy with its label was bought",
        ].join("\n")
      );
    });

    it("should give a Rental of a merged Title the Title that survives it, with a Copy or without", async () => {
      await loadStagingFixture(
        db,
        withMembers({
          title: [
            legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
            legacyTitle({ titleid: 1235, title1: "THE THIRD MAN" }),
            legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
          ],
          release: [
            legacyRelease({ releaseid: 10, titleid: 1234 }),
            legacyRelease({ releaseid: 11, titleid: 1235, formatid: "VHS" }),
            legacyRelease({ releaseid: 20, titleid: 5678 }),
          ],
          item: [
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            legacyItem({ itemid: "1235-XA", releaseid: 11 }),
          ],
          member_rental: [
            legacyMemberRental({ rentalid: 1, itemid: "1235-XA" }),
            // A hard-deleted Copy of 1235.
            legacyMemberRental({ rentalid: 2, itemid: "1235-XZ" }),
          ],
        })
      );

      const { exitCode } = await runTransform({
        "possible-duplicate-titles.csv": "Title number,Decision\n1235,1234\n",
      });

      expect(exitCode).toBe(0);
      expect((await rentals()).map((r) => [r.id, r.title_number, r.copy])).toEqual([
        [1, 1234, "1235-XA"],
        [2, 1234, null],
      ]);
    });

    it("should reject a Rental whose label names no Title, and drop a Rental of a deleted Member, accounting for every Rental", async () => {
      await loadStagingFixture(
        db,
        withMembers({
          member_rental: [
            legacyMemberRental({ rentalid: 1, itemid: "1234-XA" }),
            legacyMemberRental({ rentalid: 2, itemid: "999-XZ" }),
            legacyMemberRental({ rentalid: 3, itemid: "XZ-1234" }),
            legacyMemberRental({ rentalid: 4, itemid: null }),
            // Member 7 was deleted.
            legacyMemberRental({ rentalid: 5, itemid: "1234-XA", memberid: 7 }),
            legacyMemberRental({ rentalid: 6, itemid: "999-XZ", memberid: 7 }),
          ],
        })
      );

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(0);
      expect((await rentals()).map((r) => r.id)).toEqual([1]);
      expect(await leftOut("legacy.member_rental", "rejected_row")).toEqual([
        ["2", "Title not found"],
        ["3", "Title not found"],
        ["4", "Title not found"],
      ]);
      expect(await leftOut("legacy.member_rental", "dropped_row")).toEqual([
        ["5", "Member deleted"],
        ["6", "Member deleted"],
      ]);
      expect(report.tables).toContainEqual({
        source: "legacy.member_rental",
        target: "shop.rental",
        read: 6,
        written: 1,
        dropped: { "Member deleted": 2 },
        rejected: { "Title not found": 3 },
        difference: 0,
        balanced: true,
      });
      expect(summary).toContain(
        [
          "  legacy.member_rental -> shop.rental",
          "    read 6, written 1, dropped 2, rejected 3: ok",
          "    dropped 2: Member deleted",
          "    rejected 3: Title not found",
        ].join("\n")
      );
    });

    it.each([
      ["with no Member", { memberid: null }, "Rental has no Member"],
      // Member 1044's Member number is Holly Martins's.
      ["of a rejected Member", { memberid: 1044 }, "Member was rejected"],
      ["with no out time", { outdate: null }, "Rental has no out time"],
      ["with no rental price", { rentalcost: null }, "Rental has no rental price"],
      ["with no overdue rate", { overduecost: null }, "Rental has no overdue rate"],
    ])("should reject a Rental %s with a reason", async (_, row, reason) => {
      const fixture = withMembers({
        member_rental: [legacyMemberRental({ rentalid: 1, itemid: "1234-XA", ...row })],
      });
      await loadStagingFixture(db, {
        ...fixture,
        member: [...fixture.member, legacyMember({ memberid: 1044, cardid: 1042 })],
      });

      const { report } = await runTransform();

      expect(await rentals()).toEqual([]);
      expect(await leftOut("legacy.member_rental", "rejected_row")).toEqual([["1", reason]]);
      expect(report.tables).toContainEqual(
        expect.objectContaining({ source: "legacy.member_rental", balanced: true })
      );
    });

    it("should treat a Rental recorded as returned or due before it went out as returned or due when it went out", async () => {
      // All in March 2012, before British Summer Time, so the shop's local time is UTC.
      const out = { itemid: "1234-XA", outdate: "2012-03-02 14:30:00" };
      await loadStagingFixture(
        db,
        withMembers({
          member_rental: [
            legacyMemberRental({ rentalid: 1, ...out, indate: "2012-03-02 09:05:00" }),
            legacyMemberRental({ rentalid: 2, ...out, indate: "2012-02-28 10:00:00" }),
            // The old system records due dates at midnight.
            legacyMemberRental({ rentalid: 3, ...out, duedate: "2012-03-02 00:00:00" }),
            legacyMemberRental({ rentalid: 4, ...out, duedate: "2012-02-27 00:00:00" }),
            legacyMemberRental({ rentalid: 5, ...out, duedate: null }),
            legacyMemberRental({ rentalid: 6, ...out }),
          ],
        })
      );

      const { exitCode } = await runTransform();

      expect(exitCode).toBe(0);
      const at = (time: string) => new Date(`2012-${time}Z`);
      expect(
        (await rentals()).map((r) => [r.id, r.out_at, r.due_at, r.returned_at])
      ).toEqual([
        [1, at("03-02T14:30:00"), at("03-09T00:00:00"), at("03-02T14:30:00")],
        [2, at("03-02T14:30:00"), at("03-09T00:00:00"), at("03-02T14:30:00")],
        [3, at("03-02T14:30:00"), at("03-02T14:30:00"), at("03-05T11:15:00")],
        [4, at("03-02T14:30:00"), at("03-02T14:30:00"), at("03-05T11:15:00")],
        [5, at("03-02T14:30:00"), null, at("03-05T11:15:00")],
        [6, at("03-02T14:30:00"), at("03-09T00:00:00"), at("03-05T11:15:00")],
      ]);
    });

    it("should keep an open Rental of an in-stock Copy Out, and end one of a Copy that isn't in stock or isn't in the catalogue as Never returned", async () => {
      const open = { indate: null };
      await loadStagingFixture(
        db,
        withMembers({
          item: [
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            legacyItem({ itemid: "1234-XB", releaseid: 10, locationid: "MI" }),
            legacyItem({ itemid: "1234-XC", releaseid: 10, locationid: "DE" }),
            legacyItem({ itemid: "1234-XD", releaseid: 10, statusid: "DA" }),
            legacyItem({ itemid: "1234-XE", releaseid: 10, locationid: "ST" }),
          ],
          member_rental: [
            legacyMemberRental({ rentalid: 1, itemid: "1234-XA", ...open, ...outRecently }),
            legacyMemberRental({ rentalid: 2, itemid: "1234-XB", ...open }),
            legacyMemberRental({ rentalid: 3, itemid: "1234-XC", ...open }),
            legacyMemberRental({ rentalid: 4, itemid: "1234-XD", ...open }),
            legacyMemberRental({ rentalid: 5, itemid: "1234-XE", ...open }),
            // Hard-deleted.
            legacyMemberRental({ rentalid: 6, itemid: "1234-XZ", ...open }),
            // Returned, as most are.
            legacyMemberRental({ rentalid: 7, itemid: "1234-XB" }),
          ],
        })
      );

      const { exitCode } = await runTransform();

      expect(exitCode).toBe(0);
      expect((await rentals()).map((r) => [r.id, r.copy, r.ending, r.returned_at])).toEqual([
        [1, "1234-XA", null, null],
        [2, "1234-XB", "never_returned", null],
        [3, "1234-XC", "never_returned", null],
        [4, "1234-XD", "never_returned", null],
        [5, "1234-XE", "never_returned", null],
        [6, null, "never_returned", null],
        [7, "1234-XB", "returned", new Date("2012-03-05T11:15:00Z")],
      ]);
    });

    it.each([
      ["a float price", 3.2000000000000002, 1, 320, 100],
      ["half a penny", 1.005, 0.505, 101, 51],
      ["free, under Special terms of 0", 0, 0, 0, 0],
      // As the old system recorded them: staff could type any price at the till.
      ["negative, as legacy recorded it", -2, -1.5, -200, -150],
    ])(
      "should carry a Rental's price and overdue rate per day over in pence: %s",
      async (_, rentalcost, overduecost, pricePence, ratePence) => {
        await loadStagingFixture(
          db,
          withMembers({
            member_rental: [
              legacyMemberRental({ rentalid: 1, itemid: "1234-XA", rentalcost, overduecost }),
            ],
          })
        );

        const { exitCode } = await runTransform();

        expect(exitCode).toBe(0);
        expect(
          (await rentals()).map((r) => [r.rental_price_pence, r.overdue_rate_pence])
        ).toEqual([[pricePence, ratePence]]);
      }
    );

    it("should report how many Rentals there are, with and without a Copy, Out and Never returned, and how many it took as returned or due when they went out", async () => {
      const out = { outdate: "2012-03-02 14:30:00" };
      await loadStagingFixture(
        db,
        withMembers({
          item: [
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            legacyItem({ itemid: "1234-XB", releaseid: 10, locationid: "MI" }),
          ],
          member_rental: [
            legacyMemberRental({ rentalid: 1, itemid: "1234-XA", ...outRecently, indate: null }),
            legacyMemberRental({ rentalid: 2, itemid: "1234-XA", ...out, indate: "2012-03-02 09:05:00" }),
            legacyMemberRental({ rentalid: 3, itemid: "1234-XA", ...out, indate: "2012-02-28 10:00:00" }),
            legacyMemberRental({ rentalid: 4, itemid: "1234-XZ", ...out, duedate: "2012-02-27 00:00:00", indate: null }),
            legacyMemberRental({ rentalid: 5, itemid: "1234-XB", indate: null }),
            // Dropped, so not counted. Member 7 was deleted.
            legacyMemberRental({ rentalid: 6, itemid: "1234-XA", ...out, indate: "2012-03-01 10:00:00", memberid: 7 }),
          ],
        })
      );

      const { report, summary } = await runTransform();

      expect(report.rentals).toEqual({
        count: 5,
        withCopy: 4,
        openFromBeforeCopyBought: 0,
        withoutCopy: 1,
        ofAnEarlierDisc: 0,
        pre2001: { count: 0, neverReturned: 0, returnedBeforeOut: 0 },
        out: 1,
        neverReturned: 2,
        returnedBeforeOutSameDay: 1,
        returnedBeforeOutEarlierDay: 1,
        dueBeforeOut: 1,
        shelfChecks: { returned: 0, out: 0, neverReturned: 0 },
        shelfChecksReviewed: 0,
      });
      expect(summary).toContain(
        [
          "Rentals",
          "  5 Rentals",
          "  4 of a Copy in the catalogue",
          "    0 open in legacy, though it went out over a week before its Copy was bought",
          "  1 of a Copy no longer in it, under its label's Title",
          "    0 an earlier disc's, out over a week before the Copy with its label was bought",
          "  1 Out",
          "  2 Never returned",
          "  Returned before going out, so taken as returned then: 1 on the same day, 1 on an earlier day",
          "  Due before going out, so taken as due then: 1",
        ].join("\n")
      );
    });

    it("should fail the run with a report when two open Rentals would leave one Copy Out twice", async () => {
      // The old system returns a Copy's open Rental before it goes out again, so no rule handles
      // two. These differ only by case, so both are of the clean Copy 1234-XA.
      await loadStagingFixture(
        db,
        withMembers({
          member_rental: [
            legacyMemberRental({ rentalid: 1, itemid: "1234-XA", ...outRecently, indate: null }),
            legacyMemberRental({ rentalid: 2, itemid: "1234-xa", ...outRecently, indate: null, memberid: 1043 }),
          ],
        })
      );

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(1);
      expect(report.tables).toContainEqual(
        expect.objectContaining({
          source: "legacy.member_rental",
          read: 2,
          written: 1,
          difference: 1,
          balanced: false,
        })
      );
    });

    describe("Shelf checks", () => {
      const shelfChecksList = "review-lists/staff/shelf-checks.csv";
      /** The fixture's as-of time, 2026-10-01 18:04:12 in Bristol, in British Summer Time. */
      const asOfMoment = new Date("2026-10-01T17:04:12Z");

      it("should list an open Rental of an in-stock Copy out for two years or more for Dave or staff, taking it as returned at the as-of time by default", async () => {
        await loadStagingFixture(
          db,
          withMembers({
            item: [
              legacyItem({ itemid: "1234-XA", releaseid: 10 }),
              legacyItem({ itemid: "1234-XB", releaseid: 10 }),
              legacyItem({ itemid: "5678-XA", releaseid: 20 }),
            ],
            member_rental: [
              // Exactly two years before the as-of time.
              legacyMemberRental({ rentalid: 1, itemid: "1234-XA", memberid: 1043, outdate: "2024-10-01 18:04:12", indate: null }),
              legacyMemberRental({ rentalid: 2, itemid: " 5678-xa", outdate: "2019-05-03 10:00:00", indate: null }),
              // Just under.
              legacyMemberRental({ rentalid: 3, itemid: "1234-XB", outdate: "2024-10-01 18:04:13", indate: null }),
            ],
          })
        );

        const { exitCode, report, summary, reviewLists } = await runTransform();

        expect(exitCode).toBe(0);
        expect(reviewLists[shelfChecksList]).toEqual(
          [
            "﻿Copy label,Title number,Title,Member number,Member,Out date,Default,Decision",
            "1234-XA,1234,THE THIRD MAN,1043,Anna Schmidt,2024-10-01,Returned,",
            "5678-XA,5678,BRIEF ENCOUNTER,1042,Holly Martins,2019-05-03,Returned,",
            "",
          ].join("\n")
        );
        expect(report.reviewLists).toContainEqual({
          file: shelfChecksList,
          title: "Shelf checks",
          audience: "staff",
          rows: 2,
        });
        expect(summary).toContain(`  ${shelfChecksList}: 2 rows, for Dave or staff`);
        expect(report.rentals).toMatchObject({
          shelfChecks: { returned: 2, out: 0, neverReturned: 0 },
          shelfChecksReviewed: 0,
        });
        expect(summary).toContain(
          [
            "  2 on the Shelf checks list: 2 taken as returned at the as-of time, 0 Out, 0 Never returned",
            "  0 shelf checks decided by review",
          ].join("\n")
        );
        expect((await rentals()).map((r) => [r.id, r.copy, r.ending, r.returned_at])).toEqual([
          [1, "1234-XA", "returned", asOfMoment],
          [2, "5678-XA", "returned", asOfMoment],
          [3, "1234-XB", null, null],
        ]);
      });

      it("should measure two years from the legacy data's as-of time, never from when it runs", async () => {
        await loadStagingFixture(
          db,
          withMembers({
            member_rental: [
              legacyMemberRental({ rentalid: 1, itemid: "1234-XA", outdate: "2023-06-01 12:00:00", duedate: "2023-06-08 00:00:00", indate: null }),
            ],
          })
        );
        const asOf = (time: string) =>
          recordAsOf(db, { time, takenFrom: "the backup's finish time" });

        // Out for more than two years by the time this runs, but not as of the legacy data.
        await asOf("2025-06-01 11:59:59");
        for (const run of [1, 2]) {
          expect([run, (await runTransform()).exitCode]).toEqual([run, 0]);
          expect((await rentals()).map((r) => [r.id, r.ending, r.returned_at])).toEqual([
            [1, null, null],
          ]);
        }

        await asOf("2025-06-01 12:00:00");
        const { exitCode, report } = await runTransform();

        expect(exitCode).toBe(0);
        expect(report.reviewLists).toContainEqual(
          expect.objectContaining({ title: "Shelf checks", rows: 1 })
        );
        expect((await rentals()).map((r) => [r.id, r.ending, r.returned_at])).toEqual([
          [1, "returned", new Date("2025-06-01T11:00:00Z")],
        ]);
      });

      describe("decisions", () => {
        const decisions = "shelf-checks.csv";

        /** Open since 2019 on four in-stock Copies, so all four are on the list. */
        const oldOpenRentals = withMembers({
          item: [
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            legacyItem({ itemid: "1234-XB", releaseid: 10 }),
            legacyItem({ itemid: "1234-XC", releaseid: 10 }),
            legacyItem({ itemid: "5678-XA", releaseid: 20 }),
            legacyItem({ itemid: "5678-XB", releaseid: 20, locationid: "MI" }),
          ],
          member_rental: ["1234-XA", "1234-XB", "1234-XC", "5678-XA"].map((itemid, i) =>
            legacyMemberRental({ rentalid: i + 1, itemid, outdate: "2019-05-03 10:00:00", indate: null })
          ),
        });

        it("should keep a Rental Out, end it as Never returned or take it as returned on a saved decision, on every later run", async () => {
          await loadStagingFixture(db, oldOpenRentals);
          const listed = await runTransform();
          // Staff find 5678-XA on the shelf, 1234-XC gone for good, and leave 1234-XB blank.
          const filledIn = listed.reviewLists[shelfChecksList]
            .replace("1234-XA,1234,THE THIRD MAN,1042,Holly Martins,2019-05-03,Returned,", "1234-XA,1234,THE THIRD MAN,1042,Holly Martins,2019-05-03,Returned,Out")
            .replace("1234-XC,1234,THE THIRD MAN,1042,Holly Martins,2019-05-03,Returned,", "1234-XC,1234,THE THIRD MAN,1042,Holly Martins,2019-05-03,Returned,Never returned")
            .replace("5678-XA,5678,BRIEF ENCOUNTER,1042,Holly Martins,2019-05-03,Returned,", "5678-XA,5678,BRIEF ENCOUNTER,1042,Holly Martins,2019-05-03,Returned,Returned")
            // Kept from an earlier list, though its Rental is no longer on it: Returned does no
            // harm, so it decides nothing.
            .concat("5678-XB,5678,BRIEF ENCOUNTER,1042,Holly Martins,2018-01-05,Returned,Returned\n");

          for (const later of [1, 2]) {
            const run = await runTransform({}, { [decisions]: filledIn });

            expect([later, run.exitCode]).toEqual([later, 0]);
            expect(run.report.invalidOverrides).toEqual([]);
            expect(run.report.checks.every((c) => c.passed)).toBe(true);
            expect(run.report.rentals).toMatchObject({
              shelfChecks: { returned: 2, out: 1, neverReturned: 1 },
              shelfChecksReviewed: 3,
            });
            expect(run.summary).toContain(
              [
                "  4 on the Shelf checks list: 2 taken as returned at the as-of time, 1 Out, 1 Never returned",
                "  3 shelf checks decided by review",
              ].join("\n")
            );
            expect((await rentals()).map((r) => [r.id, r.copy, r.ending, r.returned_at])).toEqual([
              [1, "1234-XA", null, null],
              [2, "1234-XB", "returned", asOfMoment],
              [3, "1234-XC", "never_returned", null],
              [4, "5678-XA", "returned", asOfMoment],
            ]);
            // The list still shows every Rental needing a shelf check, for the decisions to stay
            // beside.
            expect(run.reviewLists[shelfChecksList]).toEqual(listed.reviewLists[shelfChecksList]);
          }
        });

        it.each([
          ["Out", null],
          [" out ", null],
          ["Never returned", "never_returned"],
          ["NEVER-RETURNED", "never_returned"],
          ["neverreturned", "never_returned"],
          ["returned", "returned"],
        ])("should read the decision %p as ending the Rental %p, null for Out", async (decision, ending) => {
          await loadStagingFixture(db, oldOpenRentals);

          const { exitCode, report } = await runTransform(
            {},
            // Copy labels are read as the transform normalises them.
            { [decisions]: formatCsv([["Copy label", "Decision"], [" 1234-xa", decision]]) }
          );

          expect(exitCode).toBe(0);
          expect(report.invalidOverrides).toEqual([]);
          expect((await rentals()).map((r) => [r.copy, r.ending])).toContainEqual(["1234-XA", ending]);
        });

        it.each([
          [
            "with no Decision column",
            { [decisions]: "Copy label,Default\n1234-XA,Out\n" },
            [{ file: decisions, row: 1, problem: "No Decision column" }],
          ],
          [
            "with no Copy label column",
            { [decisions]: "Title number,Decision\n1234,Out\n" },
            [{ file: decisions, row: 1, problem: "No Copy label column" }],
          ],
          [
            "with a decision that isn't Returned, Out or Never returned",
            { [decisions]: "Copy label,Decision\n1234-XA,Lost\n1234-XB,Not returned\n" },
            [
              { file: decisions, row: 2, problem: 'Decision "Lost" is not Returned, Out or Never returned' },
              { file: decisions, row: 3, problem: 'Decision "Not returned" is not Returned, Out or Never returned' },
            ],
          ],
          [
            "with a blank Copy label",
            { [decisions]: "Copy label,Decision\n ,Out\n" },
            [{ file: decisions, row: 2, problem: "Copy label is blank" }],
          ],
          [
            "naming no Copy",
            { [decisions]: "Copy label,Decision\n9999-XA,Out\n9999-xb,Returned\n" },
            [
              { file: decisions, row: 2, problem: "No Copy has Copy label 9999-XA" },
              { file: decisions, row: 3, problem: "No Copy has Copy label 9999-XB" },
            ],
          ],
          [
            "naming a Copy with no Rental on the list",
            // 5678-XB is missing, and has no Rental at all.
            { [decisions]: "Copy label,Decision\n5678-XB,Out\n" },
            [{ file: decisions, row: 2, problem: "Copy label 5678-XB is not on the Shelf checks list" }],
          ],
          [
            "with contradictory rows",
            // Out and out agree.
            { [decisions]: "Copy label,Decision\n1234-XA,Out\n1234-xa,Never returned\n1234-XB,Returned\n1234-XA,out\n" },
            [
              { file: decisions, row: 2, problem: "Contradicts row 3" },
              { file: decisions, row: 3, problem: "Contradicts rows 2 and 5" },
              { file: decisions, row: 5, problem: "Contradicts row 3" },
            ],
          ],
          [
            "under an unknown name",
            { "shelf-check.csv": "Copy label,Decision\n1234-XA,Out\n" },
            [
              {
                file: "shelf-check.csv",
                row: null,
                problem: "Not a member override file: they are large-balances.csv and shelf-checks.csv",
              },
            ],
          ],
        ])(
          "should fail the run on a member override file %s, naming the file and row, and apply nothing in it",
          async (_, files, invalidOverrides) => {
            await loadStagingFixture(db, oldOpenRentals);

            const { exitCode, report, summary } = await runTransform({}, files);

            expect(exitCode).toBe(1);
            expect(report.invalidOverrides).toEqual(invalidOverrides);
            expect(report.checks).toContainEqual(
              expect.objectContaining({
                name: "All override files and the Staff file are valid",
                passed: false,
                failures: invalidOverrides.length,
              })
            );
            const [first] = invalidOverrides;
            const where = first.row === null ? first.file : `${first.file} row ${first.row}`;
            expect(summary).toContain(`  ${where}: ${first.problem}`);
            // Nothing in an invalid row is applied, so every Rental on the list is returned.
            expect((await rentals()).map((r) => [r.id, r.ending])).toEqual([
              [1, "returned"],
              [2, "returned"],
              [3, "returned"],
              [4, "returned"],
            ]);
          }
        );

        it("should fail the run on a shelf-checks file in the tracked overrides folder, never reading it", async () => {
          await loadStagingFixture(db, oldOpenRentals);

          const { exitCode, report } = await runTransform({
            [decisions]: "Copy label,Decision\n1234-XA,Out\n",
          });

          expect(exitCode).toBe(1);
          expect(report.invalidOverrides).toEqual([
            {
              file: decisions,
              row: null,
              problem:
                "A member override file: it names Members, so it belongs in the untracked member-overrides folder, never in git",
            },
          ]);
          expect((await rentals()).map((r) => [r.copy, r.ending])).toContainEqual(["1234-XA", "returned"]);
        });
      });
    });

    describe("from the 1997–2001 system", () => {
      /** Holly Martins and Anna Schmidt, with the old system's films The Third Man and Brief Encounter. */
      function withOldFilms(fixture: LegacyFixture): LegacyFixture {
        return withMembers({
          movie: [legacyMovie("1234", "THE THIRD MAN"), legacyMovie("5678", "BRIEF ENCOUNTER")],
          ...fixture,
        });
      }

      it("should import a pre-2001 Rental with its Member and Title, its days as dates, no Copy and its Copy label as written", async () => {
        await loadStagingFixture(
          db,
          withOldFilms({
            member_rent: [
              legacyMemberRent({
                rental: 31,
                member_number: "1043",
                tape_number: " 1234-b",
                movie_number: "1234",
                // 5 and 8 July 2000, counted from 31 December 1967.
                date_hired: 11875,
                date_returned: 11878,
              }),
            ],
          })
        );

        const { exitCode, report, summary } = await runTransform();

        expect(exitCode).toBe(0);
        expect(await rentals()).toEqual([
          {
            id: 1,
            member_id: 1043,
            title_number: 1234,
            copy: null,
            // As the old system wrote it, trimmed.
            copy_label: "1234-b",
            // Midnight in Bristol, in British Summer Time.
            out_at: new Date("2000-07-04T23:00:00Z"),
            due_at: null,
            returned_at: new Date("2000-07-07T23:00:00Z"),
            ending: "returned",
            rental_price_pence: null,
            overdue_rate_pence: null,
            provenance: "legacy_pre_2001",
          },
        ]);
        expect(report.tables).toContainEqual({
          source: "legacy.member_rent",
          target: "shop.rental",
          read: 1,
          written: 1,
          dropped: {},
          rejected: {},
          difference: 0,
          balanced: true,
        });
        expect(report.tables).toContainEqual({
          source: "legacy.movie",
          target: null,
          read: 2,
          written: 0,
          dropped: { "The 1997–2001 system's films only check pre-2001 Rentals' Titles": 2 },
          rejected: {},
          difference: 0,
          balanced: true,
        });
        expect(summary).toContain(
          [
            "  legacy.member_rent -> shop.rental",
            "    read 1, written 1, dropped 0, rejected 0: ok",
          ].join("\n")
        );
      });

      it("should drop a pre-2001 Rental whose legacy member ID names no Member, whose Title number names no Title, or whose old film doesn't have its Title's name, accounting for every one", async () => {
        await loadStagingFixture(
          db,
          withOldFilms({
            title: [
              legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
              legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" }),
              legacyTitle({ titleid: 9012, title1: "THE LADYKILLERS" }),
            ],
            // The old system reused 5678 for another film, and had no film 9012.
            movie: [legacyMovie("1234", "THE THIRD MAN"), legacyMovie("5678", "THE BIG SLEEP")],
            member_rent: [
              legacyMemberRent({ rental: 1 }),
              // Member 7 was deleted.
              legacyMemberRent({ rental: 2, member_number: "7" }),
              legacyMemberRent({ rental: 3, member_number: null }),
              legacyMemberRent({ rental: 4, member_number: "10A2" }),
              legacyMemberRent({ rental: 5, movie_number: "999" }),
              legacyMemberRent({ rental: 6, movie_number: null }),
              legacyMemberRent({ rental: 7, movie_number: "5678" }),
              legacyMemberRent({ rental: 8, movie_number: "9012" }),
              // The first failure counts.
              legacyMemberRent({ rental: 9, member_number: "7", movie_number: "999" }),
            ],
          })
        );

        const { exitCode, report, summary } = await runTransform();

        expect(exitCode).toBe(0);
        expect((await rentals()).map((r) => [r.member_id, r.title_number])).toEqual([[1042, 1234]]);
        expect(await leftOut("legacy.member_rent", "dropped_row")).toEqual([
          ["2", "pre-2001: no Member"],
          ["3", "pre-2001: no Member"],
          ["4", "pre-2001: no Member"],
          ["5", "pre-2001: no Title"],
          ["6", "pre-2001: no Title"],
          ["7", "pre-2001: name mismatch"],
          ["8", "pre-2001: name mismatch"],
          ["9", "pre-2001: no Member"],
        ]);
        expect(await leftOut("legacy.member_rent", "rejected_row")).toEqual([]);
        expect(report.tables).toContainEqual({
          source: "legacy.member_rent",
          target: "shop.rental",
          read: 9,
          written: 1,
          dropped: {
            "pre-2001: no Member": 4,
            "pre-2001: no Title": 2,
            "pre-2001: name mismatch": 2,
          },
          rejected: {},
          difference: 0,
          balanced: true,
        });
        expect(summary).toContain(
          [
            "  legacy.member_rent -> shop.rental",
            "    read 9, written 1, dropped 8, rejected 0: ok",
            "    dropped 2: pre-2001: name mismatch",
            "    dropped 4: pre-2001: no Member",
            "    dropped 2: pre-2001: no Title",
          ].join("\n")
        );
      });

      /** Imports, or drops, one pre-2001 Rental of a Title whose old film had another name. */
      async function importOfOldFilm(oldName: string, titleName: string) {
        await loadStagingFixture(
          db,
          withOldFilms({
            title: [legacyTitle({ titleid: 1234, title1: titleName })],
            movie: [legacyMovie("1234", oldName)],
            member_rent: [legacyMemberRent({ rental: 1 })],
          })
        );
        const { exitCode } = await runTransform();
        expect(exitCode).toBe(0);
        return {
          imported: (await rentals()).map((r) => r.title_number),
          dropped: await leftOut("legacy.member_rent", "dropped_row"),
        };
      }

      it.each([
        ["case", "The Third Man", "THE THIRD MAN"],
        ["punctuation", "DONT LOOK NOW!", "DON'T LOOK NOW"],
        ["spacing", " BRIEF  ENCOUNTER", "BRIEFENCOUNTER"],
        ["a leading The", "THIRD MAN", "THE THIRD MAN"],
        ["a leading A", "A MATTER OF LIFE AND DEATH", "MATTER OF LIFE AND DEATH"],
        ["a leading An", "AN AMERICAN WEREWOLF IN LONDON", "American Werewolf in London"],
      ])(
        "should import a pre-2001 Rental whose old film's name differs from its Title's only in %s",
        async (_, oldName, titleName) => {
          expect(await importOfOldFilm(oldName, titleName)).toEqual({ imported: [1234], dropped: [] });
        }
      );

      it.each([
        ["another film", "THE BIG SLEEP", "THE THIRD MAN"],
        ["the same film's other part", "THE FAR PAVILIONS", "THE FAR PAVILIONS: PART 2"],
        ["an article not leading it", "THIRD MAN, THE", "THE THIRD MAN"],
        ["no letters or digits", "?", "!"],
      ])(
        "should drop a pre-2001 Rental whose old film's name is %s's",
        async (_, oldName, titleName) => {
          expect(await importOfOldFilm(oldName, titleName)).toEqual({
            imported: [],
            dropped: [["1", "pre-2001: name mismatch"]],
          });
        }
      );

      it("should give a pre-2001 Rental of a merged Title the Title that survives it", async () => {
        await loadStagingFixture(
          db,
          withOldFilms({
            title: [
              legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
              legacyTitle({ titleid: 1235, title1: "THE THIRD MAN" }),
            ],
            release: [
              legacyRelease({ releaseid: 10, titleid: 1234 }),
              legacyRelease({ releaseid: 11, titleid: 1235, formatid: "VHS" }),
            ],
            movie: [legacyMovie("1235", "THE THIRD MAN")],
            member_rent: [legacyMemberRent({ rental: 1, movie_number: "1235" })],
          })
        );

        const { exitCode } = await runTransform({
          "possible-duplicate-titles.csv": "Title number,Decision\n1235,1234\n",
        });

        expect(exitCode).toBe(0);
        expect((await rentals()).map((r) => [r.title_number, r.provenance])).toEqual([
          [1234, "legacy_pre_2001"],
        ]);
      });

      it("should check a pre-2001 Rental of a merged Title against the merged Title's name as well as its survivor's", async () => {
        await loadStagingFixture(
          db,
          withOldFilms({
            // A misspelt duplicate, which a reviewer merges into the Title it duplicates.
            title: [
              legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
              legacyTitle({ titleid: 1235, title1: "THE THRID MAN" }),
            ],
            release: [
              legacyRelease({ releaseid: 10, titleid: 1234 }),
              legacyRelease({ releaseid: 11, titleid: 1235, formatid: "VHS" }),
            ],
            movie: [legacyMovie("1235", "THE THRID MAN"), legacyMovie("1236", "THE THIRD MAN")],
            member_rent: [
              legacyMemberRent({ rental: 1, movie_number: "1235" }),
              // Still another film's number, whatever Title it shares a name with.
              legacyMemberRent({ rental: 2, movie_number: "1236" }),
            ],
          })
        );

        const { exitCode } = await runTransform({
          "possible-duplicate-titles.csv": "Title number,Decision\n1235,1234\n",
        });

        expect(exitCode).toBe(0);
        expect((await rentals()).map((r) => r.title_number)).toEqual([1234]);
        expect(await leftOut("legacy.member_rent", "dropped_row")).toEqual([["2", "pre-2001: no Title"]]);
      });

      it("should read legacy member IDs and Title numbers as the old system wrote them, with spaces or leading zeros", async () => {
        await loadStagingFixture(
          db,
          withOldFilms({
            member_rent: [
              legacyMemberRent({ rental: 1, member_number: "01043", movie_number: " 1234 " }),
              legacyMemberRent({ rental: 2, member_number: " 1042" }),
            ],
          })
        );

        const { exitCode } = await runTransform();

        expect(exitCode).toBe(0);
        expect((await rentals()).map((r) => [r.member_id, r.title_number])).toEqual([
          [1043, 1234],
          [1042, 1234],
        ]);
      });

      it("should import a pre-2001 Rental once when the old system lists its film twice, if either has its Title's name", async () => {
        await loadStagingFixture(
          db,
          withOldFilms({
            movie: [legacyMovie("1234", null), legacyMovie("1234", "THE THIRD MAN"), legacyMovie("1234", "THE THIRD MAN ")],
            member_rent: [legacyMemberRent({ rental: 1 })],
          })
        );

        const { exitCode, report } = await runTransform();

        expect(exitCode).toBe(0);
        expect((await rentals()).map((r) => r.title_number)).toEqual([1234]);
        expect(report.tables).toContainEqual(
          expect.objectContaining({ source: "legacy.movie", read: 3, balanced: true })
        );
      });

      it.each([
        // Member 1044's Member number is Holly Martins's.
        ["of a rejected Member", { member_number: "1044" }, "Member was rejected"],
        ["with no out date", { date_hired: null }, "Rental has no out time"],
      ])("should reject a pre-2001 Rental %s with a reason", async (_, row, reason) => {
        const fixture = withOldFilms({ member_rent: [legacyMemberRent({ rental: 1, ...row })] });
        await loadStagingFixture(db, {
          ...fixture,
          member: [...fixture.member, legacyMember({ memberid: 1044, cardid: 1042 })],
        });

        const { report } = await runTransform();

        expect(await rentals()).toEqual([]);
        expect(await leftOut("legacy.member_rent", "rejected_row")).toEqual([["1", reason]]);
        expect(report.tables).toContainEqual(
          expect.objectContaining({ source: "legacy.member_rent", balanced: true })
        );
      });

      it("should end a pre-2001 Rental with no return date as Never returned, and take one returned before it went out as returned when it went out", async () => {
        await loadStagingFixture(
          db,
          withOldFilms({
            member_rent: [
              // Out on 1 January 2000, in Greenwich Mean Time.
              legacyMemberRent({ rental: 1, date_returned: null }),
              legacyMemberRent({ rental: 2, date_returned: 11680 }),
              legacyMemberRent({ rental: 3, date_returned: 11689 }),
            ],
          })
        );

        const { exitCode, report } = await runTransform();

        expect(exitCode).toBe(0);
        const newYearsDay = new Date("2000-01-01T00:00:00Z");
        expect((await rentals()).map((r) => [r.out_at, r.returned_at, r.ending])).toEqual([
          [newYearsDay, null, "never_returned"],
          [newYearsDay, newYearsDay, "returned"],
          [newYearsDay, newYearsDay, "returned"],
        ]);
        expect(report.checks.every((c) => c.passed)).toBe(true);
      });

      it("should number pre-2001 Rentals in the old system's order after every legacy rental ID from 2001 onwards, and new Rentals after them", async () => {
        await loadStagingFixture(
          db,
          withOldFilms({
            member_rental: [
              legacyMemberRental({ rentalid: 7, itemid: "1234-XA" }),
              // Dropped, since Member 7 was deleted, but its ID is still taken.
              legacyMemberRental({ rentalid: 993240, itemid: "1234-XA", memberid: 7 }),
            ],
            member_rent: [
              legacyMemberRent({ rental: 5, tape_number: "1234-E" }),
              legacyMemberRent({ rental: 3, tape_number: "1234-C" }),
            ],
          })
        );
        expect((await runTransform()).exitCode).toBe(0);

        expect((await rentals()).map((r) => [r.id, r.copy_label, r.provenance])).toEqual([
          [7, "1234-XA", "legacy_2001_onwards"],
          [993241, "1234-C", "legacy_pre_2001"],
          [993242, "1234-E", "legacy_pre_2001"],
        ]);
        const { rows } = await db.query(
          `insert into shop.rental
             (member_id, title_number, copy_id, out_at, due_at, rental_price_pence,
              overdue_rate_pence, provenance)
           select 1042, 1234, id, now(), now() + interval '7 days', 300, 100, 'new'
             from public.copy where label = '1234-XA'
           returning id`
        );
        expect(rows).toEqual([{ id: 993243 }]);
      });

      it("should report how many Rentals came from the 1997–2001 system, how many had no return date and how many it took as returned when they went out", async () => {
        await loadStagingFixture(
          db,
          withOldFilms({
            member_rental: [legacyMemberRental({ rentalid: 1, itemid: "1234-XA" })],
            member_rent: [
              legacyMemberRent({ rental: 1 }),
              legacyMemberRent({ rental: 2, date_returned: null }),
              legacyMemberRent({ rental: 3, date_returned: 11680 }),
              // Dropped, so not counted. Member 7 was deleted.
              legacyMemberRent({ rental: 4, member_number: "7", date_returned: 11680 }),
            ],
          })
        );

        const { report, summary } = await runTransform();

        expect(report.rentals).toEqual({
          count: 4,
          withCopy: 1,
          openFromBeforeCopyBought: 0,
          withoutCopy: 0,
          ofAnEarlierDisc: 0,
          out: 0,
          // Only those from 2001 onwards: the pre-2001 ones are counted on their own.
          neverReturned: 0,
          returnedBeforeOutSameDay: 0,
          returnedBeforeOutEarlierDay: 0,
          dueBeforeOut: 0,
          shelfChecks: { returned: 0, out: 0, neverReturned: 0 },
          shelfChecksReviewed: 0,
          pre2001: { count: 3, neverReturned: 1, returnedBeforeOut: 1 },
        });
        expect(summary).toContain(
          [
            "  0 shelf checks decided by review",
            "  3 from the 1997–2001 system, with no Copy, by their Title number",
            "    1 with no return date, so Never returned",
            "    1 returned before going out, so taken as returned then",
          ].join("\n")
        );
      });
    });

    describe("hard checks", () => {
      const ofCopyTitle =
        "Every Rental has a Title, and every Rental with a Copy is of its Copy's Title";
      const outOnce = "No Copy has two Rentals Out";
      const outInStock = "No Rental is Out on a Copy that isn't in stock";
      const openResolved =
        "Every legacy open Rental is Out, Never returned, or on the Shelf checks list and ended as decided there";

      /**
       * 1234-XA in stock, Out on Rental 1 and returned on Rental 2; 1234-XB missing, Never
       * returned on Rental 3; Rental 4 of a hard-deleted Copy of 5678; and 1234-XC in stock, open
       * since 2012 on Rental 5, so taken as returned after a shelf check.
       */
      async function transformRentals() {
        await loadStagingFixture(
          db,
          withMembers({
            item: [
              legacyItem({ itemid: "1234-XA", releaseid: 10 }),
              legacyItem({ itemid: "1234-XB", releaseid: 10, locationid: "MI" }),
              legacyItem({ itemid: "1234-XC", releaseid: 10 }),
            ],
            member_rental: [
              legacyMemberRental({ rentalid: 1, itemid: "1234-XA", ...outRecently, indate: null }),
              legacyMemberRental({ rentalid: 2, itemid: "1234-XA" }),
              legacyMemberRental({ rentalid: 3, itemid: "1234-XB", indate: null }),
              legacyMemberRental({ rentalid: 4, itemid: "5678-XZ" }),
              legacyMemberRental({ rentalid: 5, itemid: "1234-XC", indate: null }),
            ],
          })
        );
        return runTransform();
      }

      /** Reconciles what the transform wrote, changed as a broken one might, then undoes it. */
      async function reconcileChanged(change: string[]) {
        await db.query("begin");
        try {
          for (const sql of change) {
            await db.query(sql);
          }
          return await reconcile(db, new Date());
        } finally {
          await db.query("rollback");
        }
      }

      it("should pass when every Rental is of its Copy's Title, a Copy is Out at most once and only in stock, and every open Rental is resolved", async () => {
        const { exitCode, report, summary } = await transformRentals();

        expect(exitCode).toBe(0);
        for (const name of [ofCopyTitle, outOnce, outInStock, openResolved]) {
          expect(report.checks).toContainEqual({ name, passed: true, failures: 0, examples: [] });
          expect(summary).toContain(`ok    ${name}`);
        }
      });

      it("should fail when a Rental has no Title, or one other than its Copy's", async () => {
        expect((await transformRentals()).exitCode).toBe(0);

        const broken = await reconcileChanged([
          "alter table shop.rental alter column title_number drop not null",
          "update shop.rental set title_number = null where id = 4",
          // The database checks this only at commit, which never comes.
          "update shop.rental set title_number = 5678 where id = 2",
        ]);

        expect(broken.passed).toBe(false);
        expect(broken.checks).toContainEqual({
          name: ofCopyTitle,
          passed: false,
          failures: 2,
          examples: ["2", "4"],
        });
      });

      it("should fail when a Copy has two Rentals Out", async () => {
        expect((await transformRentals()).exitCode).toBe(0);

        const broken = await reconcileChanged([
          "drop index shop.rental_one_out_per_copy",
          "update shop.rental set ending = null, returned_at = null where id = 2",
        ]);

        expect(broken.passed).toBe(false);
        expect(broken.checks).toContainEqual({
          name: outOnce,
          passed: false,
          failures: 1,
          examples: ["1234-XA"],
        });
      });

      it("should fail when a Rental is Out on a Copy that isn't in stock", async () => {
        expect((await transformRentals()).exitCode).toBe(0);

        const broken = await reconcileChanged([
          "update public.copy set copy_state_code = 'missing' where label = '1234-XA'",
        ]);

        expect(broken.passed).toBe(false);
        expect(broken.checks).toContainEqual({
          name: outInStock,
          passed: false,
          failures: 1,
          examples: ["1"],
        });
      });

      it("should fail when a legacy open Rental is taken as returned without a shelf check, or doesn't end as decided on the list", async () => {
        expect((await transformRentals()).exitCode).toBe(0);

        const broken = await reconcileChanged([
          // Out, as legacy records it, but now returned.
          "update shop.rental set ending = 'returned', returned_at = out_at where id = 1",
          // On the list as returned, but Never returned.
          "update shop.rental set ending = 'never_returned', returned_at = null where id = 5",
        ]);

        expect(broken.passed).toBe(false);
        expect(broken.checks).toContainEqual({
          name: openResolved,
          passed: false,
          failures: 2,
          examples: ["1", "5"],
        });
      });
    });
  });

  describe("Notes", () => {
    /** Each note, with its Copy's label in place of the Copy's internal ID. */
    async function notes() {
      const { rows } = await db.query(
        `select n.id, n.member_id, n.rental_id, c.label as copy, n.text, n.created_at,
                n.expires_at
           from shop.note n
           left join public.copy c on c.id = n.copy_id
          order by n.id`
      );
      return rows;
    }

    /**
     * Holly Martins (1042) and Anna Schmidt (1043), The Third Man's Copy 1234-XA, and Holly's
     * Rental 7 of it.
     */
    function withRentals(fixture: LegacyFixture): LegacyFixture {
      return withCopies([legacyItem({ itemid: "1234-XA", releaseid: 10 })], {
        member: [
          legacyMember({ memberid: 1042 }),
          legacyMember({ memberid: 1043, forenames: "Anna", surname: "Schmidt" }),
        ],
        member_rental: [legacyMemberRental({ rentalid: 7, itemid: "1234-XA" })],
        ...fixture,
      });
    }

    it("should carry a note about a Member over to that Member, keyed by its legacy note ID, with its text and times as staged", async () => {
      await loadStagingFixture(
        db,
        withRentals({
          note: [
            legacyNote({
              noteid: 51,
              memberid: 1043,
              // As staff typed it, surrounding spaces and line breaks included.
              notes: " £5 subs\r\n\tpaid in cash ",
              createdate: "2019-07-05 14:31:07",
              expiredate: "2019-08-01 00:00:00",
            }),
            legacyNote({ noteid: 52, createdate: null, expiredate: null }),
          ],
        })
      );

      const { exitCode, report, summary } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await notes()).toEqual([
        {
          id: 51,
          member_id: 1043,
          rental_id: null,
          copy: null,
          text: " £5 subs\r\n\tpaid in cash ",
          // The shop's local time in Bristol, in British Summer Time.
          created_at: new Date("2019-07-05T13:31:07Z"),
          expires_at: new Date("2019-07-31T23:00:00Z"),
        },
        {
          id: 52,
          member_id: 1042,
          rental_id: null,
          copy: null,
          text: "Prefers subtitles to dubbing",
          created_at: null,
          expires_at: null,
        },
      ]);
      expect(report.tables).toContainEqual({
        source: "legacy.note",
        target: "shop.note",
        read: 2,
        written: 2,
        dropped: {},
        rejected: {},
        difference: 0,
        balanced: true,
      });
      expect(summary).toContain(
        [
          "  legacy.note -> shop.note",
          "    read 2, written 2, dropped 0, rejected 0: ok",
        ].join("\n")
      );
    });

    it("should number a new note after every legacy one, written or not", async () => {
      await loadStagingFixture(
        db,
        withRentals({
          note: [legacyNote({ noteid: 3 }), legacyNote({ noteid: 290400, notes: null })],
        })
      );
      expect((await runTransform()).exitCode).toBe(0);

      // What load copies to the target, so new notes there are numbered after them too.
      const { rows: sequences } = await db.query(
        `select last_value from pg_sequences
          where schemaname = 'shop' and sequencename = 'note_id_seq'`
      );
      expect(sequences).toEqual([{ last_value: "290400" }]);
      const { rows } = await db.query(
        `insert into shop.note (member_id, text) values (1042, 'Wants the director''s cut')
         returning id`
      );

      expect(rows).toEqual([{ id: 290401 }]);
    });

    it("should attach a note about a Rental to that Rental, and one about a till payment or linked to no Rental to its Member", async () => {
      await loadStagingFixture(
        db,
        withRentals({
          note: [
            legacyNote({ noteid: 1, rentalid: 7, notes: "(autoreturn thru door)" }),
            // RentalID -1 links a note to a payment at the till, which isn't carried over.
            legacyNote({ noteid: 2, rentalid: -1, notes: "£5 subs" }),
            legacyNote({ noteid: 3, rentalid: 0 }),
            legacyNote({ noteid: 4, rentalid: null }),
            // Copy labels on a Member's notes say nothing about what they're about.
            legacyNote({ noteid: 5, rentalid: null, itemid: "1234-XA" }),
          ],
        })
      );

      const { exitCode } = await runTransform();

      expect(exitCode).toBe(0);
      expect(
        (await notes()).map((n) => [n.id, n.member_id, n.rental_id, n.copy, n.text])
      ).toEqual([
        [1, null, 7, null, "(autoreturn thru door)"],
        [2, 1042, null, null, "£5 subs"],
        [3, 1042, null, null, "Prefers subtitles to dubbing"],
        [4, 1042, null, null, "Prefers subtitles to dubbing"],
        [5, 1042, null, null, "Prefers subtitles to dubbing"],
      ]);
    });

    it("should attach a note about a Rental that was rejected, dropped or never there to its Member instead", async () => {
      await loadStagingFixture(
        db,
        withRentals({
          member_rental: [
            legacyMemberRental({ rentalid: 7, itemid: "1234-XA" }),
            // Rejected: its label names no Title.
            legacyMemberRental({ rentalid: 8, itemid: "999-XZ" }),
            // Dropped: Member 7 was deleted.
            legacyMemberRental({ rentalid: 9, itemid: "1234-XA", memberid: 7 }),
          ],
          // A pre-2001 Rental, which is numbered 10, after every legacy rental ID.
          member_rent: [legacyMemberRent({ rental: 1 })],
          movie: [legacyMovie("1234", "THE THIRD MAN")],
          note: [
            legacyNote({ noteid: 1, rentalid: 8 }),
            legacyNote({ noteid: 2, rentalid: 9, memberid: 1043 }),
            // Legacy has no Rental 10.
            legacyNote({ noteid: 3, rentalid: 10 }),
          ],
        })
      );

      const { exitCode } = await runTransform();

      expect(exitCode).toBe(0);
      const { rows: rental10 } = await db.query(
        "select provenance from shop.rental where id = 10"
      );
      expect(rental10).toEqual([{ provenance: "legacy_pre_2001" }]);
      expect((await notes()).map((n) => [n.id, n.member_id, n.rental_id])).toEqual([
        [1, 1042, null],
        [2, 1043, null],
        [3, 1042, null],
      ]);
    });

    it("should attach a note with Member -1 and a Copy label to the Copy of that label, trimmed and uppercased", async () => {
      await loadStagingFixture(
        db,
        withRentals({
          note: [
            legacyNote({
              noteid: 1,
              memberid: -1,
              itemid: " 1234-xa",
              notes: "Scratched, skips at 1:02:10",
            }),
          ],
        })
      );

      const { exitCode } = await runTransform();

      expect(exitCode).toBe(0);
      expect((await notes()).map((n) => [n.id, n.member_id, n.rental_id, n.copy, n.text])).toEqual(
        [[1, null, null, "1234-XA", "Scratched, skips at 1:02:10"]]
      );
    });

    it("should drop a note with Member -1 about a Copy that isn't in the catalogue", async () => {
      await loadStagingFixture(
        db,
        withRentals({
          // Hard-deleted by the old system.
          note: [legacyNote({ noteid: 1, memberid: -1, itemid: "1234-XZ" })],
        })
      );

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await notes()).toEqual([]);
      expect(await leftOut("legacy.note", "dropped_row")).toEqual([["1", "Copy not in catalogue"]]);
      expect(report.tables).toContainEqual(
        expect.objectContaining({
          source: "legacy.note",
          dropped: { "Copy not in catalogue": 1 },
          balanced: true,
        })
      );
    });

    it("should drop a note with Member -1 written over a week before its Copy was bought, as an earlier disc's", async () => {
      // 1234-XA was bought on 15 September 2005.
      const aboutCopy = { memberid: -1, itemid: "1234-XA" };
      await loadStagingFixture(
        db,
        withRentals({
          note: [
            legacyNote({ noteid: 1, ...aboutCopy, createdate: "2005-09-07 18:00:00" }),
            // A bought date typed in late.
            legacyNote({ noteid: 2, ...aboutCopy, createdate: "2005-09-08 09:00:00" }),
            legacyNote({ noteid: 3, ...aboutCopy, createdate: null }),
          ],
        })
      );

      const { exitCode, report } = await runTransform();

      expect(exitCode).toBe(0);
      expect((await notes()).map((n) => [n.id, n.copy])).toEqual([
        [2, "1234-XA"],
        [3, "1234-XA"],
      ]);
      expect(await leftOut("legacy.note", "dropped_row")).toEqual([
        ["1", "Copy note from over a week before its Copy was bought"],
      ]);
      expect(report.tables).toContainEqual(
        expect.objectContaining({
          source: "legacy.note",
          dropped: { "Copy note from over a week before its Copy was bought": 1 },
          balanced: true,
        })
      );
    });

    it("should drop a notice-board note, which has Member 0", async () => {
      await loadStagingFixture(
        db,
        withRentals({
          note: [legacyNote({ noteid: 1, memberid: 0, notes: "Back at 2, Dave" })],
        })
      );

      const { exitCode } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await notes()).toEqual([]);
      expect(await leftOut("legacy.note", "dropped_row")).toEqual([["1", "notice-board note"]]);
    });

    it("should drop a note of a deleted Member, even about a Rental that was written", async () => {
      await loadStagingFixture(
        db,
        withRentals({
          // Member 7 was deleted.
          note: [
            legacyNote({ noteid: 1, memberid: 7 }),
            legacyNote({ noteid: 2, memberid: 7, rentalid: 7 }),
          ],
        })
      );

      const { exitCode } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await notes()).toEqual([]);
      expect(await leftOut("legacy.note", "dropped_row")).toEqual([
        ["1", "Member deleted"],
        ["2", "Member deleted"],
      ]);
    });

    it.each([
      ["with no text", null],
      ["with empty text", ""],
      ["with only spaces and line breaks", " \r\n\t "],
    ])("should drop a blank note: one %s", async (_, text) => {
      await loadStagingFixture(db, withRentals({ note: [legacyNote({ noteid: 1, notes: text })] }));

      const { exitCode } = await runTransform();

      expect(exitCode).toBe(0);
      expect(await notes()).toEqual([]);
      expect(await leftOut("legacy.note", "dropped_row")).toEqual([["1", "blank note"]]);
    });

    it("should drop a note with no Member, or Member -1 and no Copy label, unless its Rental was written", async () => {
      await loadStagingFixture(
        db,
        withRentals({
          note: [
            legacyNote({ noteid: 1, memberid: null }),
            legacyNote({ noteid: 2, memberid: -1 }),
            legacyNote({ noteid: 3, memberid: -1, itemid: " " }),
            legacyNote({ noteid: 4, memberid: null, rentalid: 7 }),
          ],
        })
      );

      const { exitCode } = await runTransform();

      expect(exitCode).toBe(0);
      expect((await notes()).map((n) => [n.id, n.member_id, n.rental_id])).toEqual([
        [4, null, 7],
      ]);
      expect(await leftOut("legacy.note", "dropped_row")).toEqual([
        ["1", "no Member"],
        ["2", "no Member"],
        ["3", "no Member"],
      ]);
    });

    it("should reject a note of a rejected Member with a reason", async () => {
      const fixture = withRentals({ note: [legacyNote({ noteid: 1, memberid: 1044 })] });
      await loadStagingFixture(db, {
        ...fixture,
        // Member 1044's Member number is Holly Martins's.
        member: [...fixture.member, legacyMember({ memberid: 1044, cardid: 1042 })],
      });

      const { report } = await runTransform();

      expect(await notes()).toEqual([]);
      expect(await leftOut("legacy.note", "rejected_row")).toEqual([["1", "Member was rejected"]]);
      expect(report.tables).toContainEqual(
        expect.objectContaining({ source: "legacy.note", balanced: true })
      );
    });

    it("should report how many notes are on Members, Rentals and Copies, and how many are on their Member because their Rental wasn't written", async () => {
      await loadStagingFixture(
        db,
        withRentals({
          member_rental: [
            legacyMemberRental({ rentalid: 7, itemid: "1234-XA" }),
            // Rejected: its label names no Title.
            legacyMemberRental({ rentalid: 8, itemid: "999-XZ" }),
          ],
          note: [
            legacyNote({ noteid: 1 }),
            legacyNote({ noteid: 2, rentalid: -1 }),
            legacyNote({ noteid: 3, rentalid: 7 }),
            legacyNote({ noteid: 4, rentalid: 8 }),
            legacyNote({ noteid: 5, memberid: -1, itemid: "1234-XA" }),
            // Dropped, so not counted.
            legacyNote({ noteid: 6, memberid: 0 }),
          ],
        })
      );

      const { report, summary } = await runTransform();

      expect(report.notes).toEqual({
        count: 5,
        onMembers: 3,
        onMembersForRentalsNotWritten: 1,
        onRentals: 1,
        onCopies: 1,
      });
      expect(summary).toContain(
        [
          "Notes",
          "  5 notes",
          "  3 on Members",
          "    1 about a Rental that wasn't written",
          "  1 on Rentals",
          "  1 on Copies",
        ].join("\n")
      );
    });
  });

  describe("reconciliation", () => {
    it("should fail the run when a legacy row is unaccounted for, naming the table and the difference", async () => {
      // The legacy primary key rules out a repeated Title number, so no rule handles one:
      // the second row is neither written, dropped nor rejected.
      await loadStagingFixture(db, {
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

    it("should check that no Title number differs from legacy except through the merge map", async () => {
      await loadStagingFixture(db, {
        certification: legacyCertifications,
        title: [
          legacyTitle({ titleid: 7, title1: " THE THIRD  MAN" }),
          legacyTitle({ titleid: 9, title1: "BRIEF ENCOUNTER" }),
        ],
      });

      const { report, summary } = await runTransform();

      expect(report.checks).toContainEqual({
        name: "No Title number differs from legacy except through the merge map",
        passed: true,
        failures: 0,
        examples: [],
      });
      expect(summary).toContain(
        "ok    No Title number differs from legacy except through the merge map"
      );
    });

    describe("Copy checks", () => {
      const present =
        "Every legacy Copy that isn't Retired is present with the same Copy label, under the same Title or, if it was merged, its surviving Title";
      const inStock = "No in-stock Copy is rejected";
      const counts =
        "Copy counts per Copy state equal the counts the mapping predicts from the legacy codes";

      /** Release 10 of Title 1234, Release 30 of Title 999 (not a Title), and the Copies. */
      function withRejectedRelease(item: StagingRow[]): LegacyFixture {
        return withCopies(item, {
          release: [
            legacyRelease({ releaseid: 10, titleid: 1234 }),
            legacyRelease({ releaseid: 30, titleid: 999 }),
          ],
        });
      }

      it("should pass when every Copy that isn't Retired comes through in its Copy state", async () => {
        await loadStagingFixture(
          db,
          withRejectedRelease([
            legacyItem({ itemid: "1234-XA", releaseid: 10, locationid: "MA" }),
            legacyItem({ itemid: "1234-XB", releaseid: 10, locationid: "DA" }),
            legacyItem({ itemid: "1234-XC", releaseid: 10, locationid: "MI" }),
            legacyItem({ itemid: "1234-XD", releaseid: 10, locationid: "ST" }),
            legacyItem({ itemid: "1234-XE", releaseid: 10, locationid: "DE" }),
            // A Retired Copy may be rejected without failing a check.
            legacyItem({ itemid: "999-XA", releaseid: 30, locationid: "DE" }),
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
        await loadStagingFixture(
          db,
          withRejectedRelease([
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            legacyItem({ itemid: "999-XA", releaseid: 30, locationid: "MI" }),
          ])
        );

        const { exitCode, report } = await runTransform();

        expect(exitCode).toBe(1);
        expect(report.checks).toContainEqual({
          name: present,
          passed: false,
          failures: 1,
          examples: ["999-XA"],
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
        await loadStagingFixture(
          db,
          withRejectedRelease([
            legacyItem({ itemid: "1234-XA", releaseid: 10 }),
            legacyItem({ itemid: "999-XA", releaseid: 30, locationid: "MA" }),
            legacyItem({ itemid: "999-XB", releaseid: 30, locationid: "DE" }),
          ])
        );

        const { exitCode, report, summary } = await runTransform();

        expect(exitCode).toBe(1);
        expect(report.checks).toContainEqual({
          name: inStock,
          passed: false,
          failures: 1,
          examples: ["999-XA"],
        });
        expect(summary).toContain(`FAIL  ${inStock}: 1 failing, e.g. 999-XA`);
      });
    });

    describe("visibility check", () => {
      const visible =
        "Every Title that has an in-stock Copy, or its surviving Title if it was merged, is present and publicly visible, unless its in-stock Copies are hidden";

      it("should fail the run when a Title with an in-stock Copy that isn't hidden isn't publicly visible", async () => {
        await loadStagingFixture(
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
        await loadStagingFixture(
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
      await loadStagingFixture(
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
      await loadStagingFixture(db, {
        certification: legacyCertifications,
        title: [
          legacyTitle({ titleid: 1 }),
          legacyTitle({ titleid: 2, rating: 9 }),
        ],
      });

      const { files, report, summary } = await runTransform();

      expect(files.sort()).toEqual([
        "reconciliation.json",
        "reconciliation.txt",
        "review-lists",
      ]);
      expect(report.passed).toBe(true);
      expect(report.tables.map((t) => [t.source, t.read])).toEqual([
        ["legacy.certification", 4],
        ["legacy.title", 2],
        ["legacy.format", 0],
        ["legacy.release", 0],
        ["legacy.status", 0],
        ["legacy.item", 0],
        ["legacy.language", 0],
        ["legacy.spoken", 0],
        ["legacy.category", 0],
        ["legacy.titlecategory", 0],
        ["legacy.country", 0],
        // Each Title's Country, which every fixture Title has.
        ["legacy.nationality", 2],
        ["legacy.role", 0],
        ["legacy.person", 0],
        ["legacy.titleperson", 0],
        ["legacy.rental", 0],
        ["legacy.rent", 0],
        ["legacy.itemaudit", 0],
        ["legacy.member", 0],
        ["legacy.member_rental", 0],
        ["legacy.member_rent", 0],
        ["legacy.movie", 0],
        ["legacy.note", 0],
        ["website.titles", 0],
        ["website.news", 0],
        ["website.featured", 0],
        ["website.languages", 0],
        ["Staff file", 1],
      ]);
      expect(summary).toContain(
        [
          "  legacy.title -> public.title",
          "    read 2, written 1, dropped 0, rejected 1: ok",
          "    rejected 1: Rating is outside 1 to 5",
        ].join("\n")
      );
      expect(summary).toContain("ok    All override files and the Staff file are valid");
      expect(summary).toContain(["Invalid override files and Staff file", "  none"].join("\n"));
    });
  });
});
