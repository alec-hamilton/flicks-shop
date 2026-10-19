import { type ReactNode, useState } from "react";
import { Button } from "#/components/ui/button";
import { useStaffFn } from "#/components/useStaffFn";
import type { TmdbMatch } from "#/lib/titleDetails";
import { tmdbMatchName, tmdbPageUrl, tmdbPosterUrl } from "#/lib/tmdbMatch";
import { cn } from "#/lib/utils";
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

/** A lookup on TMDB, kept by the Title form so that Staff changing what it searched for ends it. */
export type TmdbLookupState = {
	lookup: Lookup;
	setLookup: (lookup: Lookup) => void;
	/** Puts away what the lookup found, or why it found nothing, as it no longer answers the form. */
	end: () => void;
};

/** A lookup on TMDB that has found nothing yet, for the Title form to keep. */
export function useTmdbLookup(): TmdbLookupState {
	const [lookup, setLookup] = useState<Lookup>({ state: "idle" });
	return {
		lookup,
		setLookup,
		end: () =>
			setLookup((lookup) =>
				lookup.state === "idle" || lookup.state === "searching"
					? lookup
					: { state: "idle" },
			),
	};
}

/**
 * The Title form's TMDB lookup: the name and year made Staff type, which they look up on TMDB to
 * pick the film or series the Title is from what TMDB has, and the TMDB match that gives, which
 * they can remove. What a lookup found stays, the pick marked, until Staff change the name or year
 * made or look up again.
 */
export function TmdbLookup({
	lookup: { lookup, setLookup },
	name,
	yearMade,
	shown,
	searchFor,
	onPick,
	onRemove,
}: {
	lookup: TmdbLookupState;
	/** The form's name field, which ends the lookup when Staff change it. */
	name: ReactNode;
	/** The form's year made field, which ends the lookup when Staff change it. */
	yearMade: ReactNode;
	shown: ShownMatch | null;
	/** What to search for, as typed on the form, or why it can't be searched for. */
	searchFor: () => { name: string; yearMade: number | null } | { why: string };
	/** Picks a candidate, resolving once it has filled in the form. */
	onPick: (candidate: TmdbCandidate) => Promise<void>;
	onRemove: () => void;
}) {
	const search = useStaffFn(searchTmdb);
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
		<div className="space-y-4">
			<div className="flex flex-wrap items-start gap-3">
				<div className="min-w-0 flex-[1_1_20rem]">{name}</div>
				{/* Bottoms lined up, so the button sits beside the year made's box under its label. */}
				<div className="flex items-end gap-3">
					<div className="w-28">{yearMade}</div>
					<Button
						type="button"
						variant="outline"
						disabled={lookup.state === "searching"}
						onClick={() => void lookUp()}
					>
						{lookup.state === "searching" ? "Looking up…" : "Look up on TMDB"}
					</Button>
				</div>
			</div>
			{shown ? (
				<div className="flex max-w-3xl flex-wrap items-center gap-3">
					<Poster path={shown.posterPath} />
					<div className="min-w-0 flex-1 space-y-1">
						<p className="text-sm font-medium">TMDB match</p>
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
			) : null}
			<LookupFound
				lookup={lookup}
				shown={shown}
				picking={picking}
				onPick={async (candidate) => {
					setPicking(candidate);
					try {
						await onPick(candidate);
					} finally {
						setPicking(null);
					}
				}}
			/>
			<p className="text-sm text-muted-foreground">
				The pick fills in the poster, and the certificate, review, main Language
				and Countries below where they're blank. Saving takes its credits from
				TMDB. Skip it if the film isn't on TMDB.
			</p>
		</div>
	);
}

/** What a lookup found, for Staff to pick from, the TMDB match marked, or why it found nothing. */
function LookupFound({
	lookup,
	shown,
	picking,
	onPick,
}: {
	lookup: Lookup;
	shown: ShownMatch | null;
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
				<ul
					aria-label="What TMDB has"
					// Out by its padding, which keeps the rows' focus rings in view.
					className="-mx-1 max-h-[28rem] max-w-[calc(48rem+0.5rem)] space-y-1.5 overflow-y-auto p-1"
				>
					{lookup.candidates.map((candidate) => {
						const picked =
							shown !== null && sameMatch(shown.tmdbMatch, candidate.tmdbMatch);
						return (
							<li
								key={`${candidate.tmdbMatch.mediaType} ${candidate.tmdbMatch.tmdbId}`}
							>
								<button
									type="button"
									aria-pressed={picked}
									disabled={picking !== null}
									onClick={() => {
										if (!picked) {
											void onPick(candidate);
										}
									}}
									className={cn(
										"flex w-full items-start gap-3 rounded-md border bg-background p-2 text-left transition-colors outline-none hover:border-primary disabled:cursor-wait",
										"focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
										picked && "border-primary bg-muted/60",
									)}
								>
									<Poster path={candidate.posterPath} />
									<span className="min-w-0 flex-1 space-y-1">
										<span className="block font-medium">
											{matchName(candidate)}
										</span>
										{candidate.overview ? (
											<span className="line-clamp-2 text-sm text-muted-foreground">
												{candidate.overview}
											</span>
										) : null}
									</span>
									{picked || picking === candidate ? (
										<span className="shrink-0 self-center text-sm font-semibold">
											{picked ? "Picked" : "Picking…"}
										</span>
									) : null}
								</button>
							</li>
						);
					})}
				</ul>
			);
	}
}

/** Whether two TMDB matches are the same film or series. */
function sameMatch(one: TmdbMatch, other: TmdbMatch): boolean {
	return one.mediaType === other.mediaType && one.tmdbId === other.tmdbId;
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
		<span className="block h-[69px] w-[46px] shrink-0 rounded-sm bg-muted" />
	);
}
