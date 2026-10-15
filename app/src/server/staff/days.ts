import { type RawBuilder, sql } from "kysely";

// Days are as the shop has them: in Bristol, whatever time zone the database or the Worker runs in.

const bristolDate = new Intl.DateTimeFormat("en-GB", {
	timeZone: "Europe/London",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
});

/** The day it is in Bristol at a moment, as YYYY-MM-DD. */
export function dayInBristol(at: Date): string {
	const parts = Object.fromEntries(
		bristolDate.formatToParts(at).map((part) => [part.type, part.value]),
	);
	return `${parts.year}-${parts.month}-${parts.day}`;
}

/** The day a column's moment falls on in Bristol, as YYYY-MM-DD, or null for none. */
export function dayInBristolOf(column: string): RawBuilder<string | null> {
	return sql<
		string | null
	>`(${sql.ref(column)} at time zone 'Europe/London')::date`;
}
