/** The largest number a Person's id can be, as Postgres stores it. */
const largestPersonId = 2_147_483_647;

/**
 * The Person's id in a page's address, or null if it can't be one: it is digits only, from 1 up,
 * and doesn't start with 0.
 */
export function parsePersonId(text: string): number | null {
	const personId = Number(text);
	return /^[1-9]\d*$/.test(text) && personId <= largestPersonId
		? personId
		: null;
}
