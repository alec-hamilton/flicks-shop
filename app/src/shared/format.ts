const pounds = new Intl.NumberFormat("en-GB", {
	style: "currency",
	currency: "GBP",
});

/** An amount of money in pence, as the shop writes it: £3.50. */
export function formatPence(pence: number): string {
	return pounds.format(pence / 100);
}

/** A number of days, as a Loan period is written: 1 day, 7 days. */
export function formatDays(days: number): string {
	return days === 1 ? "1 day" : `${days} days`;
}

const day = new Intl.DateTimeFormat("en-GB", {
	weekday: "short",
	day: "numeric",
	month: "short",
	year: "numeric",
	timeZone: "UTC",
});

/** A day given as YYYY-MM-DD, as the shop writes it: Sat, 17 Oct 2026, whatever the browser's time zone. */
export function formatDay(isoDay: string): string {
	return day.format(new Date(`${isoDay}T00:00:00Z`));
}

const shortDay = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "short",
	year: "numeric",
	timeZone: "UTC",
});

/** A day given as YYYY-MM-DD, as long lists show it: 17 Oct 2026, whatever the browser's time zone. */
export function formatShortDay(isoDay: string): string {
	return shortDay.format(new Date(`${isoDay}T00:00:00Z`));
}
