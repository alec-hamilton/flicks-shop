import type { TmdbMatch } from "#/lib/titleDetails";
import type { Choice } from "#/server/staff/catalogue.server";
import type { TmdbCandidate } from "#/server/staff/tmdbLookup.server";

/** The fields of the Title form that picking a TMDB candidate fills in, as typed: "" for none. */
export type PickedFields = {
	review: string;
	mainLanguageCode: string;
};

/** What picking a TMDB candidate leaves on the Title form. */
export type Picked = PickedFields & {
	tmdbMatch: TmdbMatch;
	/** What TMDB has in place of what Staff kept, for them to take instead, or null where nothing. */
	offers: {
		review: string | null;
		mainLanguage: Choice | null;
	};
};

/**
 * Picking a TMDB candidate makes it the Title's TMDB match. It fills a blank review with TMDB's
 * overview, and a blank main Language with the Language of TMDB's original language. A review or
 * main Language Staff have already stays, with TMDB's offered in its place if it's different.
 */
export function pickTmdbCandidate(
	fields: PickedFields,
	candidate: TmdbCandidate,
): Picked {
	const { overview, mainLanguage } = candidate;
	const reviewBlank = fields.review.trim() === "";
	const languageBlank = fields.mainLanguageCode === "";
	return {
		tmdbMatch: candidate.tmdbMatch,
		review: reviewBlank && overview ? overview : fields.review,
		mainLanguageCode:
			languageBlank && mainLanguage
				? mainLanguage.code
				: fields.mainLanguageCode,
		offers: {
			review:
				!reviewBlank && overview && overview !== fields.review.trim()
					? overview
					: null,
			mainLanguage:
				!languageBlank &&
				mainLanguage &&
				mainLanguage.code !== fields.mainLanguageCode
					? mainLanguage
					: null,
		},
	};
}

/** Where TMDB's image server has a poster, at a width TMDB serves, in pixels. */
export function tmdbPosterUrl(posterPath: string, width: 92 | 185): string {
	return `https://image.tmdb.org/t/p/w${width}${posterPath}`;
}

/** A TMDB match as Staff read it, when its name isn't known: TMDB film 1092. */
export function tmdbMatchName({ mediaType, tmdbId }: TmdbMatch): string {
	return `TMDB ${mediaType === "movie" ? "film" : "TV series"} ${tmdbId}`;
}

/** The TMDB page of a Title's TMDB match. */
export function tmdbPageUrl({ mediaType, tmdbId }: TmdbMatch): string {
	return `https://www.themoviedb.org/${mediaType}/${tmdbId}`;
}
