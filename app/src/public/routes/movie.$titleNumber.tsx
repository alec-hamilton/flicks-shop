import {
	createFileRoute,
	Link,
	notFound,
	redirect,
} from "@tanstack/react-router";
import { cn } from "cn";
import type { ReactNode } from "react";
import type { RoleCredits } from "#/shared/credits";
import { formatDay, formatDays, formatPence } from "#/shared/format";
import { parseTitleNumber } from "#/shared/titleNumber";
import { Poster } from "../components/poster";
import { Stars } from "../components/stars";
import { type Browse, browseParams, defaultBrowse } from "../lib/browse";
import type {
	ReleaseOnPage,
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
		<article className="flex flex-col gap-10 md:gap-12">
			<Opening title={title} />
			<Releases releases={title.releases} />
			{title.credits.length > 0 ? <Credits credits={title.credits} /> : null}
		</article>
	);
}

/**
 * The page's opening: from md the poster in a column on the left, narrow enough that it stays well
 * short of the window's height, and beside it the name, the facts, what the Title is and the
 * Review. On phones the name goes across the top, a smaller poster beside the facts under it, and
 * the rest across the page under them. The text comes first in the page, so a screen reader and
 * the keyboard start at the name.
 */
function Opening({ title }: { title: Title }) {
	return (
		<div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4 md:grid-cols-[15rem_minmax(0,1fr)] md:gap-x-8">
			{/* On phones its children take their own places in the grid. */}
			<div className="contents md:col-start-2 md:row-start-1 md:flex md:flex-col md:gap-5">
				<header className="max-md:col-span-2">
					<h1 className="uppercase">
						{title.name}
						{title.yearMade ? (
							<>
								{" "}
								<span className="font-normal text-foreground">
									({title.yearMade})
								</span>
							</>
						) : null}
					</h1>
					{title.alternativeTitle ? (
						<p className="mt-2">
							Also known as{" "}
							<span className="uppercase">{title.alternativeTitle}</span>
						</p>
					) : null}
				</header>
				<Facts title={title} />
				<About title={title} />
				{title.review ? (
					<section className="max-md:col-span-2">
						<h2 className="text-lg">Review</h2>
						<p className="mt-1">{title.review}</p>
					</section>
				) : null}
			</div>
			<Poster
				name={title.name}
				posterPath={title.posterPath}
				className="w-full self-start border max-md:row-start-2 md:col-start-1 md:row-start-1"
			/>
		</div>
	);
}

/**
 * The facts under the name, each a quiet label and its value: the Title number, the Certificate,
 * the stars and how many times it has been rented. Side by side, or on phones one a line beside
 * the poster.
 */
function Facts({ title }: { title: Title }) {
	return (
		<dl className="flex flex-col gap-2 max-md:col-start-2 max-md:row-start-2 md:flex-row md:flex-wrap md:gap-x-8">
			<Fact label="Title no.">{title.titleNumber}</Fact>
			{title.certificate ? (
				<Fact label="Certificate">
					<span className="border px-1.5">{title.certificate}</span>
				</Fact>
			) : null}
			{title.starRating ? (
				<Fact label="Star rating">
					<Stars stars={title.starRating} size="1.25rem" />
				</Fact>
			) : null}
			<Fact label="Rented">
				{title.allTimeRentalCount.toLocaleString("en-GB")}{" "}
				{title.allTimeRentalCount === 1 ? "time" : "times"}
			</Fact>
		</dl>
	);
}

/** A fact under the name: its label, and beside it, or under it if it doesn't fit, its value. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="flex flex-wrap items-center gap-x-2">
			<dt>{label}</dt>
			<dd className="flex font-bold text-heading">{children}</dd>
		</div>
	);
}

/** A link in what the Title is: underlined, and lit up under the pointer. */
const aboutLink = "underline hover:text-heading";

/**
 * What the Title is: its Directors, Categories, Languages and Countries, each with a label. The
 * Directors link to their pages, and the Categories and Languages to browse with that filter;
 * links are underlined, as the Countries among them aren't links.
 */
function About({ title }: { title: Title }) {
	const { directors, categories, languages, countries } = title;
	if (
		directors.length === 0 &&
		categories.length === 0 &&
		languages.length === 0 &&
		countries.length === 0
	) {
		return null;
	}
	return (
		<dl className="flex flex-col gap-3 max-md:col-span-2 sm:grid sm:grid-cols-[max-content_minmax(0,1fr)] sm:gap-x-6 sm:gap-y-1">
			{directors.length > 0 ? (
				<AboutRow label="Directed by">
					<PeopleLinks
						people={directors}
						className="gap-x-4"
						linkClassName={aboutLink}
					/>
				</AboutRow>
			) : null}
			{categories.length > 0 ? (
				<AboutRow label="Categories">
					<ul className="flex flex-wrap gap-x-4">
						{categories.map(({ id, name }) => (
							<li key={id}>
								<BrowseLink
									browse={{ ...defaultBrowse, categoryIds: [id] }}
									className={aboutLink}
								>
									{name}
								</BrowseLink>
							</li>
						))}
					</ul>
				</AboutRow>
			) : null}
			{languages.length > 0 ? (
				<AboutRow label="Language">
					<ul className="flex flex-wrap gap-x-4">
						{languages.map(({ code, name }) => (
							<li key={code}>
								<BrowseLink
									browse={{ ...defaultBrowse, languageCode: code }}
									className={aboutLink}
								>
									{name}
								</BrowseLink>
							</li>
						))}
					</ul>
				</AboutRow>
			) : null}
			{countries.length > 0 ? (
				<AboutRow label="Countries">{countries.join(", ")}</AboutRow>
			) : null}
		</dl>
	);
}

/**
 * A row of what the Title is: from sm its label lined up with the others' beside its values, and
 * on phones, which are too narrow for that, its label over them.
 */
function AboutRow({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="flex flex-col sm:col-span-2 sm:grid sm:grid-cols-subgrid">
			<dt className="max-sm:text-sm">{label}</dt>
			<dd>{children}</dd>
		</div>
	);
}

/** Links to the pages of People credited in one Role, in billing order. */
function PeopleLinks({
	people,
	className,
	linkClassName,
}: {
	people: { personId: number; name: string }[];
	className?: string;
	linkClassName?: string;
}) {
	return (
		<ul className={cn("flex flex-wrap", className)}>
			{people.map(({ personId, name }) => (
				<li key={personId}>
					<Link
						to="/person/$personId"
						params={{ personId: String(personId) }}
						className={linkClassName}
					>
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
 * now, so a visitor sees at once whether they can rent it today. A table from md. On phones and
 * tablets, too narrow for its columns, each Release is a block of its own, without the headings:
 * its Format, its terms on a line under it and its stock under them, which read plainly enough.
 */
function Releases({ releases }: { releases: ReleaseOnPage[] }) {
	return (
		<section>
			<h2>Rent it</h2>
			<table className="mt-3 w-full border text-left max-md:block">
				<thead className="border-b bg-layer2 max-md:hidden">
					<tr>
						{[
							"Format",
							"Price",
							"Loan period",
							"Running time",
							"Availability",
						].map((heading) => (
							<th
								key={heading}
								scope="col"
								className="px-4 py-3 text-sm font-bold text-heading"
							>
								{heading}
							</th>
						))}
					</tr>
				</thead>
				<tbody className="divide-y divide-foreground/40 max-md:block">
					{releases.map((release) => (
						<tr
							key={release.formatCode}
							className="max-md:flex max-md:flex-wrap max-md:gap-x-4 max-md:px-4 max-md:py-3 md:*:px-4 md:*:py-3"
						>
							<th
								scope="row"
								className="font-bold text-heading max-md:basis-full"
							>
								{release.format}
							</th>
							{/* A Release with no price or running time leaves a gap in the table, but not on phones. */}
							<td className="max-md:empty:hidden">
								{release.rentalPricePence === null
									? null
									: formatPence(release.rentalPricePence)}
							</td>
							<td>{formatDays(release.loanPeriodDays)}</td>
							<td className="max-md:empty:hidden">
								{release.runningTimeMinutes === null
									? null
									: `${release.runningTimeMinutes} minutes`}
							</td>
							<td className="max-md:mt-2 max-md:basis-full">
								<Availability stock={release.stock} />
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</section>
	);
}

/**
 * How each state of a Release's stock draws its chip: brightest when a Copy is On the shelf, and
 * dashed when none is coming back. Never fuchsia, which is for buttons.
 */
const stockChip = {
	onTheShelf: "border-heading bg-hover text-heading",
	dueBack: "",
	allOut: "border-dashed",
} satisfies Record<Stock["state"], string>;

/**
 * A Release's stock as a visitor reads it: how many of its Copies are On the shelf, as a chip, and
 * when none is, under it when one is due back.
 */
function Availability({ stock }: { stock: Stock }) {
	return (
		<>
			<span
				className={cn(
					"inline-block border px-2 py-0.5 font-bold",
					stockChip[stock.state],
				)}
			>
				{stock.state === "onTheShelf" ? stock.onTheShelf : 0} of {stock.copies}{" "}
				on the shelf
			</span>
			{stock.state === "onTheShelf" ? null : (
				<span className="mt-1 block text-sm">
					{stock.state === "dueBack"
						? `Next due back ${formatDay(stock.dueDate)}`
						: "All out"}
				</span>
			)}
		</>
	);
}

/**
 * Who else is credited on it, by Role, the Directors being at the top of the page: the Roles side
 * by side, each under a rule, with its People one a line as links to their pages.
 */
function Credits({ credits }: { credits: RoleCredits[] }) {
	return (
		<section>
			<h2>Credits</h2>
			<div className="mt-3 grid grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
				{credits.map(({ role, people }) => (
					<section
						key={role ?? "credited"}
						className="border-t border-foreground/40 pt-2"
					>
						<h3 className="text-sm font-normal tracking-wider uppercase">
							{role ?? "Also credited"}
						</h3>
						<PeopleLinks people={people} className="mt-1 flex-col" />
					</section>
				))}
			</div>
		</section>
	);
}
