/** The fewest characters a search finds anything with. */
const shortestSearch = 2;

/**
 * The most characters a search can have: more than visitors type, and few enough that comparing
 * one with every name stays quick.
 */
export const longestSearch = 100;

/**
 * A search as typed, as the catalogue search compares it: trimmed and lower-cased, with each run
 * of spaces as one. Null when it's too short to search with.
 */
export function searchQuery(typed: string): string | null {
	const query = typed.trim().replace(/\s+/g, " ").toLowerCase();
	return query.length >= shortestSearch ? query : null;
}
