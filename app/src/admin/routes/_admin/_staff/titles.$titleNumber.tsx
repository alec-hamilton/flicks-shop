import {
	createFileRoute,
	Link,
	notFound,
	useRouter,
} from "@tanstack/react-router";
import { Fragment, type ReactNode, useState } from "react";
import { toast } from "sonner";
import { FilteredLink } from "#/admin/components/filteredLink";
import { TitleReleases } from "#/admin/components/releases";
import { Stars } from "#/admin/components/stars";
import { TitleFindRow } from "#/admin/components/titleFindRow";
import { Badge } from "#/admin/components/ui/badge";
import { Button } from "#/admin/components/ui/button";
import { PictureFrame } from "#/admin/components/ui/picture-frame";
import { Toggle } from "#/admin/components/ui/toggle";
import { useStaffFn } from "#/admin/components/useStaffFn";
import {
	catalogueSearchParams,
	personTitlesSearch,
	type SearchFilters,
} from "#/admin/lib/catalogueSearch";
import {
	choiceName,
	formatDay,
	formatStars,
	roleName,
} from "#/admin/lib/format";
import {
	tmdbMatchName,
	tmdbPageUrl,
	tmdbPosterUrl,
} from "#/admin/lib/tmdbMatch";
import type {
	Choice,
	RoleCredits,
	TitlePage as TitlePageData,
} from "#/admin/server/staff/catalogue.server";
import { newReleaseChoices } from "#/admin/server/staff/releases";
import { titlePage } from "#/admin/server/staff/titles";
import { featureTitle } from "#/admin/server/staff/website";
import { parseTitleNumber } from "#/shared/titleNumber";

/**
 * A Title's page: its poster and what Staff tell it by, as the Title form has them, then its
 * Releases and their Copies, then the rest of its details, those imported with it, and who's
 * credited on it.
 */
export const Route = createFileRoute("/_admin/_staff/titles/$titleNumber")({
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
						Title {title.titleNumber}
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
						<div className="flex flex-wrap gap-2">
							<FeaturedToggle
								titleNumber={title.titleNumber}
								featured={title.featured}
							/>
							<Button asChild variant="outline">
								<Link
									to="/titles/$titleNumber/edit"
									params={{ titleNumber: String(title.titleNumber) }}
								>
									Edit Title
								</Link>
							</Button>
						</div>
					</div>
					<Summary title={title} />
					<Particulars title={title} />
					{title.categories.length === 0 ? (
						<p className="text-sm text-muted-foreground">No Categories</p>
					) : (
						<ol aria-label="Categories" className="flex flex-wrap gap-1.5">
							{title.categories.map((category) => (
								<li key={category.id}>
									<Badge asChild variant="secondary">
										<FilteredLink
											filters={{ categoryIds: [category.id] }}
											// Close under the text, as the badge clips what's below its padding.
											className="underline"
										>
											{category.name}
										</FilteredLink>
									</Badge>
								</li>
							))}
						</ol>
					)}
					{title.review ? (
						<p className="whitespace-pre-line">{title.review}</p>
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
		</article>
	);
}

/**
 * Down while the Title is one of the Featured Titles: pressed, it adds the Title to the end of
 * them, and pressed again, takes it off. The Website page reorders them.
 */
function FeaturedToggle({
	titleNumber,
	featured,
}: {
	titleNumber: number;
	featured: boolean;
}) {
	const router = useRouter();
	const feature = useStaffFn(
		featureTitle,
		"Couldn't change the Featured Titles",
	);
	const [saving, setSaving] = useState(false);
	return (
		<Toggle
			pressed={featured}
			disabled={saving}
			onPressedChange={async (pressed) => {
				setSaving(true);
				try {
					const outcome = await feature({
						data: { titleNumber, featured: pressed },
					});
					if (outcome) {
						// Hyperdrive caches the website's reads for a minute.
						toast.success(
							outcome.featured
								? "Added to the Featured Titles"
								: "Taken off the Featured Titles",
							{
								description: outcome.featured
									? "The home page shows it within a minute, while it's publicly visible."
									: "The home page drops it within a minute.",
							},
						);
						await router.invalidate();
					}
				} finally {
					setSaving(false);
				}
			}}
		>
			Featured
		</Toggle>
	);
}

/** The Title's poster from TMDB, framed, or a frame saying it has none. */
function Poster({ posterPath }: { posterPath: string | null }) {
	return (
		<PictureFrame>
			{posterPath ? (
				<img
					src={tmdbPosterUrl(posterPath, 342)}
					alt=""
					width={150}
					height={225}
					className="block h-[225px] w-[150px] object-cover"
				/>
			) : (
				<span className="flex h-[225px] w-[150px] items-center justify-center">
					No poster
				</span>
			)}
		</PictureFrame>
	);
}

/**
 * What Staff tell the Title by at a glance, on one line: its certificate, star rating, running
 * time, main Language and Countries, and the name it sorts as when that isn't its name.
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
						<Stars stars={title.rating} outOf={5} />
						<span className="sr-only">{formatStars(title.rating)}</span>
					</>
				),
		},
		{
			key: "runningTime",
			part:
				title.runningTimeMinutes === null
					? "No running time"
					: `${title.runningTimeMinutes} minutes`,
		},
	];
	if (title.mainLanguage) {
		parts.push({
			key: "language",
			part: (
				<FilteredLink filters={{ languageCode: title.mainLanguage.code }}>
					{choiceName(title.mainLanguage)}
				</FilteredLink>
			),
		});
	}
	if (title.countries.length > 0) {
		parts.push({
			key: "countries",
			part: (
				<FilteredLinks
					choices={title.countries}
					filters={(code) => ({ countryCode: code })}
				/>
			),
		});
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

/** Who's credited on the Title, Role by Role, each Person linking to their Titles. */
function CreditsLine({ credits }: { credits: RoleCredits[] }) {
	if (credits.length === 0) {
		return null;
	}
	return (
		<p className="text-sm text-muted-foreground">
			{credits.map(({ role, people }, index) => (
				// By its People too, as every Role with no name is Other.
				<Fragment
					key={`${role} ${people.map((person) => person.personId).join(" ")}`}
				>
					{index > 0 ? " · " : null}
					{roleName(role)}:{" "}
					{people.map((person, index) => (
						<Fragment key={person.personId}>
							{index > 0 ? ", " : null}
							<Link
								to="/titles"
								search={catalogueSearchParams(
									personTitlesSearch(person.personId),
								)}
								className="underline underline-offset-4"
							>
								{person.name}
							</Link>
						</Fragment>
					))}
				</Fragment>
			))}
		</p>
	);
}

/**
 * The Title's details Staff look at less often, on one line: its alternative title and other
 * Languages when it has them, its TMDB match, and when it was added.
 */
function Particulars({ title }: { title: TitlePageData }) {
	const parts: { key: string; part: ReactNode }[] = [];
	if (title.alternativeTitle) {
		parts.push({
			key: "alternativeTitle",
			part: `Alternative title: ${title.alternativeTitle}`,
		});
	}
	if (title.otherLanguages.length > 0) {
		parts.push({
			key: "otherLanguages",
			part: (
				<>
					Other Languages:{" "}
					<FilteredLinks
						choices={title.otherLanguages}
						filters={(code) => ({ languageCode: code })}
					/>
				</>
			),
		});
	}
	parts.push({
		key: "tmdbMatch",
		part: title.tmdbMatch ? (
			<a
				href={tmdbPageUrl(title.tmdbMatch)}
				target="_blank"
				rel="noreferrer"
				className="underline underline-offset-4"
			>
				{tmdbMatchName(title.tmdbMatch)}
			</a>
		) : (
			"No TMDB match"
		),
	});
	parts.push({
		key: "added",
		part: title.addedDate
			? `Added ${formatDay(title.addedDate)}`
			: "Imported from the old system",
	});
	return (
		<p className="text-sm text-muted-foreground">
			{parts.map(({ key, part }, index) => (
				<span key={key}>
					{index > 0 ? " · " : null}
					{part}
				</span>
			))}
		</p>
	);
}

/**
 * Countries or Languages as Staff read them in a list: their names, in order, separated by commas,
 * each linking to the catalogue search filtered by it alone.
 */
function FilteredLinks({
	choices,
	filters,
}: {
	choices: Choice[];
	/** The filter a choice's link searches by, from its code. */
	filters: (code: string) => Partial<SearchFilters>;
}) {
	return choices.map((choice, index) => (
		<Fragment key={choice.code}>
			{index > 0 ? ", " : null}
			<FilteredLink filters={filters(choice.code)}>
				{choiceName(choice)}
			</FilteredLink>
		</Fragment>
	));
}
