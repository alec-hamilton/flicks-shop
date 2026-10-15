/** The smallest and largest numbers a Member number can be, as Postgres stores it. */
const smallestMemberNumber = -2_147_483_648;
const largestMemberNumber = 2_147_483_647;

/**
 * The Member number typed, or in a page's address, or null if it can't be one: it is digits
 * only, ignoring spaces around them, and doesn't start with 0, as phone numbers do. Some
 * imported Members have 0 or a number below it, so 0 is one, and so is a number after a minus.
 */
export function parseMemberNumber(text: string): number | null {
	const digits = text.trim();
	const memberNumber = Number(digits);
	return /^(0|-?[1-9]\d*)$/.test(digits) &&
		memberNumber >= smallestMemberNumber &&
		memberNumber <= largestMemberNumber
		? memberNumber
		: null;
}
