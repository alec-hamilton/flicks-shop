import { z } from "zod";

/**
 * The checks the Title form makes as Staff type, and the server makes again when it saves, as the
 * catalogue's schema has them. Only a name is needed: the rest can be filled in later.
 */

/** Why a Title number is refused. */
export const titleNumberProblem = "A Title number is a whole number from 1 up.";

/** A new Title's Title number. */
export const newTitleNumber = z
	.int32(titleNumberProblem)
	.min(1, titleNumberProblem);

/** A Title's name. */
export const titleName = z.string().trim().min(1, "Type the Title's name.");

/** Why a year made is refused: the schema allows any real film's. */
export const yearMadeProblem =
	"A year made is a year from 1880 to 2100, such as 1949.";

/** The year a Title was made. */
export const yearMade = z
	.int(yearMadeProblem)
	.min(1880, yearMadeProblem)
	.max(2100, yearMadeProblem);

/** The year typed for a Title made then, or null if none was, or undefined if it isn't a year. */
export function parseYearMade(text: string): number | null | undefined {
	const digits = text.trim();
	if (digits === "") {
		return null;
	}
	return /^\d{4}$/.test(digits) && yearMade.safeParse(Number(digits)).success
		? Number(digits)
		: undefined;
}

/** The most stars a Title can have. */
export const mostStars = 5;

/** A Title's star rating. */
export const starRating = z.int().min(1).max(mostStars);

/** What TMDB calls its films (movie) and TV series (tv), which it numbers apart. */
export const tmdbMediaTypes = ["movie", "tv"] as const;

export type TmdbMediaType = (typeof tmdbMediaTypes)[number];

/** A Title's TMDB match: a film or TV series, and its ID among TMDB's of either. */
export const tmdbMatch = z.object({
	mediaType: z.enum(tmdbMediaTypes),
	tmdbId: z.int32().min(1),
});

export type TmdbMatch = z.infer<typeof tmdbMatch>;

/** The Categories a Title is in, in order, each once. */
export const categoryCodes = z
	.array(z.string())
	.refine((codes) => new Set(codes).size === codes.length, {
		message: "A Title is in each Category once.",
	});

/** The Countries a Title was made in, by ISO code, each once: at least one, in no order. */
export const countryCodes = z
	.array(z.string())
	.min(1, "Choose the Country it was made in.")
	.refine((codes) => new Set(codes).size === codes.length, {
		message: "A Title is made in each Country once.",
	});

/**
 * A Title's Categories, in order, with one moved a place up or down, past the one next to it.
 * One already first or last stays where it is.
 */
export function movedCategory(
	categoryCodes: string[],
	code: string,
	by: -1 | 1,
): string[] {
	const from = categoryCodes.indexOf(code);
	const to = from + by;
	if (from === -1 || to < 0 || to >= categoryCodes.length) {
		return categoryCodes;
	}
	const others = categoryCodes.filter((other) => other !== code);
	return [...others.slice(0, to), code, ...others.slice(to)];
}
