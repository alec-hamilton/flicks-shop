import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { connectAsShopStaff } from "./connection.server";
import { isAccessRefusal, notSignedIn, notStaff } from "./refusal";
import { activeStaff, signedInEmail } from "./signIn.server";

/**
 * Refuses the request unless it is signed in as an active Staff sign-in, whatever page it came
 * from: 401 without a valid Access token, 403 for anyone who isn't active Staff. Otherwise gives
 * the function the `shop_staff` connection, for the length of the request, and who is signed in.
 *
 * In the browser, a call Access refuses before it reaches the Worker, as it does once the sign-in
 * has ended on a page left open, is refused the same way, as not signed in.
 */
const staffAccess = createMiddleware({ type: "function" })
	.client(async ({ next }) => {
		let refusedByAccess = false;
		try {
			return await next({
				// So Access refuses with a 401 rather than sending the call to its sign-in page.
				headers: { "X-Requested-With": "XMLHttpRequest" },
				fetch: async (input, init) => {
					const response = await fetch(input, init);
					refusedByAccess = isAccessRefusal(response);
					return response;
				},
			});
		} catch (error) {
			throw refusedByAccess ? notSignedIn() : error;
		}
	})
	.server(async ({ next, context }) => {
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
	});

/** Every Staff action is a server function built from this. */
export const staffFn = createServerFn().middleware([staffAccess]);
