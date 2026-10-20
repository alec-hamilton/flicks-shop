import { Alert, AlertDescription } from "#/components/ui/alert";
import { Button } from "#/components/ui/button";
import { PictureFrame } from "#/components/ui/picture-frame";
import { tmdbPosterUrl } from "#/lib/tmdbMatch";

/** The TMDB match's poster, large and framed, or an empty frame in its place where there's none. */
export function Poster({ path }: { path: string | null }) {
	return (
		<PictureFrame className="w-full max-w-[220px]">
			{path ? (
				<img
					src={tmdbPosterUrl(path, 342)}
					alt=""
					width={185}
					height={278}
					className="block aspect-[2/3] h-auto w-full object-cover"
				/>
			) : (
				<span className="flex aspect-[2/3] w-full items-center justify-center">
					Poster from TMDB
				</span>
			)}
		</PictureFrame>
	);
}

/** What TMDB has in place of what Staff kept on the form, for them to take instead. */
export function TmdbOffer({
	offer,
	use,
	onUse,
}: {
	offer: string;
	/** What the button that takes it says. */
	use: string;
	onUse: () => void;
}) {
	return (
		<Alert role="status">
			<AlertDescription className="gap-2">
				<p className="whitespace-pre-line">{offer}</p>
				<Button type="button" variant="outline" size="sm" onClick={onUse}>
					{use}
				</Button>
			</AlertDescription>
		</Alert>
	);
}
