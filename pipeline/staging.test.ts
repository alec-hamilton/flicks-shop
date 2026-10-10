import type { Client } from "pg";
import { connectTestDatabase, loadLegacyFixture } from "./testing/testDatabase";

describe("legacy staging", () => {
  let db: Client;

  beforeAll(async () => {
    db = await connectTestDatabase();
  });

  afterAll(async () => {
    await db.end();
  });

  // The extract selects exactly the staging columns from SQL Server, so these are all it reads.
  it("should hold the rental history reduced to what was rented and when, with no Member columns", async () => {
    await loadLegacyFixture(db, {});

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
});
