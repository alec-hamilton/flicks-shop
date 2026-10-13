import type { Client } from "pg";
import { connectTestDatabase, loadStagingFixture } from "./testing/testDatabase";

describe("staging", () => {
  let db: Client;

  beforeAll(async () => {
    db = await connectTestDatabase();
  });

  afterAll(async () => {
    await db.end();
  });

  // The extract selects exactly the staging columns from SQL Server, so these are all it reads.
  it("should hold the rental history for popularity reduced to what was rented and when, identifying no one", async () => {
    await loadStagingFixture(db, {});

    const { rows } = await db.query(
      `select table_name as table,
              array_agg(column_name::text order by ordinal_position) as columns
         from information_schema.columns
        where table_schema = 'legacy' and table_name in ('rental', 'rent', 'itemaudit')
        group by table_name
        order by table_name`
    );

    expect(rows).toEqual([
      { table: "itemaudit", columns: ["itemid"] },
      { table: "rent", columns: ["movie_number", "tape_number", "date_hired"] },
      { table: "rental", columns: ["itemid", "outdate"] },
    ]);
  });

  it("should hold the Members' Rentals from 2001 onwards without their reservation and note links", async () => {
    await loadStagingFixture(db, {});

    const { rows } = await db.query(
      `select array_agg(column_name::text order by ordinal_position) as columns
         from information_schema.columns
        where table_schema = 'legacy' and table_name = 'member_rental'`
    );

    expect(rows[0].columns).toEqual([
      "rentalid",
      "itemid",
      "memberid",
      "outdate",
      "duedate",
      "indate",
      "rentalcost",
      "overduecost",
    ]);
  });

  it("should hold the Members' pre-2001 Rentals reduced to who rented which Copy of which Title and when, and the old system's films reduced to Title number and name", async () => {
    await loadStagingFixture(db, {});

    const { rows } = await db.query(
      `select table_name as table,
              array_agg(column_name::text order by ordinal_position) as columns
         from information_schema.columns
        where table_schema = 'legacy' and table_name in ('member_rent', 'movie')
        group by table_name
        order by table_name`
    );

    expect(rows).toEqual([
      {
        table: "member_rent",
        columns: [
          "rental",
          "member_number",
          "tape_number",
          "movie_number",
          "date_hired",
          "date_returned",
        ],
      },
      { table: "movie", columns: ["movie_number", "title"] },
    ]);
  });

  it("should hold the legacy notes without their creator", async () => {
    await loadStagingFixture(db, {});

    const { rows } = await db.query(
      `select array_agg(column_name::text order by ordinal_position) as columns
         from information_schema.columns
        where table_schema = 'legacy' and table_name = 'note'`
    );

    expect(rows[0].columns).toEqual([
      "noteid",
      "createdate",
      "expiredate",
      "memberid",
      "rentalid",
      "itemid",
      "notes",
    ]);
  });

  it("should hold the legacy Members without their password, marketing flags or access level", async () => {
    await loadStagingFixture(db, {});

    const { rows } = await db.query(
      `select array_agg(column_name::text order by ordinal_position) as columns
         from information_schema.columns
        where table_schema = 'legacy' and table_name = 'member'`
    );

    expect(rows[0].columns).toEqual([
      "memberid",
      "cardid",
      "forenames",
      "surname",
      "address",
      "hometel",
      "worktel",
      "mobile",
      "email",
      "joindate",
      "addrdate",
      "emaildate",
      "studentdate",
      "specterms",
      "showoverdues",
      "balance",
    ]);
  });

  // `extract website` selects exactly the staging columns from the website database.
  it("should hold no OMDb image link from the website, nor any of its catalogue but the names and poster paths of its titles", async () => {
    await loadStagingFixture(db, {});

    const { rows } = await db.query(
      `select table_name as table,
              array_agg(column_name::text order by ordinal_position) as columns
         from information_schema.columns
        where table_schema = 'website'
        group by table_name
        order by table_name`
    );

    expect(rows).toEqual([
      { table: "featured", columns: ["id", "description", "created_at", "updated_at"] },
      { table: "languages", columns: ["id", "language", "iso639_1"] },
      { table: "nationalities", columns: ["id", "country", "iso3166_1"] },
      {
        table: "news",
        columns: [
          "id",
          "title",
          "content",
          "button_title",
          "button_link",
          "created_at",
          "updated_at",
        ],
      },
      { table: "titles", columns: ["id", "title", "tmdb_image_path"] },
    ]);
  });
});
