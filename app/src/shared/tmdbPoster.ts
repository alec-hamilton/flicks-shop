/** The widths, in pixels, that TMDB's image server serves posters at, short of the original. */
export const tmdbPosterWidths = [92, 154, 185, 342, 500, 780] as const;

/** A width TMDB's image server serves posters at. */
type TmdbPosterWidth = (typeof tmdbPosterWidths)[number];

/** Where TMDB's image server has a poster, at a width TMDB serves, in pixels. */
export function tmdbPosterUrl(
	posterPath: string,
	width: TmdbPosterWidth,
): string {
	return `https://image.tmdb.org/t/p/w${width}${posterPath}`;
}
