/** What renting a Release costs and how long it lasts, in pence and days. */
type ReleaseTerms = {
	rentalPricePence: number;
	loanPeriodDays: number;
	overdueRatePence: number;
};

/** Back-catalogue terms, which most Releases rent on: £3 for 7 days, then £1 a day overdue. */
export const backCatalogueTerms = {
	rentalPricePence: 300,
	loanPeriodDays: 7,
	overdueRatePence: 100,
} as const satisfies ReleaseTerms;

/**
 * New-Title terms, which a Release starts on when its Title is in the new-Title run: £4 for 3
 * days, then £2 a day overdue.
 */
export const newTitleTerms = {
	rentalPricePence: 400,
	loanPeriodDays: 3,
	overdueRatePence: 200,
} as const satisfies ReleaseTerms;

/** The most a Rental's Overdue fee comes to, in pence: £50. */
export const mostOverdueFeePence = 5_000;
