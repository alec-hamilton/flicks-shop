import { useState } from "react";
import { Button } from "#/components/ui/button";
import { useStaffFn } from "#/components/useStaffFn";
import type { TmdbMatch } from "#/lib/titleDetails";
import { tmdbMatchName, tmdbPageUrl, tmdbPosterUrl } from "#/lib/tmdbMatch";
import { searchTmdb } from "#/server/staff/titles";
import type { TmdbCandidate } from "#/server/staff/tmdbLookup.server";

/** The TMDB match the Title form shows, with what's known of it: a candidate's name, or none. */
export type ShownMatch = {
	tmdbMatch: TmdbMatch;
	name: string | null;
	year: number | null;
	posterPath: string | null;
};

/** What looking a Title up found, or why it found nothing. */
type Lookup =
	| { state: "idle" }
	| { state: "searching" }
	| { state: "found"; candidates: TmdbCandidate[]; searched: string }
	| { state: "unanswered" }
	| { state: "failed" }
	| { state: "cantSearch"; why: string };

/**
 * The Title form's TMDB match: the film or series the Title is on TMDB, which Staff look up by the
 * name and year made typed, pick from what TMDB has, or remove.
 */
export function TmdbLookup({
	shown,
	searchFor,
	onPick,
	onRemove,
}: {
	shown: ShownMatch | null;
	/** What to search for, as typed on the form, or why it can't be searched for. */
	searchFor: () => { name: string; yearMade: number | null } | { why: string };
	/** Picks a candidate, resolving once it has filled in the form. */
	onPick: (candidate: TmdbCandidate) => Promise<void>;
	onRemove: () => void;
}) {
	const search = useStaffFn(searchTmdb);
	const [lookup, setLookup] = useState<Lookup>({ state: "idle" });
	/** The candidate being picked, while picking it fills in the form. */
	const [picking, setPicking] = useState<TmdbCandidate | null>(null);

	async function lookUp() {
		const query = searchFor();
		if ("why" in query) {
			setLookup({ state: "cantSearch", why: query.why });
			return;
		}
		setLookup({ state: "searching" });
		try {
			const found = await search({ data: query });
			if (found === undefined) {
				return;
			}
			setLookup(
				found.answered
					? {
							state: "found",
							candidates: found.candidates,
							searched:
								query.yearMade === null
									? query.name
									: `${query.name} made in ${query.yearMade}`,
						}
					: { state: "unanswered" },
			);
		} catch {
			setLookup({ state: "failed" });
		}
	}

	return (
		<fieldset className="space-y-3">
			<legend className="text-sm leading-none font-medium">TMDB match</legend>
			{shown ? (
				<div className="flex items-start gap-3">
					<Poster path={shown.posterPath} />
					<div className="flex-1 space-y-1">
						<p>{matchName(shown)}</p>
						<a
							href={tmdbPageUrl(shown.tmdbMatch)}
							target="_blank"
							rel="noreferrer"
							className="text-sm underline underline-offset-4"
						>
							See it on TMDB
						</a>
					</div>
					<Button type="button" variant="ghost" size="sm" onClick={onRemove}>
						Remove match
					</Button>
				</div>
			) : (
				<p className="text-sm text-muted-foreground">No TMDB match.</p>
			)}
			<div className="flex items-center gap-3">
				<Button
					type="button"
					variant="outline"
					disabled={lookup.state === "searching"}
					onClick={() => void lookUp()}
				>
					{lookup.state === "searching" ? "Looking up…" : "Look up on TMDB"}
				</Button>
				<p className="text-sm text-muted-foreground">
					By the name and year made above.
				</p>
			</div>
			<LookupFound
				lookup={lookup}
				picking={picking}
				onPick={async (candidate) => {
					setPicking(candidate);
					try {
						await onPick(candidate);
						setLookup({ state: "idle" });
					} finally {
						setPicking(null);
					}
				}}
			/>
		</fieldset>
	);
}

/** What a lookup found, for Staff to pick from, or why it found nothing. */
function LookupFound({
	lookup,
	picking,
	onPick,
}: {
	lookup: Lookup;
	picking: TmdbCandidate | null;
	onPick: (candidate: TmdbCandidate) => Promise<void>;
}) {
	switch (lookup.state) {
		case "idle":
		case "searching":
			return null;
		case "cantSearch":
			return <p className="text-sm text-destructive">{lookup.why}</p>;
		case "unanswered":
			return (
				<p role="alert" className="text-sm text-destructive">
					TMDB didn't answer. Try again in a moment.
				</p>
			);
		case "failed":
			return (
				<p role="alert" className="text-sm text-destructive">
					Looking it up on TMDB failed.
				</p>
			);
		case "found":
			return lookup.candidates.length === 0 ? (
				<p className="text-sm text-muted-foreground">
					TMDB has nothing for {lookup.searched}.
				</p>
			) : (
				<ul className="max-h-[28rem] divide-y overflow-y-auto rounded-md border">
					{lookup.candidates.map((candidate) => (
						<li
							key={`${candidate.tmdbMatch.mediaType} ${candidate.tmdbMatch.tmdbId}`}
							className="flex items-start gap-3 p-2"
						>
							<Poster path={candidate.posterPath} />
							<div className="flex-1 space-y-1">
								<p className="font-medium">{matchName(candidate)}</p>
								{candidate.overview ? (
									<p className="line-clamp-2 text-sm text-muted-foreground">
										{candidate.overview}
									</p>
								) : null}
							</div>
							<Button
								type="button"
								size="sm"
								disabled={picking !== null}
								onClick={() => void onPick(candidate)}
							>
								{picking === candidate ? "Picking…" : "Pick"}
							</Button>
						</li>
					))}
				</ul>
			);
	}
}

/** A TMDB match as Staff read it, The Third Man (1949), film, or by its ID without its name. */
function matchName({
	tmdbMatch,
	name,
	year,
}: Pick<ShownMatch, "tmdbMatch" | "name" | "year">): string {
	if (name === null) {
		return tmdbMatchName(tmdbMatch);
	}
	const kind = tmdbMatch.mediaType === "movie" ? "film" : "TV series";
	return `${name}${year === null ? "" : ` (${year})`}, ${kind}`;
}

/** A small poster from TMDB, or a blank of its size where there's none. */
function Poster({ path }: { path: string | null }) {
	return path ? (
		<img
			src={tmdbPosterUrl(path, 92)}
			alt=""
			width={46}
			height={69}
			className="h-[69px] w-[46px] shrink-0 rounded-sm object-cover"
		/>
	) : (
		<div className="h-[69px] w-[46px] shrink-0 rounded-sm bg-muted" />
	);
}
