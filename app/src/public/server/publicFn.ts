import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { connectAsCatalogueReader } from "./connection";

/**
 * Gives the function the `catalogue_reader` connection, for the length of the request, beside the
 * request's time. Nothing else: no identity, cookie or Staff connection, which the public Worker
 * doesn't have.
 */
const catalogueReader = createMiddleware({ type: "function" }).server(
	async ({ next, context }) => {
		const db = connectAsCatalogueReader(
			context.env.CATALOGUE_DB.connectionString,
		);
		try {
			return await next({ context: { db } });
		} finally {
			await db.destroy();
		}
	},
);

/**
 * Every public server function is built from this, as `publicFn({ method: "GET" })`: GET, so an
 * edge cache can be switched on later (ADR-0011). What it answers depends on its arguments and the
 * request's time alone. Its queries call no function Postgres marks volatile or stable, such as
 * `now()` or `concat_ws()`, since Hyperdrive won't cache them: what depends on the time is worked
 * out from `context.now()`, and the rest in the app.
 */
export const publicFn = createServerFn().middleware([catalogueReader]);
