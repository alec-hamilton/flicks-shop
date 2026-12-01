import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Client, DatabaseError } from "pg";
import { repoRoot } from "./config";
import { connectTestDatabase, loadStagingFixture } from "./testing/testDatabase";

/**
 * Every table and view in the catalogue database and what the public API roles, and
 * catalogue_reader with them, may do with it.
 * Closed by default: a new one fails the first test until it is listed here.
 */
const expectedAccess: Record<string, "read" | "none"> = {
  "legacy.as_of": "none",
  "legacy.category": "none",
  "legacy.certification": "none",
  "legacy.country": "none",
  "legacy.format": "none",
  "legacy.item": "none",
  "legacy.itemaudit": "none",
  "legacy.language": "none",
  "legacy.member": "none",
  "legacy.member_rent": "none",
  "legacy.member_rental": "none",
  "legacy.movie": "none",
  "legacy.nationality": "none",
  "legacy.note": "none",
  "legacy.person": "none",
  "legacy.release": "none",
  "legacy.rent": "none",
  "legacy.rental": "none",
  "legacy.role": "none",
  "legacy.spoken": "none",
  "legacy.status": "none",
  "legacy.title": "none",
  "legacy.titlecategory": "none",
  "legacy.titleperson": "none",
  "pipeline.attributed_rental": "none",
  "pipeline.category_old_code": "none",
  "pipeline.decided_title_country": "none",
  "pipeline.dropped_row": "none",
  "pipeline.invalid_override": "none",
  "pipeline.rejected_row": "none",
  "pipeline.review_list_row": "none",
  "pipeline.reviewed_balance": "none",
  "pipeline.shelf_check": "none",
  "pipeline.staff_file_row": "none",
  "pipeline.unmatched_original_language": "none",
  "public.category": "read",
  "public.certification": "read",
  // Labels and purchase prices stay off the public API.
  "public.copy": "none",
  "public.copy_state": "read",
  "public.country": "read",
  "public.credit": "read",
  "public.featured_item": "read",
  // Title numbers in Staff's order, which the home page shows.
  "public.featured_title": "read",
  "public.format": "read",
  "public.language": "read",
  "public.news_item": "read",
  "public.person": "read",
  "public.release": "read",
  // Derived from Copies and Rentals, which it reads with its owner's rights: counts and Due dates,
  // with no Rental, Member or Copy label.
  "public.release_stock": "read",
  "public.role": "read",
  // With its all-time rental count, a count that identifies no one.
  "public.title": "read",
  "public.title_category": "read",
  "public.title_country": "read",
  "public.title_language": "read",
  // Old Title numbers and their survivors, which the website redirects the old ones' links to.
  "public.title_merge": "read",
  // Title numbers the old system used, which only the admin needs.
  "public.used_title_number": "none",
  // Derived from Copies, which it reads with its owner's rights.
  "public.title_visibility": "read",
  // Member data, in a schema the Data API never serves (ADR-0004).
  "shop.balance": "none",
  "shop.balance_entry": "none",
  "shop.member": "none",
  "shop.note": "none",
  "shop.rental": "none",
  // Who may use the admin, which reaches it from server code (ADR-0005).
  "shop.staff": "none",
  // Notes Staff leave each other, which can name a Member.
  "shop.staff_note": "none",
  "website.featured": "none",
  "website.languages": "none",
  "website.news": "none",
  "website.titles": "none",
};

/**
 * The views among them. Postgres refuses every write through views like these whatever the
 * grants, so trying one proves nothing: a role must hold no write privilege on them instead.
 */
const views = ["public.release_stock", "public.title_visibility", "shop.balance"];

/** Schemas that come with Supabase's Postgres image or CLI rather than our migrations. */
const supabaseSchemas = [
  "auth",
  "extensions",
  "graphql",
  "graphql_public",
  "information_schema",
  "pg_catalog",
  "pg_toast",
  "pgbouncer",
  "realtime",
  "storage",
  "supabase_migrations",
  "vault",
];

const publicRoles = ["anon", "authenticated"];

/** The app's role for public pages, granted anon, so it sees what the Data API shows (ADR-0005). */
const catalogueReader = "catalogue_reader";

/** The member schema, which the Data API never serves (ADR-0004). */
const memberSchema = "shop";

/** The app's role for Staff server code (ADR-0005). */
const shopStaff = "shop_staff";

/** The schemas whose every table shop_staff reads and writes: the catalogue and member data. */
const shopStaffSchemas = ["public", memberSchema];

/**
 * The tables among them shop_staff never deletes from: Members, since once a member, always a
 * member (ADR-0003). An erasure request is handled by hand.
 */
const undeletableByShopStaff = ["shop.member"];

/** The nightly Backup's role, which the app never connects as (ADR-0013). */
const backupReader = "backup_reader";

/** The schemas a Backup holds: the catalogue, member data, and the migrations they're on. */
const backupSchemas = ["public", memberSchema, "supabase_migrations"];

/** The Supabase configs, each setting which schemas its Data API serves. */
const supabaseConfigs = [
  "supabase/config.toml",
  // The local dev target, standing in for the hosted project.
  "supabase/target/supabase/config.toml",
];

/** The schemas a Supabase config has the Data API serve: the `schemas` of its `[api]` table. */
async function exposedSchemas(configFile: string): Promise<string[]> {
  const config = await readFile(path.join(repoRoot, configFile), "utf8");
  const api = config.split(/^(?=\[)/m).find((t) => t.startsWith("[api]\n"));
  const schemas = api?.match(/^schemas\s*=\s*(\[[^\]]*\])/m);
  if (!schemas) {
    throw new Error(`${configFile} sets no [api] schemas`);
  }
  return JSON.parse(schemas[1]);
}
const insufficientPrivilege = "42501";

const tables = Object.keys(expectedAccess);
const readable = tables.filter((t) => expectedAccess[t] === "read");
const unreadable = tables.filter((t) => expectedAccess[t] === "none");
const baseTables = tables.filter((t) => !views.includes(t));
const inShopStaffSchema = (t: string) => shopStaffSchemas.includes(t.split(".")[0]);
const shopStaffTables = baseTables.filter(inShopStaffSchema);
const deletableByShopStaff = shopStaffTables.filter((t) => !undeletableByShopStaff.includes(t));
const shopStaffViews = views.filter(inShopStaffSchema);
const outsideShopStaffSchemas = tables.filter((t) => !inShopStaffSchema(t));

/** The policy that lets shop_staff read and write every row, as `rowLevelSecurity` describes it. */
const shopStaffPolicy = `PERMISSIVE ALL to {${shopStaff}} using (true) with check (true)`;

describe("database access", () => {
  let db: Client;
  /** The user the migrations ran as, and the tests connect as. */
  let migrator: string;

  beforeAll(async () => {
    db = await connectTestDatabase();
    // The staging schemas sit in the same local database as the clean catalogue.
    await loadStagingFixture(db, {});
    const { rows } = await db.query("select current_user as name");
    migrator = rows[0].name;
  });

  afterAll(async () => {
    await db.end();
  });

  /**
   * Runs a query as a role and rolls it back, after any statements given to run first as the
   * migrations' user. Returns its rows.
   */
  async function rowsAs(
    role: string,
    sql: string,
    first: string[] = []
  ): Promise<Record<string, unknown>[]> {
    await db.query("begin");
    try {
      for (const statement of first) {
        await db.query(statement);
      }
      // The migrations' user administers the roles they create but can only become one it has
      // joined. Named, since Supabase's Postgres crashes on joining as current_user.
      await db.query(`grant ${role} to ${migrator}`);
      await db.query(`set local role ${role}`);
      return (await db.query(sql)).rows;
    } finally {
      await db.query("rollback");
    }
  }

  /** Runs a statement as a role and rolls it back. Returns the SQLSTATE it failed with, if any. */
  async function attemptAs(role: string, sql: string): Promise<string | null> {
    try {
      await rowsAs(role, sql);
      return null;
    } catch (error) {
      return (error as DatabaseError).code ?? "unknown";
    }
  }

  async function updatableColumn(table: string): Promise<string> {
    const [schema, name] = table.split(".");
    const { rows } = await db.query(
      `select column_name from information_schema.columns
        where table_schema = $1 and table_name = $2
          and is_identity = 'NO' and is_generated = 'NEVER'
        order by ordinal_position limit 1`,
      [schema, name]
    );
    return rows[0].column_name;
  }

  /** A statement of each kind that writes to a table, changing nothing. */
  async function writesTo(table: string): Promise<string[]> {
    const column = await updatableColumn(table);
    return [
      `insert into ${table} default values`,
      `update ${table} set ${column} = ${column} where false`,
      `delete from ${table} where false`,
      `truncate ${table}`,
    ];
  }

  /** The privileges a role holds that write to a view. Column grants count: they allow writes. */
  async function writePrivilegesOn(
    role: string,
    view: string
  ): Promise<string[]> {
    const { rows } = await db.query(
      `select privilege
         from unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) privilege
        where case
                when privilege in ('INSERT', 'UPDATE')
                  then has_any_column_privilege($1, $2, privilege)
                else has_table_privilege($1, $2, privilege)
              end`,
      [role, view]
    );
    return rows.map((r) => r.privilege);
  }

  /**
   * Each table in a schema, whether it has row level security on, and its policies, described.
   * Given a role, only the policies for it.
   */
  async function rowLevelSecurity(
    schema: string,
    role: string | null = null
  ): Promise<{ table: string; rowLevelSecurity: boolean; policies: string[] }[]> {
    const { rows } = await db.query(
      `select format('%I.%I', n.nspname, c.relname) as table,
              c.relrowsecurity as "rowLevelSecurity",
              array(select format('%s %s to %s using (%s) with check (%s)',
                                  p.permissive, p.cmd, p.roles, p.qual, p.with_check)
                      from pg_policies p
                     where p.schemaname = n.nspname and p.tablename = c.relname
                       and ($2::name is null or $2 = any (p.roles))
                     order by 1) as policies
         from pg_class c
         join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = $1 and c.relkind in ('r', 'p')
        order by 1`,
      [schema, role]
    );
    return rows;
  }

  /** The privileges every role holds, as `privilegesOf` lists them: a new role's, granted nothing. */
  async function privilegesOfEveryRole(): Promise<string[]> {
    await db.query("begin");
    try {
      await db.query("create role granted_nothing");
      return await privilegesOf("granted_nothing");
    } finally {
      await db.query("rollback");
    }
  }

  /**
   * Every privilege a role holds, directly or through the roles it has the privileges of, on
   * every relation, sequence, schema, function and database, Supabase's own included.
   */
  async function privilegesOf(role: string): Promise<string[]> {
    const { rows } = await db.query(
      `select format('table %I.%I %s', n.nspname, c.relname, privilege) as privilege
         from pg_class c
         join pg_namespace n on n.oid = c.relnamespace
        cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE',
                                'REFERENCES', 'TRIGGER']) privilege
        where c.relkind in ('r', 'p', 'v', 'm', 'f')
          and (has_table_privilege($1, c.oid, privilege)
               or privilege in ('SELECT', 'INSERT', 'UPDATE', 'REFERENCES')
                  and has_any_column_privilege($1, c.oid, privilege))
       union all
       select format('sequence %I.%I %s', n.nspname, c.relname, privilege)
         from pg_class c
         join pg_namespace n on n.oid = c.relnamespace
        cross join unnest(array['USAGE', 'SELECT', 'UPDATE']) privilege
        where c.relkind = 'S' and has_sequence_privilege($1, c.oid, privilege)
       union all
       select format('schema %I %s', n.nspname, privilege)
         from pg_namespace n
        cross join unnest(array['USAGE', 'CREATE']) privilege
        where has_schema_privilege($1, n.oid, privilege)
       union all
       select format('function %s EXECUTE', p.oid::regprocedure)
         from pg_proc p
        where has_function_privilege($1, p.oid, 'EXECUTE')
       union all
       select format('database %I %s', d.datname, privilege)
         from pg_database d
        cross join unnest(array['CONNECT', 'CREATE', 'TEMPORARY']) privilege
        where has_database_privilege($1, d.oid, privilege)
        order by 1`,
      [role]
    );
    return rows.map((r) => r.privilege);
  }

  /** The roles whose privileges a role has: itself, and those it is granted and inherits. */
  async function rolesActingAs(role: string): Promise<string[]> {
    const { rows } = await db.query(
      `select rolname from pg_roles where pg_has_role($1, oid, 'USAGE') order by 1`,
      [role]
    );
    return rows.map((r) => r.rolname);
  }

  it("should have an access decision for every table and view", async () => {
    const { rows } = await db.query(
      `select n.nspname || '.' || c.relname as name, c.relkind = 'v' as "isView"
         from pg_class c
         join pg_namespace n on n.oid = c.relnamespace
        where c.relkind in ('r', 'p', 'v', 'm', 'f')
          and n.nspname <> all ($1)
          and n.nspname not like 'pg_temp%'
          and n.nspname not like 'pg_toast_temp%'
        order by 1`,
      [supabaseSchemas]
    );

    expect(rows.map((r) => r.name)).toEqual([...tables].sort());
    expect(rows.filter((r) => r.isView).map((r) => r.name)).toEqual(
      [...views].sort()
    );
  });

  describe.each([...publicRoles, catalogueReader])("the %s role", (role) => {
    it.each(readable)("should be able to read %s", async (table) => {
      expect(
        await attemptAs(role, `select * from ${table} limit 1`)
      ).toBeNull();
    });

    it.each(unreadable)("should not be able to read %s", async (table) => {
      expect(await attemptAs(role, `select * from ${table} limit 1`)).toBe(
        insufficientPrivilege
      );
    });

    it.each(baseTables)("should not be able to write to %s", async (table) => {
      for (const sql of await writesTo(table)) {
        expect([sql, await attemptAs(role, sql)]).toEqual([
          sql,
          insufficientPrivilege,
        ]);
      }
    });

    it(`should have no usage of the ${memberSchema} schema`, async () => {
      const { rows } = await db.query(
        `select privilege
           from unnest(array['USAGE', 'CREATE']) privilege
          where has_schema_privilege($1, $2, privilege)`,
        [role, memberSchema]
      );

      expect(rows.map((r) => r.privilege)).toEqual([]);
    });

    // Without usage of the schema, every read and write above is refused whatever the grants,
    // so a table grant made by mistake only shows here.
    it(`should hold no privilege on the tables in the ${memberSchema} schema`, async () => {
      const { rows } = await db.query(
        `select format('%I.%I %s', n.nspname, c.relname, privilege) as privilege
           from pg_class c
           join pg_namespace n on n.oid = c.relnamespace
          cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE',
                                  'REFERENCES', 'TRIGGER']) privilege
          where n.nspname = $2
            and c.relkind in ('r', 'p', 'v', 'm', 'f')
            and (has_table_privilege($1, c.oid, privilege)
                 or privilege in ('SELECT', 'INSERT', 'UPDATE', 'REFERENCES')
                    and has_any_column_privilege($1, c.oid, privilege))
          order by 1`,
        [role, memberSchema]
      );

      expect(rows.map((r) => r.privilege)).toEqual([]);
    });

    it.each(views)("should hold no write privilege on %s", async (view) => {
      expect(await writePrivilegesOn(role, view)).toEqual([]);
    });
  });

  describe(`the ${catalogueReader} role`, () => {
    it("should have the privileges of anon and of no other role", async () => {
      expect(await rolesActingAs(catalogueReader)).toEqual([
        "anon",
        catalogueReader,
      ]);
    });

    it("should hold no privilege of its own", async () => {
      expect(await privilegesOf(catalogueReader)).toEqual(
        await privilegesOf("anon")
      );
    });

    it("should see no row anon can't", async () => {
      const { rows } = await db.query(
        `select rolbypassrls as "bypassesRowLevelSecurity",
                (select count(*)::int from pg_policies where $1 = any (roles)) as policies
           from pg_roles
          where rolname = $1`,
        [catalogueReader]
      );

      expect(rows).toEqual([{ bypassesRowLevelSecurity: false, policies: 0 }]);
    });

    // So the public website can't take the database from the counter, which shares it.
    it("should have its statements cut off at 3 seconds and hold at most 20 connections", async () => {
      const { rows } = await db.query(
        `select rolconnlimit as "connectionLimit",
                (select setconfig
                   from pg_db_role_setting
                  where setrole = pg_roles.oid and setdatabase = 0) as settings
           from pg_roles
          where rolname = $1`,
        [catalogueReader]
      );

      expect(rows).toEqual([
        { connectionLimit: 20, settings: ["statement_timeout=3s"] },
      ]);
    });
  });

  describe(`the ${shopStaff} role`, () => {
    it.each(shopStaffTables)("should be able to read and write %s", async (table) => {
      const [insert, update] = await writesTo(table);
      const outcomes = [];
      for (const sql of [`select * from ${table} limit 1`, update]) {
        outcomes.push([sql, await attemptAs(shopStaff, sql)]);
      }

      expect(outcomes).toEqual([
        [`select * from ${table} limit 1`, null],
        [update, null],
      ]);
      // Past the grants and row level security, an insert of default values breaks a constraint,
      // class 23, or, where every column has a default or takes null, goes in and is rolled back.
      const inserted = await attemptAs(shopStaff, insert);
      expect([null, "23"]).toContain(inserted?.slice(0, 2) ?? null);
    });

    it.each(deletableByShopStaff)("should be able to delete from %s", async (table) => {
      expect(await attemptAs(shopStaff, `delete from ${table} where false`)).toBeNull();
    });

    it.each(undeletableByShopStaff)("should not be able to delete from %s", async (table) => {
      expect(await attemptAs(shopStaff, `delete from ${table} where false`)).toBe(
        insufficientPrivilege
      );
    });

    // Only `load` empties tables.
    it.each(shopStaffTables)("should not be able to truncate %s", async (table) => {
      expect(await attemptAs(shopStaff, `truncate ${table}`)).toBe(
        insufficientPrivilege
      );
    });

    it.each(shopStaffViews)("should be able to read %s", async (view) => {
      expect(
        await attemptAs(shopStaff, `select * from ${view} limit 1`)
      ).toBeNull();
    });

    it.each(shopStaffViews)("should hold no write privilege on %s", async (view) => {
      expect(await writePrivilegesOn(shopStaff, view)).toEqual([]);
    });

    it.each(outsideShopStaffSchemas)("should not be able to read or write %s", async (table) => {
      for (const sql of [
        `select * from ${table} limit 1`,
        ...(await writesTo(table)),
      ]) {
        expect([sql, await attemptAs(shopStaff, sql)]).toEqual([
          sql,
          insufficientPrivilege,
        ]);
      }
    });

    it("should have the privileges of no other role", async () => {
      expect(await rolesActingAs(shopStaff)).toEqual([shopStaff]);
    });

    // Its policies, not bypassrls, let it see rows.
    it("should not bypass row level security", async () => {
      const { rows } = await db.query(
        `select rolbypassrls as "bypassesRowLevelSecurity" from pg_roles where rolname = $1`,
        [shopStaff]
      );

      expect(rows).toEqual([{ bypassesRowLevelSecurity: false }]);
    });
  });

  describe(`the ${backupReader} role`, () => {
    /** Every table and sequence in the schemas a Backup holds, which pg_dump reads. */
    async function backedUp(): Promise<string[]> {
      const { rows } = await db.query(
        `select format('%I.%I', n.nspname, c.relname) as name
           from pg_class c
           join pg_namespace n on n.oid = c.relnamespace
          where n.nspname = any ($1) and c.relkind in ('r', 'p', 'S')
          order by 1`,
        [backupSchemas]
      );
      return rows.map((r) => r.name);
    }

    // As pg_dump reads them: with row level security off, which fails a query it would filter.
    // So a new table without the role's grant fails here.
    it(`should read every table and sequence in ${backupSchemas.join(", ")} as pg_dump does`, async () => {
      const relations = await backedUp();
      const outcomes: Record<string, string | null> = {};
      for (const relation of relations) {
        outcomes[relation] = await attemptAs(
          backupReader,
          `set local row_security = off; select * from ${relation} limit 1`
        );
      }

      expect(relations).toEqual(
        expect.arrayContaining([
          "public.title",
          "shop.member",
          "shop.staff_id_seq",
          "supabase_migrations.schema_migrations",
        ])
      );
      expect(outcomes).toEqual(
        Object.fromEntries(relations.map((relation) => [relation, null]))
      );
    });

    it(`should see the rows of the ${memberSchema} schema, despite row level security`, async () => {
      const rows = await rowsAs(
        backupReader,
        "select name from shop.staff where email = 'backup@example.com'",
        [`insert into shop.staff (email, name) values ('backup@example.com', 'Made-up Staff')`]
      );

      expect(rows).toEqual([{ name: "Made-up Staff" }]);
    });

    it.each(baseTables.filter((t) => backupSchemas.includes(t.split(".")[0])))(
      "should not be able to write to %s",
      async (table) => {
        for (const sql of await writesTo(table)) {
          expect([sql, await attemptAs(backupReader, sql)]).toEqual([
            sql,
            insufficientPrivilege,
          ]);
        }
      }
    );

    it(`should hold no privilege but reading ${backupSchemas.join(", ")}, beyond what every role holds`, async () => {
      const heldByEveryRole = await privilegesOfEveryRole();
      const own = (await privilegesOf(backupReader)).filter(
        (privilege) => !heldByEveryRole.includes(privilege)
      );
      const schemas = backupSchemas.join("|");
      const reading = new RegExp(
        `^(schema (${schemas}) USAGE|(table|sequence) (${schemas})\\.\\S+ SELECT)$`
      );

      expect(own.filter((privilege) => !reading.test(privilege))).toEqual([]);
    });

    it("should have the privileges of no other role", async () => {
      expect(await rolesActingAs(backupReader)).toEqual([backupReader]);
    });

    // Bypassing row level security rather than having policies of its own, so shop's tables keep
    // no policy but shop_staff's.
    it("should sign in and bypass row level security, and be able to do nothing else a role can be given", async () => {
      const { rows } = await db.query(
        `select rolcanlogin as "signsIn", rolbypassrls as "bypassesRowLevelSecurity",
                rolsuper as superuser, rolcreaterole as "createsRoles",
                rolcreatedb as "createsDatabases", rolreplication as replicates
           from pg_roles
          where rolname = $1`,
        [backupReader]
      );

      expect(rows).toEqual([
        {
          signsIn: true,
          bypassesRowLevelSecurity: true,
          superuser: false,
          createsRoles: false,
          createsDatabases: false,
          replicates: false,
        },
      ]);
    });
  });

  // So a grant to another role made by mistake exposes no rows.
  it(`should have row level security on every table in the ${memberSchema} schema, with no policy but ${shopStaff}'s`, async () => {
    expect(await rowLevelSecurity(memberSchema)).toEqual(
      shopStaffTables
        .filter((t) => t.startsWith(`${memberSchema}.`))
        .sort()
        .map((table) => ({
          table,
          rowLevelSecurity: true,
          policies: [shopStaffPolicy],
        }))
    );
  });

  it(`should have row level security on every table in the public schema, with a policy for ${shopStaff}`, async () => {
    expect(await rowLevelSecurity("public", shopStaff)).toEqual(
      shopStaffTables
        .filter((t) => t.startsWith("public."))
        .sort()
        .map((table) => ({
          table,
          rowLevelSecurity: true,
          policies: [shopStaffPolicy],
        }))
    );
  });

  it.each(supabaseConfigs)(
    `should not have the Data API serve the ${memberSchema} schema in %s`,
    async (configFile) => {
      const schemas = await exposedSchemas(configFile);

      expect(schemas).toContain("public");
      expect(schemas).not.toContain(memberSchema);
    }
  );
});
