import type { ReleaseTerms } from "#/admin/lib/releaseTerms";
import { inNewTitleRun } from "#/shared/titleNumber";
import { millisecondsPerDay } from "./days";

/** How Overdue a Rental is on a day. */
export type Overdue = {
	/** The calendar days from its Due date to the day: 1 the day after it was due. */
	days: number;
	/** Its Overdue fee for those days, in pence. */
	feePence: number;
};

/**
 * Back-catalogue terms, which most Releases rent on: £3 for 7 days, then £1 a day overdue. Also
 * the rental price and overdue rate of a Release that has none, as some imported ones haven't.
 */
export const backCatalogueTerms = {
	rentalPricePence: 300,
	loanPeriodDays: 7,
	overdueRatePence: 100,
} as const satisfies ReleaseTerms;

/**
 * What a Rental of a Release starts on, from its columns. Back-catalogue terms stand in for a
 * rental price or overdue rate it has none of, as some imported ones haven't, as they do at the
 * counter.
 */
export function termsOf(release: {
	rental_price_pence: number | null;
	loan_period_days: number;
	overdue_rate_pence: number | null;
}): ReleaseTerms {
	return {
		rentalPricePence:
			release.rental_price_pence ?? backCatalogueTerms.rentalPricePence,
		loanPeriodDays: release.loan_period_days,
		overdueRatePence:
			release.overdue_rate_pence ?? backCatalogueTerms.overdueRatePence,
	};
}

/** A Release's terms as its columns hold them. */
export function termColumns(terms: ReleaseTerms) {
	return {
		rental_price_pence: terms.rentalPricePence,
		loan_period_days: terms.loanPeriodDays,
		overdue_rate_pence: terms.overdueRatePence,
	};
}

/**
 * New-Title terms, which a Release starts on when its Title is in the new-Title run: £4 for 3
 * days, then £2 a day overdue.
 */
export const newTitleTerms = {
	rentalPricePence: 400,
	loanPeriodDays: 3,
	overdueRatePence: 200,
} as const satisfies ReleaseTerms;

/**
 * The terms a new Release of the Title with this Title number starts on: new-Title terms for a
 * Title in the new-Title run, back-catalogue terms for any other.
 */
export function startingTerms(titleNumber: number): ReleaseTerms {
	return inNewTitleRun(titleNumber) ? newTitleTerms : backCatalogueTerms;
}

/** The most a Rental's Overdue fee comes to, in pence: £50. */
export const mostOverdueFeePence = 5_000;

/**
 * How Overdue a Rental is on a day, or null if it isn't, both days in Bristol as YYYY-MM-DD. A
 * Rental due on a day is on time at any hour of that day, and Overdue from the next. Its Overdue
 * fee is nothing for the first day Overdue, then its overdue rate for each further day, up to £50.
 * A Rental with no Due date, as some imported ones have, is never Overdue.
 */
export function overdueOn(
	day: string,
	rental: { dueDate: string | null; overdueRatePence: number },
): Overdue | null {
	if (rental.dueDate === null) {
		return null;
	}
	// Days as YYYY-MM-DD parse as midnight UTC, so they're whole days apart.
	const days =
		(Date.parse(day) - Date.parse(rental.dueDate)) / millisecondsPerDay;
	if (days <= 0) {
		return null;
	}
	return {
		days,
		feePence: Math.min(
			mostOverdueFeePence,
			rental.overdueRatePence * (days - 1),
		),
	};
}
