import type { TitlesFound } from "#/admin/server/staff/catalogueSearch.server";

/**
 * The rows a Title search listed, each as its Title number and its Release's Format, or null for a
 * Title with no Release: none when it listed no rows.
 */
export function rowsListed(found: TitlesFound): [number, string | null][] {
	return found.found === "rows" || found.found === "personTitles"
		? found.rows.map((row) => [
				row.titleNumber,
				row.release?.format.code ?? null,
			])
		: [];
}
