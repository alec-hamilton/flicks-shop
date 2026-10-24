import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";
import type { DB } from "../database.gen";

/** The database as the `shop_staff` role sees it: the catalogue in `public` and member data in `shop`. */
export type ShopStaffDatabase = Kysely<DB>;

const dateOid = 1082;
const dateArrayOid = 1182;
const textArrayOid = 1009;

/**
 * Connects as `shop_staff` (ADR-0005). Only Staff server code may import this module, which the
 * lint enforces. One connection per request, as Workers require: destroy it when the request ends.
 */
export function connectAsShopStaff(
	connectionString: string,
): ShopStaffDatabase {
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
