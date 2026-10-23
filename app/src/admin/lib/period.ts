/**
 * A stretch of days in Bristol that Staff look up Takings over: a year as YYYY, a month as YYYY-MM
 * or a day as YYYY-MM-DD.
 */
export type Period = string;

const twoDigits = (n: number) => String(n).padStart(2, "0");

/** Whether a period is a year, a month or a day. */
export function kindOf(period: Period): "year" | "month" | "day" {
	switch (period.split("-").length) {
		case 1:
			return "year";
		case 2:
			return "month";
		default:
			return "day";
	}
}

/** How many days a month, given as YYYY-MM, has. */
function daysIn(month: Period): number {
	const [year, monthNumber] = month.split("-").map(Number) as [number, number];
	// Day 0 of the next month is this month's last.
	return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
}

/**
 * Whether text is a period: a year from 1000 as YYYY, a month of it as YYYY-MM, or a day of that
 * month as YYYY-MM-DD.
 */
export function isPeriod(text: string): boolean {
	const match = /^[1-9]\d{3}(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(text);
	if (!match) {
		return false;
	}
	const [, month, day] = match;
	if (month === undefined) {
		return true;
	}
	if (Number(month) < 1 || Number(month) > 12) {
		return false;
	}
	return (
		day === undefined ||
		(Number(day) >= 1 && Number(day) <= daysIn(text.slice(0, 7)))
	);
}

/** A period as a page's address gives it: its year, then its month, then its day, each as written. */
export type PeriodAddress = { year: string; month?: string; day?: string };

/** The period a page's address gives, or null if its parts aren't one. */
export function periodFromAddress({
	year,
	month,
	day,
}: PeriodAddress): Period | null {
	const parts = [year, month, day].filter((part) => part !== undefined);
	// Each part on its own, so a year of 2026-10 can't pass for a month.
	const period = parts.join("-");
	return parts.every((part) => !part.includes("-")) &&
		(day === undefined || month !== undefined) &&
		isPeriod(period)
		? period
		: null;
}

/** A period as a page's address gives it. */
export function addressOf(period: Period): PeriodAddress {
	const [year, month, day] = period.split("-") as [string, string?, string?];
	return { year, month, day };
}

/** A period's first day, as YYYY-MM-DD. */
export function firstDayOf(period: Period): string {
	switch (kindOf(period)) {
		case "year":
			return `${period}-01-01`;
		case "month":
			return `${period}-01`;
		case "day":
			return period;
	}
}

/** A period's last day, as YYYY-MM-DD. */
export function lastDayOf(period: Period): string {
	switch (kindOf(period)) {
		case "year":
			return `${period}-12-31`;
		case "month":
			return `${period}-${twoDigits(daysIn(period))}`;
		case "day":
			return period;
	}
}

/** The period of the same kind as a period, a number of them before it (negative) or after it. */
function periodFrom(period: Period, steps: number): Period {
	const [year, month = 1, day = 1] = period.split("-").map(Number) as [
		number,
		number?,
		number?,
	];
	// Months and days past the end of a year or a month roll into the next, as Date.UTC counts them.
	const moved = new Date(
		Date.UTC(
			year + (kindOf(period) === "year" ? steps : 0),
			month - 1 + (kindOf(period) === "month" ? steps : 0),
			day + (kindOf(period) === "day" ? steps : 0),
		),
	)
		.toISOString()
		.slice(0, 10);
	return moved.slice(0, period.length);
}

/** The periods that hold a period, biggest first: a day's year and month, a month's year, or none. */
export function periodsAbove(period: Period): Period[] {
	return [period.slice(0, 4), period.slice(0, 7)].filter(
		(above) => above.length < period.length,
	);
}

/** The year, month or day before a period of that kind. */
export function periodBefore(period: Period): Period {
	return periodFrom(period, -1);
}

/** The year, month or day after a period of that kind. */
export function periodAfter(period: Period): Period {
	return periodFrom(period, 1);
}

/** The periods a period breaks down into, in order: a year's months, a month's days, or none for a day. */
export function periodsIn(period: Period): Period[] {
	switch (kindOf(period)) {
		case "year":
			return Array.from(
				{ length: 12 },
				(_, index) => `${period}-${twoDigits(index + 1)}`,
			);
		case "month":
			return Array.from(
				{ length: daysIn(period) },
				(_, index) => `${period}-${twoDigits(index + 1)}`,
			);
		case "day":
			return [];
	}
}
