import { tmdbPosterUrl } from "#/shared/tmdbPoster";
import movieNotFound from "../images/movie-not-found.svg";

/**
 * A Title's poster from TMDB's image server, at a width it serves, or where it has none the old
 * site's "movie not found" picture in the same space, so a missing poster looks deliberate.
 */
export function Poster({
	name,
	posterPath,
	width,
}: {
	name: string;
	posterPath: string | null;
	width: 92 | 342;
}) {
	return posterPath ? (
		<img
			src={tmdbPosterUrl(posterPath, width)}
			width={width}
			height={width * 1.5}
			alt={`Poster for ${name}`}
			className="h-auto max-w-full"
		/>
	) : (
		<img
			src={movieNotFound}
			width={width}
			height={width * 1.5}
			alt={`No poster for ${name}`}
			// A little narrower than a poster, so drawn within the poster's shape.
			className="aspect-2/3 h-auto max-w-full object-contain"
		/>
	);
}
