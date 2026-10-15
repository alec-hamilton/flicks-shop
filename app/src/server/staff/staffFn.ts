import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { connectAsShopStaff } from "./connection.server";
import { notSignedIn, notStaff } from "./refusal";
import { activeStaff, signedInEmail } from "./signIn.server";

/**
 * Refuses the request unless it is signed in as an active Staff sign-in, whatever page it came
 * from: 401 without a valid Access token, 403 for anyone who isn't active Staff. Otherwise gives
 * the function the `shop_staff` connection, for the length of the request, and who is signed in.
 */
const staffAccess = createMiddleware({ type: "function" }).server(
	async ({ next, context }) => {
		const email = await signedInEmail(getRequest(), context.env, context.now());
		if (email === null) {
			throw notSignedIn();
		}
		const db = connectAsShopStaff(context.env.SHOP_STAFF_DB.connectionString);
		try {
			const staff = await activeStaff(db, email);
			if (!staff) {
				throw notStaff();
			}
			return await next({ context: { db, staff } });
		} finally {
			await db.destroy();
		}
	},
);

/** Every Staff action is a server function built from this. */
export const staffFn = createServerFn().middleware([staffAccess]);
