import {
	createFileRoute,
	Link,
	notFound,
	redirect,
} from "@tanstack/react-router";
import { cn } from "cn";
import type { ReactNode } from "react";
import { formatDay, formatDays, formatPence } from "#/shared/format";
import { parseTitleNumber } from "#/shared/titleNumber";
import { Poster } from "../components/poster";
import { SectionPanel } from "../components/sectionPanel";
import { Stars } from "../components/stars";
import { type Browse, browseParams, defaultBrowse } from "../lib/browse";
import type {
	ReleaseOnPage,
	RunningTime,
	Stock,
	TitlePage as Title,
} from "../server/catalogue";
import { titlePage } from "../server/titles";

/**
 * A Title's page, at its old address. Not found for a Title number no publicly visible Title has,
 * or that isn't one, and moved for good to the Title a merged Title was merged into.
 */
export const Route = createFileRoute("/movie/$titleNumber")({
	loader: async ({ params }) => {
		const titleNumber = parseTitleNumber(params.titleNumber);
		if (titleNumber === null) {
			throw notFound();
		}
		const found = await titlePage({ data: { titleNumber } });
		if (found === null) {
			throw notFound();
		}
		if ("mergedInto" in found) {
			throw redirect({
				to: "/movie/$titleNumber",
				params: { titleNumber: String(found.mergedInto) },
				statusCode: 301,
			});
		}
		return found.title;
	},
	// The old site's title and description.
	head: ({ loaderData: title }) =>
		title
			? {
					meta: [
						{ title: `${title.name} - 20th Century Flicks` },
						{
							name: "description",
							content: `Rent ${title.name} from 20th Century Flicks, the longest running movie store in the world. Rent locally or by post.`,
						},
					],
				}
			: {},
	component: TitlePage,
});

function TitlePage() {
	const title = Route.useLoaderData();

	return (
		// The old site's layout: from md, the poster and its details in the left third and the text in
		// the right two-thirds. The text comes first, so a phone shows the name and the stock before
		// the poster, and a screen reader starts at the name.
		<article className="grid gap-x-8 gap-y-6 md:grid-cols-3">
			<div className="flex min-w-0 flex-col gap-4 md:col-span-2 md:col-start-2 md:row-start-1">
				<header>
					<h1>
						{title.name}
						{title.yearMade ? ` (${title.yearMade})` : null}
					</h1>
					{title.secondTitle ? (
						<p className="mt-1">{title.secondTitle}</p>
					) : null}
				</header>
				<Overview title={title} />
				<Releases releases={title.releases} />
				{title.credits.map(({ role, people }) => (
					<section key={role ?? "credited"}>
						<h2 className="text-lg">{role ?? "Also credited"}</h2>
						<PeopleLinks people={people} />
					</section>
				))}
				{title.review ? (
					<section>
						<h2 className="text-lg">Review</h2>
						<p>{title.review}</p>
					</section>
				) : null}
			</div>
			{/*
			 * One bordered box: on phones the poster and the details side by side, from md the details
			 * under the poster. Its children fill their space, the poster included.
			 */}
			<div className="grid grid-cols-2 self-start border *:w-full md:col-start-1 md:row-start-1 md:flex md:flex-col">
				<Poster name={title.name} posterPath={title.posterPath} />
				<Details title={title} />
			</div>
		</article>
	);
}

/**
 * What the old site showed under the name: the stars, the Directors as large links, and the
 * Categories as bordered links, each with a quiet label, beside it or, on phones, over it. A Title
 * with no Director has no row for them.
 */
function Overview({ title }: { title: Title }) {
	const { starRating, directors, categories } = title;
	if (!starRating && directors.length === 0 && categories.length === 0) {
		return null;
	}
	return (
		<dl className="flex flex-col gap-3 sm:grid sm:grid-cols-[max-content_minmax(0,1fr)] sm:gap-x-4">
			{starRating ? (
				<OverviewRow label="Star rating">
					<Stars stars={starRating} />
				</OverviewRow>
			) : null}
			{directors.length > 0 ? (
				<OverviewRow label="Directed by">
					<PeopleLinks
						people={directors}
						className="text-xl font-bold text-heading"
					/>
				</OverviewRow>
			) : null}
			{categories.length > 0 ? (
				<OverviewRow label="Categories">
					<ul className="flex flex-wrap gap-2">
						{categories.map(({ id, name }) => (
							<li key={id}>
								<BrowseLink
									browse={{ ...defaultBrowse, categoryIds: [id] }}
									className="block border p-2"
								>
									{name}
								</BrowseLink>
							</li>
						))}
					</ul>
				</OverviewRow>
			) : null}
		</dl>
	);
}

/**
 * A row of the overview: from sm the labels line up in a column of their own, spaced as the
 * overview spaces them.
 */
function OverviewRow({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	return (
		<div className="flex flex-col max-sm:gap-1 sm:col-span-2 sm:grid sm:grid-cols-subgrid sm:items-baseline">
			<dt className="text-sm">{label}</dt>
			<dd>{children}</dd>
		</div>
	);
}

/** The details panel under the poster, a label and its value a row. */
function Details({ title }: { title: Title }) {
	return (
		<dl className="flex flex-col gap-y-4 p-4 max-md:border-l md:border-t">
			<DetailsRow label="Title number">{title.titleNumber}</DetailsRow>
			{title.certificate ? (
				<DetailsRow label="Certificate">{title.certificate}</DetailsRow>
			) : null}
			{title.runningTimes.length > 0 ? (
				<DetailsRow label="Running time">
					<RunningTimes runningTimes={title.runningTimes} />
				</DetailsRow>
			) : null}
			{title.countries.length > 0 ? (
				<DetailsRow label="Countries">
					{title.countries.map((country) => (
						<span key={country} className="block">
							{country}
						</span>
					))}
				</DetailsRow>
			) : null}
			{title.languages.length > 0 ? (
				<DetailsRow label="Language">
					{title.languages.map(({ code, name }) => (
						<BrowseLink
							key={code}
							browse={{ ...defaultBrowse, languageCode: code }}
							// Underlined, as the one kind of link among the panel's values.
							className="block underline"
						>
							{name}
						</BrowseLink>
					))}
				</DetailsRow>
			) : null}
			<DetailsRow label="Rented">
				{title.allTimeRentalCount.toLocaleString("en-GB")}{" "}
				{title.allTimeRentalCount === 1 ? "time" : "times"}
			</DetailsRow>
		</dl>
	);
}

/** A row of the details panel. A value too wide to sit beside its label goes under it. */
function DetailsRow({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	return (
		<div className="flex flex-wrap justify-between gap-x-2">
			<dt className="text-sm font-bold text-heading">{label}</dt>
			<dd className="ml-auto text-end text-sm">{children}</dd>
		</div>
	);
}

/** Links to the pages of People credited in one Role, in billing order. */
function PeopleLinks({
	people,
	className,
}: {
	people: { personId: number; name: string }[];
	className?: string;
}) {
	return (
		<ul className={cn("flex flex-wrap gap-x-6", className)}>
			{people.map(({ personId, name }) => (
				<li key={personId}>
					<Link to="/person/$personId" params={{ personId: String(personId) }}>
						{name}
					</Link>
				</li>
			))}
		</ul>
	);
}

/**
 * A link to browse with a filter: one for each of the Title's Categories and Languages, the only
 * links to browse that crawlers can follow (ADR-0011).
 */
function BrowseLink({
	browse,
	className,
	children,
}: {
	browse: Browse;
	className: string;
	children: ReactNode;
}) {
	return (
		<Link to="/browse" search={browseParams(browse)} className={className}>
			{children}
		</Link>
	);
}

/**
 * The Releases a visitor can rent, a row each with its terms and whether a Copy is On the shelf
 * now, in a panel of its own near the top, so a visitor sees at once whether they can rent it today.
 * The columns line up from row to row; in a narrow panel, as on phones, the stock goes under the
 * terms. The columns have no headings on screen, but a screen reader still hears what each holds.
 */
function Releases({ releases }: { releases: ReleaseOnPage[] }) {
	return (
		<SectionPanel className="@container">
			<h2 className="pb-2">To rent</h2>
			<dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 @lg:grid-cols-[max-content_max-content_minmax(0,1fr)] @lg:gap-x-8">
				{releases.map((release) => (
					<div
						key={release.formatCode}
						className="col-span-full grid grid-cols-subgrid border-t border-foreground/40 py-2 first:border-t-0"
					>
						<dt className="font-bold text-heading">
							<span className="sr-only">Format: </span>
							{release.format}
						</dt>
						<dd>
							<span className="sr-only">Price and loan period: </span>
							{release.rentalPricePence === null
								? null
								: `${formatPence(release.rentalPricePence)} for `}
							{formatDays(release.loanPeriodDays)}
						</dd>
						<dd className="col-start-2 @lg:col-start-3">
							<span className="sr-only">On the shelf: </span>
							<StockText stock={release.stock} />
						</dd>
					</div>
				))}
			</dl>
		</SectionPanel>
	);
}

/**
 * How long a Title runs: one running time when its Releases agree, or one a line, each with the
 * Formats that run that long, as the old site showed them. A narrow panel wraps between Formats,
 * never inside one such as Blu-Ray.
 */
function RunningTimes({ runningTimes }: { runningTimes: RunningTime[] }) {
	return runningTimes.map(({ minutes, formats }) => (
		<span key={minutes} className="block">
			{minutes} minutes
			{runningTimes.length > 1 ? (
				<>
					{" ("}
					{formats.map((format, index) => (
						<span key={format}>
							{index > 0 ? ", " : null}
							<span className="whitespace-nowrap">{format}</span>
						</span>
					))}
					{")"}
				</>
			) : null}
		</span>
	));
}

/** A Release's stock as a visitor reads it. */
function StockText({ stock }: { stock: Stock }) {
	switch (stock.state) {
		case "onTheShelf":
			return `${stock.onTheShelf} of ${stock.copies} on the shelf`;
		case "dueBack":
			return `next due back ${formatDay(stock.dueDate)}`;
		case "allOut":
			return "all out";
	}
}
