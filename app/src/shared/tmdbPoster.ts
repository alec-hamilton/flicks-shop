/** Where TMDB's image server has a poster, at a width TMDB serves, in pixels. */
export function tmdbPosterUrl(
	posterPath: string,
	width: 92 | 185 | 342,
): string {
	return `https://image.tmdb.org/t/p/w${width}${posterPath}`;
}
