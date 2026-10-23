// The rules of a visit to the counter that the visit's reducer checks as Staff type and the server
// checks again when Staff confirm it, so the two can't drift apart: pure.

import { longestLoanPeriodDays } from "#/admin/lib/releaseTerms";
import { daysAfter } from "#/admin/server/staff/days";

/** Why a Copy can't come back on a day. */
export type ReturnedDateRefusal =
	/** It's before the day its Rental went out. */
	| "returnBeforeOut"
	/** It's after today. */
	| "returnAfterToday";

/**
 * Why a Copy whose Rental went out on `outDate` can't come back on `returnedDate`, or null if it
 * can: from the day it went out to today. Days are in Bristol, as YYYY-MM-DD.
 */
export function returnedDateRefusal(
	returnedDate: string,
	{ outDate, today }: { outDate: string; today: string },
): ReturnedDateRefusal | null {
	// Days as YYYY-MM-DD are in order as text.
	if (returnedDate < outDate) {
		return "returnBeforeOut";
	}
	return returnedDate > today ? "returnAfterToday" : null;
}

/** Why a Rental going out today can't be due back on a day. */
export type DueDateRefusal =
	/** It's before today. */
	| "dueBeforeToday"
	/** It's more than a year after today. */
	| "dueOverAYearAhead";

/**
 * Why a Rental going out `today` can't be due back on `dueDate`, or null if it can: from today to
 * a year after, as long as the longest loan period, so a typo in its year can't keep it from ever
 * going Overdue. Days are in Bristol, as YYYY-MM-DD.
 */
export function dueDateRefusal(
	dueDate: string,
	today: string,
): DueDateRefusal | null {
	// Days as YYYY-MM-DD are in order as text.
	if (dueDate < today) {
		return "dueBeforeToday";
	}
	return dueDate > daysAfter(today, longestLoanPeriodDays)
		? "dueOverAYearAhead"
		: null;
}

/**
 * Whether a payment or charge's note has an amount to go with: a note on £0 records nothing, so
 * it would be lost.
 */
export function noteHasAmount(
	amountPence: number,
	note: string | undefined,
): boolean {
	return amountPence !== 0 || (note ?? "").trim() === "";
}

/**
 * Whether a note's text has more than spaces: one edited to nothing is deleted instead, so Staff
 * see it listed as a deletion.
 */
export function noteHasText(text: string): boolean {
	return text.trim() !== "";
}
