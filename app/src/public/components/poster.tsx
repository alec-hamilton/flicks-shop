import { tmdbPosterUrl } from "#/shared/tmdbPoster";

/** A Title's poster from TMDB's image server, at a width it serves, or a placeholder where it has none. */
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
		<div
			style={{ width }}
			className="flex aspect-[2/3] max-w-full shrink-0 items-center justify-center border text-center"
		>
			No poster
		</div>
	);
}
