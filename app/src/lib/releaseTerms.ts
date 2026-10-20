import { z } from "zod";

/**
 * The checks the Release terms form makes as Staff type, and the server makes again when it
 * saves, as the catalogue's schema has them.
 */

/** Why a rental price is refused. Free Rentals are priced at the counter, not here. */
const rentalPriceProblem =
	"A rental price is an amount from 1p up, such as 4.00.";

/** What a Release rents for, in pence. */
export const rentalPricePence = z
	.int32(rentalPriceProblem)
	.min(1, rentalPriceProblem);

/** The longest loan period: a year, which no Release imported from the old system comes near. */
export const longestLoanPeriodDays = 365;

/** Why a loan period is refused. */
const loanPeriodProblem = `A loan period is a whole number of days from 1 to ${longestLoanPeriodDays}.`;

/** How many days a Rental of a Release lasts. */
export const loanPeriodDays = z
	.int(loanPeriodProblem)
	.min(1, loanPeriodProblem)
	.max(longestLoanPeriodDays, loanPeriodProblem);

/** Why an overdue rate is refused. */
const overdueRateProblem =
	"An overdue rate is an amount from 1p up, such as 1.00.";

/** What each day a Rental of a Release is Overdue adds to its Overdue fee, in pence. */
export const overdueRatePence = z
	.int32(overdueRateProblem)
	.min(1, overdueRateProblem);

/** A Release's terms, as the Release terms form has Staff type them. */
export const releaseTerms = z.object({
	rentalPricePence,
	loanPeriodDays,
	overdueRatePence,
});

/** What renting a Release costs and how long it lasts. */
export type ReleaseTerms = z.infer<typeof releaseTerms>;

/** The loan period typed, in days, or null if it isn't a whole number of them. */
export function parseLoanPeriod(text: string): number | null {
	const digits = text.trim();
	return /^\d+$/.test(digits) ? Number(digits) : null;
}
