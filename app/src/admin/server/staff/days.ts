import { type RawBuilder, sql } from "kysely";

// Days are as the shop has them: in Bristol, whatever time zone the database or the Worker runs in.

export { dayInBristol } from "#/shared/days";

/** A calendar day, as days as YYYY-MM-DD parse: at midnight UTC, which never changes its clocks. */
export const millisecondsPerDay = 24 * 60 * 60 * 1000;

/** The day a column's moment falls on in Bristol, as YYYY-MM-DD, or null for none. */
export function dayInBristolOf(column: string): RawBuilder<string | null> {
	return sql<
		string | null
	>`(${sql.ref(column)} at time zone 'Europe/London')::date`;
}

const bristolTime = new Intl.DateTimeFormat("en-GB", {
	timeZone: "Europe/London",
	hour: "2-digit",
	minute: "2-digit",
	hourCycle: "h23",
});

/** The time of day it is in Bristol at a moment, as HH:MM on the 24-hour clock. */
export function timeInBristol(at: Date): string {
	return bristolTime.format(at);
}

/** The time of day a column's moment falls at in Bristol, as HH:MM on the 24-hour clock. */
export function timeInBristolOf(column: string): RawBuilder<string> {
	return sql<string>`to_char(${sql.ref(column)} at time zone 'Europe/London', 'HH24:MI')`;
}

/** The day some days after a day, both as YYYY-MM-DD. */
export function daysAfter(day: string, days: number): string {
	// Days as YYYY-MM-DD parse as midnight UTC, which has no summer time to skip a day over.
	return new Date(Date.parse(day) + days * millisecondsPerDay)
		.toISOString()
		.slice(0, 10);
}

/** The moment on a day in Bristol, as YYYY-MM-DD, at the time of day it is in Bristol at `at`. */
export function onDayInBristolAtTimeOf(
	day: string,
	at: Date,
): RawBuilder<Date> {
	return sql<Date>`(${day}::date + (${at}::timestamptz at time zone 'Europe/London')::time) at time zone 'Europe/London'`;
}
