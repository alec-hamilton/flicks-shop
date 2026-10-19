import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { TitleReleases } from "#/components/releases";
import { TitleFindRow } from "#/components/titleFindRow";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { choiceName, formatDay, formatStars } from "#/lib/format";
import { parseTitleNumber } from "#/lib/titleNumber";
import { tmdbMatchName, tmdbPageUrl, tmdbPosterUrl } from "#/lib/tmdbMatch";
import type {
	Choice,
	RoleCredits,
	TitlePage as TitlePageData,
} from "#/server/staff/catalogue.server";
import { newReleaseChoices } from "#/server/staff/releases";
import { titlePage } from "#/server/staff/titles";

/**
 * A Title's page: its poster and what Staff tell it by, as the Title form has them, then its
 * Releases and their Copies, then the rest of its details, those imported with it, and who's
 * credited on it.
 */
export const Route = createFileRoute("/admin/_staff/titles/$titleNumber")({
	loader: async ({ params }) => {
		const titleNumber = parseTitleNumber(params.titleNumber);
		if (titleNumber === null) {
			throw notFound();
		}
		const [page, choices] = await Promise.all([
			titlePage({ data: { titleNumber } }),
			newReleaseChoices({ data: { titleNumber } }),
		]);
		if (!page || !choices) {
			throw notFound();
		}
		return { title: page, newReleaseChoices: choices };
	},
	component: TitlePage,
	notFoundComponent: NoSuchTitle,
});

function NoSuchTitle() {
	const { titleNumber } = Route.useParams();
	return (
		<div className="space-y-6">
			<TitleFindRow key={titleNumber} autoFocus="title" />
			<p>No Title has number {titleNumber}.</p>
		</div>
	);
}

function TitlePage() {
	const { title, newReleaseChoices } = Route.useLoaderData();

	return (
		<article className="space-y-6">
			{/* Keyed by the Title, so the boxes start empty on each Title opened. */}
			<TitleFindRow key={title.titleNumber} />

			<header className="flex flex-wrap items-start gap-6">
				<Poster posterPath={title.posterPath} />
				<div className="min-w-0 flex-[1_1_480px] space-y-2.5">
					<p className="text-sm text-muted-foreground">
						Title <span className="font-mono">{title.titleNumber}</span>
					</p>
					<div className="flex flex-wrap items-start justify-between gap-3">
						<h1 className="text-3xl font-bold">
							{title.name}
							{title.yearMade ? (
								<>
									{" "}
									<span className="font-normal text-muted-foreground">
										({title.yearMade})
									</span>
								</>
							) : null}
						</h1>
						<Button asChild variant="outline">
							<Link
								to="/admin/titles/$titleNumber/edit"
								params={{ titleNumber: String(title.titleNumber) }}
							>
								Edit Title
							</Link>
						</Button>
					</div>
					<Summary title={title} />
					{title.categories.length === 0 ? (
						<p className="text-sm text-muted-foreground">No Categories</p>
					) : (
						<ol aria-label="Categories" className="flex flex-wrap gap-1.5">
							{title.categories.map((category, index) => (
								<li key={category.id}>
									<Badge variant="secondary">
										{index + 1}. {category.name}
									</Badge>
								</li>
							))}
						</ol>
					)}
					{title.review ? (
						<p className="max-w-prose whitespace-pre-line">{title.review}</p>
					) : (
						<p className="text-muted-foreground">No review.</p>
					)}
					<CreditsLine credits={title.credits} />
				</div>
			</header>

			<TitleReleases
				titleNumber={title.titleNumber}
				titleName={title.name}
				releases={title.releases}
				newReleaseChoices={newReleaseChoices}
			/>

			<MoreDetails title={title} />
		</article>
	);
}

/** The Title's poster from TMDB, or a box saying it has none. */
function Poster({ posterPath }: { posterPath: string | null }) {
	return posterPath ? (
		<img
			src={tmdbPosterUrl(posterPath, 342)}
			alt=""
			width={150}
			height={225}
			className="h-[225px] w-[150px] shrink-0 rounded-md object-cover"
		/>
	) : (
		<div className="flex h-[225px] w-[150px] shrink-0 items-center justify-center rounded-md border border-dashed border-muted-foreground/50 bg-muted text-sm text-muted-foreground">
			No poster
		</div>
	);
}

/**
 * What Staff tell the Title by at a glance, on one line: its certificate, star rating, main
 * Language and Countries, and the name it sorts as when that isn't its name.
 */
function Summary({ title }: { title: TitlePageData }) {
	const parts: { key: string; part: ReactNode }[] = [
		{
			key: "certificate",
			part: title.certification
				? choiceName(title.certification)
				: "No certificate",
		},
		{
			key: "rating",
			part:
				title.rating === null ? (
					"No rating"
				) : (
					<>
						<span aria-hidden="true">
							{"★".repeat(title.rating)}
							{"☆".repeat(5 - title.rating)}
						</span>
						<span className="sr-only">{formatStars(title.rating)}</span>
					</>
				),
		},
	];
	if (title.mainLanguage) {
		parts.push({ key: "language", part: choiceName(title.mainLanguage) });
	}
	if (title.countries.length > 0) {
		parts.push({ key: "countries", part: names(title.countries) });
	}
	if (title.sortTitle && title.sortTitle !== title.name) {
		parts.push({ key: "sortsAs", part: `Sorts as “${title.sortTitle}”` });
	}
	return (
		<p className="text-muted-foreground">
			{parts.map(({ key, part }, index) => (
				<span key={key}>
					{index > 0 ? " · " : null}
					{part}
				</span>
			))}
		</p>
	);
}

/** Who's credited on the Title, Role by Role, on one line cut short to fit. */
function CreditsLine({ credits }: { credits: RoleCredits[] }) {
	if (credits.length === 0) {
		return null;
	}
	const line = credits
		.map(
			({ role, people }) =>
				`${role ?? "Other"}: ${people.map((person) => person.name).join(", ")}`,
		)
		.join(" · ");
	return (
		<p className="truncate text-sm text-muted-foreground" title={line}>
			{line}
		</p>
	);
}

/** The rest of the Title's details, those imported with it, and who's credited on it in full. */
function MoreDetails({ title }: { title: TitlePageData }) {
	return (
		<section className="space-y-3">
			<h2 className="text-xl font-semibold">More details</h2>
			<div className="grid gap-x-12 gap-y-6 lg:grid-cols-2">
				<dl className="grid grid-cols-[max-content_1fr] content-start gap-x-6 gap-y-2">
					{title.secondTitle ? (
						<>
							<dt className="text-muted-foreground">Second title</dt>
							<dd>{title.secondTitle}</dd>
						</>
					) : null}
					{title.otherLanguages.length > 0 ? (
						<>
							<dt className="text-muted-foreground">Other Languages</dt>
							<dd>{names(title.otherLanguages)}</dd>
						</>
					) : null}
					{title.keywords ? (
						<>
							<dt className="text-muted-foreground">Keywords</dt>
							<dd>{title.keywords}</dd>
						</>
					) : null}
					<dt className="text-muted-foreground">TMDB match</dt>
					<dd>
						{title.tmdbMatch ? (
							<a
								href={tmdbPageUrl(title.tmdbMatch)}
								target="_blank"
								rel="noreferrer"
								className="underline underline-offset-4"
							>
								{tmdbMatchName(title.tmdbMatch)}
							</a>
						) : (
							"None"
						)}
					</dd>
					<dt className="text-muted-foreground">Added</dt>
					<dd>
						{title.addedDate
							? formatDay(title.addedDate)
							: "Imported from the old system"}
					</dd>
				</dl>
				<section className="space-y-2">
					<h3 className="font-semibold">Credits</h3>
					{title.credits.length === 0 ? (
						<p className="text-muted-foreground">No one is credited.</p>
					) : (
						<dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2">
							{title.credits.map(({ role, people }, index) => (
								// A Role may have no description, so its place keys it.
								<div key={role ?? index} className="contents">
									<dt className="text-muted-foreground">{role ?? "Other"}</dt>
									<dd>{people.map((person) => person.name).join(", ")}</dd>
								</div>
							))}
						</dl>
					)}
				</section>
			</div>
		</section>
	);
}

/** Choices as Staff read them in a list: their names, in order, separated by commas. */
function names(choices: Choice[]): string {
	return choices.map(choiceName).join(", ");
}
