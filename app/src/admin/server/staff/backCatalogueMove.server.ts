import { sql } from "kysely";
import type { Env } from "#/admin/server/context";
import { connectAsShopStaff } from "./connection.server";
import { dayInBristol } from "./days";
import { backCatalogueTerms, termColumns } from "./rentalTerms";

/**
 * The weekly move to back-catalogue terms, which the Worker's weekly trigger (wrangler.jsonc) runs
 * on a `shop_staff` connection of its own. Not a server function, so no web request can run it.
 *
 * Moves every Release renting for more than back-catalogue terms' rental price to back-catalogue
 * terms, once its first Copy, the one bought earliest, Retired ones included, was bought 6 or more
 * calendar months before today in Bristol, and records the day it moved. A Release moves only
 * once, so one Staff put back on dearer terms stays on them. Rentals of it already Out keep the
 * terms they went out with. One statement, so one transaction.
 */
export async function moveToBackCatalogueTerms(
	env: Env,
	now: Date,
): Promise<void> {
	const today = dayInBristol(now);
	const db = connectAsShopStaff(env.SHOP_STAFF_DB.connectionString);
	try {
		await db
			.updateTable("release")
			.set({
				...termColumns(backCatalogueTerms),
				moved_to_back_catalogue_on: today,
			})
			.where("rental_price_pence", ">", backCatalogueTerms.rentalPricePence)
			.where("moved_to_back_catalogue_on", "is", null)
			.where("id", "in", (eb) =>
				eb
					.selectFrom("copy")
					.select("release_id")
					.groupBy("release_id")
					.having(
						sql<string>`min(bought_date) + interval '6 months'`,
						"<=",
						sql<string>`${today}::date`,
					),
			)
			.execute();
	} finally {
		await db.destroy();
	}
}
