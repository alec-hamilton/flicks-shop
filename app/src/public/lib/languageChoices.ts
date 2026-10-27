import type { Choice } from "../components/dropdown";
import type { BrowsePage } from "../server/catalogue";

/** A Language browse filters by, with how many Titles would match were it the one chosen. */
type Language = BrowsePage["languages"][number];

/**
 * What any Language is held as, and what a Language's code is held after, so none is held as any,
 * whatever its code, and none as "", which Radix's Select takes for nothing chosen.
 */
const anyLanguage = "any";
const languagePrefix = "language:";

/** What a Language, or any, is held as. */
function heldAs(code: string | null): string {
	return code === null ? anyLanguage : `${languagePrefix}${code}`;
}

/**
 * Browse's Language dropdown: Any Language, Unknown Language if the one chosen is none the
 * publicly visible Titles have, then each Language with how many Titles it would give, left out if
 * none unless it's chosen, holding the one chosen.
 */
export function languageChoices(
	languages: Language[],
	chosen: string | null,
): { value: string; choices: Choice[] } {
	return {
		value: heldAs(chosen),
		choices: [
			{ value: heldAs(null), name: "Any Language" },
			// One with no publicly visible Title isn't offered, so has no name here.
			...(chosen !== null && !languages.some(({ code }) => code === chosen)
				? [{ value: heldAs(chosen), name: "Unknown Language" }]
				: []),
			...languages
				.filter(({ code, titleCount }) => titleCount > 0 || code === chosen)
				.map(({ code, name, titleCount }) => ({
					value: heldAs(code),
					name: `${name} (${titleCount.toLocaleString("en-GB")})`,
				})),
		],
	};
}

/** The Language a choice in the dropdown is, or null for any. */
export function chosenLanguage(value: string): string | null {
	return value.startsWith(languagePrefix)
		? value.slice(languagePrefix.length)
		: null;
}
