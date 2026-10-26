// The rules a multi-select follows, as each site draws one in its own look: pure, so
// useMultiSelect holds them and their tests run them without a page.

/**
 * What's picked once a choice is picked or unpicked: one not picked yet goes at the end, unless
 * `max` are picked already, and one picked comes out.
 */
export function toggled<Key>(picked: Key[], key: Key, max = Infinity): Key[] {
	if (picked.includes(key)) {
		return picked.filter((other) => other !== key);
	}
	return picked.length < max ? [...picked, key] : picked;
}

/**
 * Whether a key pressed on the closed box starts a search with it, as its placeholder says
 * typing does: a character, but not a space, which opens the list, nor a shortcut.
 */
export function startsSearch(event: {
	key: string;
	ctrlKey: boolean;
	metaKey: boolean;
	altKey: boolean;
}): boolean {
	return (
		event.key.length === 1 &&
		event.key !== " " &&
		!event.ctrlKey &&
		!event.metaKey &&
		!event.altKey
	);
}

/**
 * How well a choice matches what was typed, ignoring case and accents, for the list to show the
 * best first: one whose name starts with it, then one with a word that does, then one with it
 * inside a word, and not one without it at all. As cmdk's filter, which gets the name as a
 * keyword.
 */
export function nameMatch(
	_value: string,
	search: string,
	keywords: string[] = [],
): number {
	const name = foldedForSearch(keywords.join(" "));
	const typed = foldedForSearch(search.trim());
	if (name.startsWith(typed)) {
		return 1;
	}
	if (!name.includes(typed)) {
		return 0;
	}
	return name.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(typed))
		? 0.75
		: 0.5;
}

/** Text as searching compares it: lower case, without accents. */
function foldedForSearch(text: string): string {
	return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
