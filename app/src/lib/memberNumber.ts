/** The largest number a Member number can be, as Postgres stores it. */
const largestMemberNumber = 2_147_483_647;

/**
 * The Member number typed, or in a page's address, or null if it can't be one: it is digits
 * only, ignoring spaces around them.
 */
export function parseMemberNumber(text: string): number | null {
	const digits = text.trim();
	const memberNumber = Number(digits);
	return /^\d+$/.test(digits) && memberNumber <= largestMemberNumber
		? memberNumber
		: null;
}
