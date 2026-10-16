import * as lists from "./lists.server";
import { staffFn } from "./staffFn";

/** Every Overdue Rental, as it is now, longest Overdue first, for Staff to chase. */
export const overdueRentals = staffFn({ method: "GET" }).handler(
	({ context }) => lists.overdueRentals(context.db, context.now()),
);

/** Every missing Copy, for Staff to look for. */
export const missingCopies = staffFn({ method: "GET" }).handler(({ context }) =>
	lists.missingCopies(context.db),
);

/** The catalogue spreadsheet as it is now, for Staff to download and hand out. */
export const catalogueSpreadsheet = staffFn({ method: "GET" }).handler(
	({ context }) => lists.catalogueSpreadsheet(context.db, context.now()),
);
