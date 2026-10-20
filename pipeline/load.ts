import type { ClientBase } from "pg";
import { inTransaction } from "./database";

/**
 * The clean schemas, which `load` copies every table of: the catalogue in `public`, and member
 * data in `shop`, which the Data API never serves (ADR-0004). Staging (`legacy`, `website`) and
 * bookkeeping (`pipeline`) live in other schemas, so `load` never copies them.
 */
export const cleanSchemas = ["public", "shop"];

/**
 * Rows per insert. The target parses each batch whole, as one JSON value, so a table goes in
 * batches the smallest Supabase instance can hold: sent whole, `shop.rental`'s 350 MB crashed
 * the free plan's Postgres.
 */
const batchRows = 10_000;

export interface LoadedTable {
  /** Schema-qualified table name. */
  table: string;
  /** Rows loaded: the local count, in the snapshot that was copied. */
  rows: number;
}

interface CleanTable {
  /** Schema-qualified. */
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
  tables: CleanTable[],
  references: Reference[]
): CleanTable[] {
  const ordered: CleanTable[] = [];
  let remaining = tables;
  while (remaining.length > 0) {
    const done = new Set(ordered.map((t) => t.name));
    const ready = remaining.filter((t) =>
      references.every((r) => r.table !== t.name || done.has(r.references))
    );
    if (ready.length === 0) {
      const names = remaining.map((t) => t.name).join(", ");
      throw new Error(
        `Clean tables reference each other in a cycle: ${names}`
      );
    }
    ordered.push(...ready);
    remaining = remaining.filter((t) => !ready.includes(t));
  }
  return ordered;
}

/**
 * Every table in the clean schemas, in an order it can be inserted in. A table may reference
 * one in another clean schema.
 */
async function cleanTables(client: ClientBase): Promise<CleanTable[]> {
  const { rows: tables } = await client.query(
    `select format('%I.%I', n.nspname, c.relname) as name,
            string_agg(format('%I', a.attname), ', ' order by a.attnum) as "columnList"
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       join pg_attribute a on a.attrelid = c.oid
      where n.nspname = any ($1)
        and c.relkind = 'r'
        and a.attnum > 0
        and not a.attisdropped
        and a.attgenerated = ''
      group by n.nspname, c.relname
      order by n.nspname, c.relname`,
    [cleanSchemas]
  );
  // A table referencing itself is fine: one insert statement loads it.
  const { rows: references } = await client.query(
    `select format('%I.%I', tn.nspname, t.relname) as table,
            format('%I.%I', rn.nspname, r.relname) as references
       from pg_constraint k
       join pg_class t on t.oid = k.conrelid
       join pg_namespace tn on tn.oid = t.relnamespace
       join pg_class r on r.oid = k.confrelid
       join pg_namespace rn on rn.oid = r.relnamespace
      where k.contype = 'f'
        and tn.nspname = any ($1)
        and rn.nspname = any ($1)
        and t.oid <> r.oid`,
    [cleanSchemas]
  );
  return referencedFirst(tables, references);
}

/** Sets each clean sequence in the target to its local state, so new rows don't reuse loaded keys. */
async function copySequences(
  local: ClientBase,
  target: ClientBase
): Promise<void> {
  const { rows } = await local.query(
    `select format('%I.%I', schemaname, sequencename) as name, start_value, last_value
       from pg_sequences
      where schemaname = any ($1)`,
    [cleanSchemas]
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
 * Replaces every table of the clean schemas in the target with the local one, in one
 * transaction, so the target is never half-loaded, mixed with stale rows, or holding a catalogue
 * and member data from different runs. The local side is read from one snapshot. Refuses a
 * target on different migrations, and the local database itself. Returns how many rows went
 * into each table.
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
        const tables = await cleanTables(local);
        const names = tables.map((t) => t.name).join(", ");
        await target.query(`truncate ${names}`);

        const loaded: LoadedTable[] = [];
        for (const { name, columnList } of tables) {
          await local.query(
            `declare load_rows no scroll cursor for select row_to_json(t)::text as row from ${name} t`
          );
          let count = 0;
          for (;;) {
            const { rows } = await local.query(`fetch ${batchRows} from load_rows`);
            if (rows.length === 0) {
              break;
            }
            // The rows stay JSON text end to end, so no value passes through a JavaScript type.
            await target.query(
              `insert into ${name} (${columnList}) overriding system value
               select ${columnList} from json_populate_recordset(null::${name}, $1::json)`,
              [`[${rows.map((r) => r.row).join(",")}]`]
            );
            count += rows.length;
          }
          await local.query("close load_rows");
          loaded.push({ table: name, rows: count });
        }
        await copySequences(local, target);
        return loaded;
      }),
    snapshot
  );
}
