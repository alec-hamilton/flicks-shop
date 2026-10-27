import { cn } from "cn";
import { tmdbPosterUrl, tmdbPosterWidths } from "#/shared/tmdbPoster";
import movieNotFound from "../images/movie-not-found.svg";

/**
 * A poster's width attribute, so it takes its place before it loads, and the width fetched when
 * it isn't told how wide it's shown.
 */
const posterWidth = 342;

/** A poster at every width TMDB serves, as an image's `srcset`, for the browser to choose from. */
function tmdbPosterSrcSet(posterPath: string): string {
	return tmdbPosterWidths
		.map((width) => `${tmdbPosterUrl(posterPath, width)} ${width}w`)
		.join(", ");
}

/**
 * A Title's poster from TMDB's image server, at a width it serves, or where it has none the old
 * site's "movie not found" picture in the same space, so a missing poster looks deliberate.
 */
export function Poster({
	name,
	posterPath,
	sizes,
	loading,
	decorative = false,
	className,
}: {
	name: string;
	posterPath: string | null;
	/**
	 * How wide it's shown, as an image's `sizes`: given, the browser fetches whichever width TMDB
	 * serves fits it best.
	 */
	sizes?: string;
	loading?: "lazy" | "eager";
	/** Shown beside its Title's name, as in a poster card, so screen readers pass over it. */
	decorative?: boolean;
	className?: string;
}) {
	return posterPath ? (
		<img
			src={tmdbPosterUrl(posterPath, posterWidth)}
			srcSet={sizes ? tmdbPosterSrcSet(posterPath) : undefined}
			sizes={sizes}
			width={posterWidth}
			height={posterWidth * 1.5}
			loading={loading}
			alt={decorative ? "" : `Poster for ${name}`}
			// A box of another shape, such as a card's, crops a poster rather than stretching it.
			className={cn("h-auto max-w-full object-cover", className)}
		/>
	) : (
		<img
			src={movieNotFound}
			width={posterWidth}
			height={posterWidth * 1.5}
			loading={loading}
			alt={decorative ? "" : `No poster for ${name}`}
			// A little narrower than a poster, so drawn within the poster's shape.
			className={cn("aspect-2/3 h-auto max-w-full object-contain", className)}
		/>
	);
}
