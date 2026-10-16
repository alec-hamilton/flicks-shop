import { type RawBuilder, sql } from "kysely";

/** The words of a search as typed, each without punctuation at either end, so "Smith," is "Smith". */
export function searchWords(query: string): string[] {
	return query
		.split(/\s+/)
		.map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
		.filter((word) => word !== "");
}

/** Whether searchable text contains a word, compared as searches compare text. */
export function contains(
	text: RawBuilder<string>,
	word: string,
): RawBuilder<boolean> {
	// Taken literally, wildcards and all.
	const literal = word.replace(/[\\%_]/g, "\\$&");
	return sql<boolean>`${text} like ('%' || shop.searchable(${literal}) || '%')`;
}
