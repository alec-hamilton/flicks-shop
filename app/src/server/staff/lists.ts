import * as lists from "./lists.server";
import { staffFn } from "./staffFn";

/** Every Overdue Rental, as it is now, longest Overdue first, for Staff to chase. */
export const overdueRentals = staffFn({ method: "GET" }).handler(
	({ context }) => lists.overdueRentals(context.db, context.now()),
);
