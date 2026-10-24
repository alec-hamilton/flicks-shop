import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { formatDay, formatDays, formatPence } from "#/shared/format";
import { parseTitleNumber } from "#/shared/titleNumber";
import { tmdbPosterUrl } from "#/shared/tmdbPoster";
import type {
	ReleaseOnPage,
	RunningTime,
	Stock,
	TitlePage as TitlePageData,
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
		<article className="flex flex-wrap gap-8">
			<Poster title={title} />
			<div className="min-w-0 flex-[1_1_400px] space-y-4">
				<header>
					<h1 className="text-3xl font-bold">
						{title.name}
						{title.yearMade ? ` (${title.yearMade})` : null}
					</h1>
					{title.secondTitle ? <p>{title.secondTitle}</p> : null}
				</header>
				<dl className="grid grid-cols-[max-content_1fr] gap-x-4">
					<dt>Title number</dt>
					<dd>{title.titleNumber}</dd>
					{title.certificate ? (
						<>
							<dt>Certificate</dt>
							<dd>{title.certificate}</dd>
						</>
					) : null}
					{title.runningTimes.length > 0 ? (
						<>
							<dt>Running time</dt>
							<dd>
								<RunningTimes runningTimes={title.runningTimes} />
							</dd>
						</>
					) : null}
					{title.starRating ? (
						<>
							<dt>Star rating</dt>
							<dd>
								<Stars stars={title.starRating} />
							</dd>
						</>
					) : null}
					{title.categories.length > 0 ? (
						<>
							<dt>Categories</dt>
							<dd>{title.categories.map(({ name }) => name).join(", ")}</dd>
						</>
					) : null}
					{title.languages.length > 0 ? (
						<>
							<dt>Language</dt>
							<dd>{title.languages.map(({ name }) => name).join(", ")}</dd>
						</>
					) : null}
					{title.countries.length > 0 ? (
						<>
							<dt>Countries</dt>
							<dd>{title.countries.join(", ")}</dd>
						</>
					) : null}
				</dl>
				<Releases releases={title.releases} />
				<p>
					Rented {title.allTimeRentalCount.toLocaleString("en-GB")}{" "}
					{title.allTimeRentalCount === 1 ? "time" : "times"}
				</p>
				{title.review ? <p>{title.review}</p> : null}
				{title.credits.map(({ role, people }) => (
					<section key={role ?? "credited"}>
						<h2 className="font-bold">{role ?? "Also credited"}</h2>
						<ul className="flex flex-wrap gap-x-4">
							{people.map(({ personId, name }) => (
								<li key={personId}>
									<a href={`/person/${personId}`} className="underline">
										{name}
									</a>
								</li>
							))}
						</ul>
					</section>
				))}
			</div>
		</article>
	);
}

/** The Releases a visitor can rent, each with its terms and whether a Copy is On the shelf now. */
function Releases({ releases }: { releases: ReleaseOnPage[] }) {
	return (
		<section>
			<h2 className="font-bold">To rent</h2>
			<table>
				<thead className="sr-only">
					<tr>
						<th>Format</th>
						<th>Price and loan period</th>
						<th>On the shelf</th>
					</tr>
				</thead>
				<tbody>
					{releases.map((release) => (
						<tr key={release.formatCode}>
							<th scope="row" className="pr-4 text-left font-normal">
								{release.format}
							</th>
							<td className="pr-4">
								{release.rentalPricePence === null
									? null
									: `${formatPence(release.rentalPricePence)} for `}
								{formatDays(release.loanPeriodDays)}
							</td>
							<td>
								<StockText stock={release.stock} />
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</section>
	);
}

/**
 * How long a Title runs: one running time when its Releases agree, or one a line, each with the
 * Formats that run that long, as the old site showed them.
 */
function RunningTimes({ runningTimes }: { runningTimes: RunningTime[] }) {
	return runningTimes.map(({ minutes, formats }) => (
		<span key={minutes} className="block">
			{minutes} minutes
			{runningTimes.length > 1 ? ` (${formats.join(", ")})` : null}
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

/** The Title's poster from TMDB's image server, or a placeholder where it has none. */
function Poster({ title }: { title: TitlePageData }) {
	return title.posterPath ? (
		<img
			src={tmdbPosterUrl(title.posterPath, 342)}
			width={342}
			height={513}
			alt={`Poster for ${title.name}`}
			className="h-auto max-w-full"
		/>
	) : (
		<div className="flex aspect-[2/3] w-[342px] max-w-full items-center justify-center border">
			No poster
		</div>
	);
}

/** A Star rating, as stars out of 5. */
function Stars({ stars }: { stars: number }) {
	return (
		<span role="img" aria-label={`${stars} out of 5 stars`}>
			{"★".repeat(stars)}
			{"☆".repeat(5 - stars)}
		</span>
	);
}
