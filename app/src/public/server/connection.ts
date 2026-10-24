import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";
import type { DB } from "./database.gen";

/** The catalogue as the `catalogue_reader` role sees it: exactly what anon reads, nothing of `shop`. */
export type CatalogueDatabase = Kysely<DB>;

const dateOid = 1082;
const dateArrayOid = 1182;
const textArrayOid = 1009;

/**
 * Connects as `catalogue_reader` (ADR-0005). One connection per request, as Workers require:
 * destroy it when the request ends.
 */
export function connectAsCatalogueReader(
	connectionString: string,
): CatalogueDatabase {
	return new Kysely<DB>({
		dialect: new PostgresDialect({
			pool: new pg.Pool({
				connectionString,
				max: 1,
				// Dates are days, so read them as the strings Postgres prints, never as moments, alone or
				// in arrays.
				types: {
					getTypeParser: ((oid: number, format?: "text" | "binary") =>
						oid === dateOid
							? (value: string) => value
							: pg.types.getTypeParser(
									oid === dateArrayOid ? textArrayOid : oid,
									format,
								)) as typeof pg.types.getTypeParser,
				},
			}),
		}),
	});
}
