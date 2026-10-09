import type { ClientBase } from "pg";
import { inTransaction } from "./database";

/**
 * The clean catalogue is every table in the `public` schema. Staging (`legacy`) and bookkeeping
 * (`pipeline`) live in other schemas, so `load` never copies them.
 */

export interface LoadedTable {
  /** Schema-qualified table name. */
  table: string;
  /** Rows loaded: the local count, in the snapshot that was copied. */
  rows: number;
}

interface CatalogueTable {
  name: string;
  /** Every column an insert can set (all but generated ones), quoted and comma-separated. */
  columnList: string;
}

interface Reference {
  table: string;
  references: string;
}

/** The same on two connections only if they reach the same database. */
async function databaseIdentity(client: ClientBase): Promise<string> {
  const { rows } = await client.query(
    "select pg_postmaster_start_time()::text || ' ' || current_database() as identity"
  );
  return rows[0].identity;
}

/** The versions of the Supabase migrations applied to a database, in order. */
async function appliedMigrations(client: ClientBase): Promise<string[]> {
  const { rows } = await client.query(
    "select to_regclass('supabase_migrations.schema_migrations') is not null as present"
  );
  if (!rows[0].present) {
    return [];
  }
  const { rows: migrations } = await client.query(
    "select version from supabase_migrations.schema_migrations order by version"
  );
  return migrations.map((m) => m.version);
}

/** Refuses a target that isn't on exactly the migrations of the local clean schema. */
async function checkMigrations(
  local: ClientBase,
  target: ClientBase
): Promise<void> {
  const localVersions = await appliedMigrations(local);
  const targetVersions = await appliedMigrations(target);
  if (localVersions.length === 0) {
    throw new Error(
      "Not loading: the local clean schema has no migrations. Run transform first."
    );
  }
  const missing = localVersions.filter((v) => !targetVersions.includes(v));
  const extra = targetVersions.filter((v) => !localVersions.includes(v));
  if (missing.length > 0 || extra.length > 0) {
    throw new Error(
      [
        "Not loading: the target is not on the same migrations as the local clean schema.",
        ...missing.map((v) => `  not applied to the target: ${v}`),
        ...extra.map((v) => `  applied to the target only: ${v}`),
        "For the local dev target, `npm run target:start` applies new migrations.",
      ].join("\n")
    );
  }
}

/** Orders tables so each comes after the tables it references, so inserts meet their foreign keys. */
function referencedFirst(
  tables: CatalogueTable[],
  references: Reference[]
): CatalogueTable[] {
  const ordered: CatalogueTable[] = [];
  let remaining = tables;
  while (remaining.length > 0) {
    const done = new Set(ordered.map((t) => t.name));
    const ready = remaining.filter((t) =>
      references.every((r) => r.table !== t.name || done.has(r.references))
    );
    if (ready.length === 0) {
      const names = remaining.map((t) => t.name).join(", ");
      throw new Error(
        `Catalogue tables reference each other in a cycle: ${names}`
      );
    }
    ordered.push(...ready);
    remaining = remaining.filter((t) => !ready.includes(t));
  }
  return ordered;
}

/** Every catalogue table, in an order it can be inserted in. */
async function catalogueTables(client: ClientBase): Promise<CatalogueTable[]> {
  const { rows: tables } = await client.query(
    `select format('public.%I', c.relname) as name,
            string_agg(format('%I', a.attname), ', ' order by a.attnum) as "columnList"
       from pg_class c
       join pg_attribute a on a.attrelid = c.oid
      where c.relnamespace = 'public'::regnamespace
        and c.relkind = 'r'
        and a.attnum > 0
        and not a.attisdropped
        and a.attgenerated = ''
      group by c.relname
      order by c.relname`
  );
  // A table referencing itself is fine: one insert statement loads it.
  const { rows: references } = await client.query(
    `select format('public.%I', t.relname) as table,
            format('public.%I', r.relname) as references
       from pg_constraint k
       join pg_class t on t.oid = k.conrelid
       join pg_class r on r.oid = k.confrelid
      where k.contype = 'f'
        and t.relnamespace = 'public'::regnamespace
        and r.relnamespace = 'public'::regnamespace
        and t.oid <> r.oid`
  );
  return referencedFirst(tables, references);
}

/** Sets each catalogue sequence in the target to its local state, so new rows don't reuse loaded keys. */
async function copySequences(
  local: ClientBase,
  target: ClientBase
): Promise<void> {
  const { rows } = await local.query(
    `select format('%I.%I', schemaname, sequencename) as name, start_value, last_value
       from pg_sequences
      where schemaname = 'public'`
  );
  for (const sequence of rows) {
    // A sequence that has never been used has no last value.
    await target.query("select setval($1::regclass, $2, $3)", [
      sequence.name,
      sequence.last_value ?? sequence.start_value,
      sequence.last_value !== null,
    ]);
  }
}

/**
 * Replaces every catalogue table in the target with the local clean catalogue, in one
 * transaction, so the target is never half-loaded or mixed with stale rows. The local side is
 * read from one snapshot. Refuses a target on different migrations, and the local database
 * itself. Returns how many rows went into each table.
 */
export async function load(
  local: ClientBase,
  target: ClientBase
): Promise<LoadedTable[]> {
  if ((await databaseIdentity(local)) === (await databaseIdentity(target))) {
    throw new Error(
      "Not loading: the target is the local clean database itself. " +
        "Point SUPABASE_DATABASE_URL at a different Supabase, such as the local dev " +
        "target (`npm run target:start`)."
    );
  }
  await checkMigrations(local, target);

  const snapshot = "isolation level repeatable read read only";
  return inTransaction(
    local,
    () =>
      inTransaction(target, async () => {
        const tables = await catalogueTables(local);
        const names = tables.map((t) => t.name).join(", ");
        await target.query(`truncate ${names}`);

        const loaded: LoadedTable[] = [];
        for (const { name, columnList } of tables) {
          const { rows } = await local.query(
            `select count(*)::int as n, coalesce(json_agg(t), '[]')::text as json
               from ${name} t`
          );
          // The rows stay JSON text end to end, so no value passes through a JavaScript type.
          await target.query(
            `insert into ${name} (${columnList}) overriding system value
             select ${columnList} from json_populate_recordset(null::${name}, $1::json)`,
            [rows[0].json]
          );
          loaded.push({ table: name, rows: rows[0].n });
        }
        await copySequences(local, target);
        return loaded;
      }),
    snapshot
  );
}
