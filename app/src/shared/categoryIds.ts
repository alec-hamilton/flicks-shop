/** The most Categories the public Browse page and the admin's search filter by at once. */
export const maxCategories = 5;

/** The largest number a Category id can be, as Postgres stores it. */
const largestCategoryId = 2_147_483_647;

/**
 * The Categories an address filters by, from its values, read as nearly as they can be: those
 * that are Category ids, each a whole number from 1, leading zeros and all, each once, the first
 * 5, lowest first.
 */
export function categoryIdsFrom(values: string[]): number[] {
	return [...new Set(values.map(parseCategoryId).filter((id) => id !== null))]
		.slice(0, maxCategories)
		.sort((one, other) => one - other);
}

/** The Category id the text is, or null if it can't be one. */
function parseCategoryId(text: string): number | null {
	const id = Number(text);
	return /^\d+$/.test(text) && id >= 1 && id <= largestCategoryId ? id : null;
}
