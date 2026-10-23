import * as lists from "./lists.server";
import { staffFn } from "./staffFn";

/** Every Out Copy, as it is now, soonest due first, for Staff to see what's Out. */
export const outCopies = staffFn({ method: "GET" }).handler(({ context }) =>
	lists.outCopies(context.db, context.now()),
);

/** Every Overdue Rental, as it is now, longest Overdue first, for Staff to chase. */
export const overdueRentals = staffFn({ method: "GET" }).handler(
	({ context }) => lists.overdueRentals(context.db, context.now()),
);

/** Every missing Copy, for Staff to look for. */
export const missingCopies = staffFn({ method: "GET" }).handler(({ context }) =>
	lists.missingCopies(context.db),
);

/** How many Copies are Out, Rentals Overdue and Copies missing now, for the nav beside the lists. */
export const listCounts = staffFn({ method: "GET" }).handler(({ context }) =>
	lists.listCounts(context.db, context.now()),
);

/** The catalogue spreadsheet as it is now, for Staff to download and hand out. */
export const catalogueSpreadsheet = staffFn({ method: "GET" }).handler(
	({ context }) => lists.catalogueSpreadsheet(context.db, context.now()),
);
