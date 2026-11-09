import type { TmdbMatch } from "#/admin/lib/titleDetails";
import type { Choice } from "#/admin/server/staff/catalogue.server";
import type { TmdbCandidate } from "#/admin/server/staff/tmdbLookup.server";

export { tmdbPosterUrl } from "#/shared/tmdbPoster";

/** The fields of the Title form that picking a TMDB candidate fills in, as typed: "" for none. */
export type PickedFields = {
	name: string;
	yearMade: string;
	certificationCode: string;
	review: string;
	mainLanguageCode: string;
	/** By ISO code: none for none. */
	countryCodes: string[];
	/** In minutes. */
	runningTimeMinutes: string;
};

/** What picking a TMDB candidate leaves on the Title form. */
export type Picked = PickedFields & {
	tmdbMatch: TmdbMatch;
	/** What TMDB has in place of what Staff kept, for them to take instead, or null where nothing. */
	offers: {
		certification: Choice | null;
		review: string | null;
		mainLanguage: Choice | null;
		/** In minutes. */
		runningTime: number | null;
	};
};

/**
 * Picking a TMDB candidate makes it the Title's TMDB match, and puts TMDB's name and year, where
 * TMDB knows it, in place of those Staff searched for. It fills a blank review with TMDB's
 * overview, a blank main Language with the Language of TMDB's original language, and, from what
 * else TMDB has for it, a blank Certificate with the `certification` of its UK release and a blank
 * running time with TMDB's `runningTimeMinutes`. One of those Staff have already stays, with
 * TMDB's offered in its place if it's different.
 *
 * Where Staff have chosen no Countries, it chooses the `countries` TMDB says it was made in.
 * Countries Staff have chosen stay as they are, with nothing offered: TMDB says Britain of a Welsh
 * Title.
 */
export function pickTmdbCandidate(
	fields: PickedFields,
	candidate: TmdbCandidate,
	{
		certification,
		countries,
		runningTimeMinutes,
	}: {
		certification: Choice | null;
		countries: Choice[];
		runningTimeMinutes: number | null;
	},
): Picked {
	const certificate = fillOrOffer(
		fields.certificationCode,
		certification,
		(choice) => choice.code,
	);
	const review = fillOrOffer(fields.review, candidate.overview, (text) => text);
	const mainLanguage = fillOrOffer(
		fields.mainLanguageCode,
		candidate.mainLanguage,
		(choice) => choice.code,
	);
	const runningTime = fillOrOffer(
		fields.runningTimeMinutes,
		runningTimeMinutes,
		String,
	);
	return {
		tmdbMatch: candidate.tmdbMatch,
		name: candidate.name,
		yearMade:
			candidate.year === null ? fields.yearMade : String(candidate.year),
		certificationCode: certificate.typed,
		review: review.typed,
		mainLanguageCode: mainLanguage.typed,
		countryCodes:
			fields.countryCodes.length === 0
				? countries.map((country) => country.code)
				: fields.countryCodes,
		runningTimeMinutes: runningTime.typed,
		offers: {
			certification: certificate.offered,
			review: review.offered,
			mainLanguage: mainLanguage.offered,
			runningTime: runningTime.offered,
		},
	};
}

/**
 * A field as Staff typed it, given what TMDB has for it: TMDB's, as typed, if the field is blank;
 * otherwise as Staff typed it, with TMDB's offered if it's different.
 */
function fillOrOffer<T>(
	typed: string,
	tmdbs: T | null,
	asTyped: (tmdbs: T) => string,
): { typed: string; offered: T | null } {
	if (tmdbs === null) {
		return { typed, offered: null };
	}
	if (typed.trim() === "") {
		return { typed: asTyped(tmdbs), offered: null };
	}
	return { typed, offered: asTyped(tmdbs) === typed.trim() ? null : tmdbs };
}

/** A TMDB match as Staff read it, when its name isn't known: TMDB film 1092. */
export function tmdbMatchName({ mediaType, tmdbId }: TmdbMatch): string {
	return `TMDB ${mediaType === "movie" ? "film" : "TV series"} ${tmdbId}`;
}

/** The TMDB page of a Title's TMDB match. */
export function tmdbPageUrl({ mediaType, tmdbId }: TmdbMatch): string {
	return `https://www.themoviedb.org/${mediaType}/${tmdbId}`;
}
