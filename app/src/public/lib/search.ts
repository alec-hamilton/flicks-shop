/**
 * A query string's parameters, as the public website reads them: each as text, as the old site's
 * were, and a repeated one as all its values in order.
 */
export type SearchParams = Record<string, string | string[]>;

/** Reads a query string, with or without its leading "?". */
export function parseSearch(searchStr: string): SearchParams {
	const params: SearchParams = {};
	for (const [key, value] of new URLSearchParams(searchStr)) {
		const read = params[key];
		params[key] =
			read === undefined
				? value
				: [...(typeof read === "string" ? [read] : read), value];
	}
	return params;
}

/**
 * Writes a query string, with its leading "?", or nothing for no parameters: each parameter in the
 * order given, a repeated one once for each value, leaving out one with no value.
 */
export function stringifySearch(
	params: Record<string, string | string[] | undefined>,
): string {
	const search = new URLSearchParams();
	for (const [key, value] of Object.entries(params)) {
		for (const each of typeof value === "string" ? [value] : (value ?? [])) {
			search.append(key, each);
		}
	}
	const searchStr = search.toString();
	return searchStr ? `?${searchStr}` : "";
}
