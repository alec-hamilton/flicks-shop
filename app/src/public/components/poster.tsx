import { cn } from "cn";
import { tmdbPosterSrcSet, tmdbPosterUrl } from "#/shared/tmdbPoster";
import movieNotFound from "../images/movie-not-found.svg";

/**
 * A Title's poster from TMDB's image server, at a width it serves, or where it has none the old
 * site's "movie not found" picture in the same space, so a missing poster looks deliberate.
 */
export function Poster({
	name,
	posterPath,
	width,
	sizes,
	loading,
	decorative = false,
	className,
}: {
	name: string;
	posterPath: string | null;
	/** Its width attribute, so it takes its place before it loads, and the width fetched. */
	width: 92 | 342;
	/**
	 * How wide it's shown, as an image's `sizes`: given, the browser fetches whichever width TMDB
	 * serves fits it best, rather than `width`.
	 */
	sizes?: string;
	loading?: "lazy" | "eager";
	/** Shown beside its Title's name, as in a poster card, so screen readers pass over it. */
	decorative?: boolean;
	className?: string;
}) {
	return posterPath ? (
		<img
			src={tmdbPosterUrl(posterPath, width)}
			srcSet={sizes ? tmdbPosterSrcSet(posterPath) : undefined}
			sizes={sizes}
			width={width}
			height={width * 1.5}
			loading={loading}
			alt={decorative ? "" : `Poster for ${name}`}
			// A box of another shape, such as a card's, crops a poster rather than stretching it.
			className={cn("h-auto max-w-full object-cover", className)}
		/>
	) : (
		<img
			src={movieNotFound}
			width={width}
			height={width * 1.5}
			loading={loading}
			alt={decorative ? "" : `No poster for ${name}`}
			// A little narrower than a poster, so drawn within the poster's shape.
			className={cn("aspect-2/3 h-auto max-w-full object-contain", className)}
		/>
	);
}
