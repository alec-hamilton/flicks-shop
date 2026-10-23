/**
 * The new-Title run: the Title numbers new Titles take, one after another. Older Titles fill free
 * numbers below it.
 */
export const newTitleRun = { first: 20_000, last: 29_999 } as const;

/** Whether a Title number is in the new-Title run, 20000 to 29999. */
export function inNewTitleRun(titleNumber: number): boolean {
	return titleNumber >= newTitleRun.first && titleNumber <= newTitleRun.last;
}

/** The largest number a Title number can be, as Postgres stores it. */
const largestTitleNumber = 2_147_483_647;

/**
 * The Title number typed, or in a page's address, or null if it can't be one: it is digits only,
 * ignoring spaces around them, from 1 up, and doesn't start with 0.
 */
export function parseTitleNumber(text: string): number | null {
	const digits = text.trim();
	const titleNumber = Number(digits);
	return /^[1-9]\d*$/.test(digits) && titleNumber <= largestTitleNumber
		? titleNumber
		: null;
}
