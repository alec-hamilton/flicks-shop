import { z } from "zod";

/**
 * The checks the Title form makes when Staff save, and the server makes again when it saves. Every
 * detail but the alternative title, the alternative spellings and the TMDB match is needed, adding
 * a Title or editing one, so the gaps in imported Titles close as Staff edit them. The catalogue's
 * schema still allows them, as the legacy data can't fill them.
 */

/** Why a Title number is refused. */
export const titleNumberProblem = "A Title number is a whole number from 1 up.";

/** The Title number of a Title being added. */
export const titleNumber = z
	.int32(titleNumberProblem)
	.min(1, titleNumberProblem);

/** A Title's name. */
export const titleName = z.string().trim().min(1, "Type the Title's name.");

/**
 * A detail Staff may leave blank: as typed, without spaces at either end, or null for none if
 * nothing else is typed.
 */
const optionalText = z
	.string()
	.trim()
	.nullable()
	.transform((text) => text || null);

/**
 * A Title's alternative title: another name it's known by, in its original language or in another
 * country, or null for none.
 */
const alternativeTitle = optionalText;

/**
 * A Title's alternative spellings: other ways of writing its name, misspellings among them, that
 * searches find it by, separated by commas. Null for none.
 */
const alternativeSpellings = optionalText;

/**
 * Alternative spellings on one line, as the Title form's box shows them: each line break, with any
 * spaces and commas around it, becomes a comma and a space. The old system kept some on several
 * lines, which a one-line box would otherwise run together.
 */
export function alternativeSpellingsOnOneLine(spellings: string): string {
	return spellings
		.split(/\r\n|\r|\n/)
		.map((line) => line.replace(/^[\s,]+|[\s,]+$/g, ""))
		.filter((line) => line !== "")
		.join(", ");
}

/** Why a year made is refused: the schema allows any real film's. */
export const yearMadeProblem =
	"A year made is a year from 1880 to 2100, such as 1949.";

/** The year a Title was made. */
export const yearMade = z
	.int({
		error: (issue) =>
			issue.input === null || issue.input === undefined
				? "Type the year it was made."
				: yearMadeProblem,
	})
	.min(1880, yearMadeProblem)
	.max(2100, yearMadeProblem);

/**
 * The year typed for a Title made then, or null if none was, or undefined if it isn't a year. A
 * search on TMDB needs none, but saving a Title does.
 */
export function parseYearMade(text: string): number | null | undefined {
	const digits = text.trim();
	if (digits === "") {
		return null;
	}
	return /^\d{4}$/.test(digits) && yearMade.safeParse(Number(digits)).success
		? Number(digits)
		: undefined;
}

/** Why a Certificate is refused. */
const certificateProblem = "Choose the Title's Certificate.";

/** A Title's Certificate, by code: E for a Title exempt from classification. */
export const certificationCode = z
	.string(certificateProblem)
	.min(1, certificateProblem);

/** The most stars a Title can have. */
export const mostStars = 5;

/** Why a Star rating is refused. */
const starRatingProblem = `Choose the Title's Star rating, from 1 to ${mostStars} stars.`;

/** A Title's Star rating. */
export const starRating = z
	.int(starRatingProblem)
	.min(1, starRatingProblem)
	.max(mostStars, starRatingProblem);

/** A Title's Review: the shop's own words, or TMDB's overview in their place. */
export const review = z.string().trim().min(1, "Write the Title's Review.");

/**
 * Why a running time is refused. A disc holding a whole series may run for hours, so there's no
 * most.
 */
export const runningTimeProblem =
	"A running time is a whole number of minutes from 1 up, such as 104.";

/** How long a Title runs, in minutes, no more than the database holds. */
export const runningTimeMinutes = z
	.int32({
		error: (issue) =>
			issue.input === null || issue.input === undefined
				? "Type how long it runs, in minutes."
				: runningTimeProblem,
	})
	.min(1, runningTimeProblem);

/**
 * The running time typed, in minutes, or null if none was, or undefined if it isn't one: only
 * digits will do, so neither "1h44" nor "104 mins" is taken for something else.
 */
export function parseRunningTime(text: string): number | null | undefined {
	const digits = text.trim();
	if (digits === "") {
		return null;
	}
	return /^\d+$/.test(digits) &&
		runningTimeMinutes.safeParse(Number(digits)).success
		? Number(digits)
		: undefined;
}

/** Why a main Language is refused. */
const mainLanguageProblem = "Choose the Title's main Language.";

/** A Title's main Language, by code: Silent for a Title with no spoken dialogue. */
export const mainLanguageCode = z
	.string(mainLanguageProblem)
	.min(1, mainLanguageProblem);

/** What TMDB calls its films (movie) and TV series (tv), which it numbers apart. */
export const tmdbMediaTypes = ["movie", "tv"] as const;

export type TmdbMediaType = (typeof tmdbMediaTypes)[number];

/** A Title's TMDB match: a film or TV series, and its ID among TMDB's of either. */
export const tmdbMatch = z.object({
	mediaType: z.enum(tmdbMediaTypes),
	tmdbId: z.int32().min(1),
});

export type TmdbMatch = z.infer<typeof tmdbMatch>;

/** The Categories a Title is in, by number, in order, each once: at least one, the first its main one. */
export const categoryIds = z
	.array(z.int32())
	.min(1, "Choose the Category it's in.")
	.refine((ids) => new Set(ids).size === ids.length, {
		message: "A Title is in each Category once.",
	});

/** The Countries a Title was made in, by ISO code, each once: at least one, in no order. */
export const countryCodes = z
	.array(z.string())
	.min(1, "Choose the Country it was made in.")
	.refine((codes) => new Set(codes).size === codes.length, {
		message: "A Title is made in each Country once.",
	});

/** A Title's details, as the Title form has Staff type them, adding a Title or editing one. */
export const titleDetails = z.object({
	name: titleName,
	alternativeTitle,
	alternativeSpellings,
	yearMade,
	certificationCode,
	rating: starRating,
	review,
	runningTimeMinutes,
	mainLanguageCode,
	categoryIds,
	countryCodes,
	/** The film or series Staff picked on TMDB as the Title, or null for none. */
	tmdbMatch: tmdbMatch.nullable(),
});

/** A Title's details as Staff type them on the Title form. */
export type TitleDetails = z.infer<typeof titleDetails>;
