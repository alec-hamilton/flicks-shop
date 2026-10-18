import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { TitleReleases } from "#/components/releases";
import { choiceName, formatDay, formatStars } from "#/lib/format";
import { parseTitleNumber } from "#/lib/titleNumber";
import { tmdbMatchName, tmdbPageUrl, tmdbPosterUrl } from "#/lib/tmdbMatch";
import type { Choice } from "#/server/staff/catalogue.server";
import { newReleaseChoices } from "#/server/staff/releases";
import { titlePage } from "#/server/staff/titles";

/**
 * A Title's page: its Releases and their Copies, then its details, as the Title form has them, and
 * those imported with it, its poster and who's credited on it.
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
	return <p>No Title has number {titleNumber}.</p>;
}

function TitlePage() {
	const { title, newReleaseChoices } = Route.useLoaderData();

	return (
		<article className="space-y-8">
			<header className="flex items-start gap-6">
				{title.posterPath ? (
					<img
						src={tmdbPosterUrl(title.posterPath, 185)}
						alt=""
						width={92}
						height={138}
						className="h-[138px] w-[92px] rounded-sm object-cover"
					/>
				) : null}
				<div>
					<h1 className="text-3xl font-bold">{title.name}</h1>
					<p className="text-muted-foreground">
						Title {title.titleNumber}
						{title.yearMade ? `, made ${title.yearMade}` : null}
					</p>
				</div>
			</header>

			<TitleReleases
				titleNumber={title.titleNumber}
				releases={title.releases}
				newReleaseChoices={newReleaseChoices}
			/>

			<section>
				<div className="mb-2 flex items-baseline gap-4">
					<h2 className="text-xl font-semibold">Details</h2>
					<Link
						to="/admin/titles/$titleNumber/edit"
						params={{ titleNumber: String(title.titleNumber) }}
						className="text-sm underline underline-offset-4"
					>
						Edit details
					</Link>
				</div>
				<dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2">
					<dt className="text-muted-foreground">Sorts as</dt>
					<dd>{title.sortTitle ?? title.name}</dd>
					{title.secondTitle ? (
						<>
							<dt className="text-muted-foreground">Second title</dt>
							<dd>{title.secondTitle}</dd>
						</>
					) : null}
					<dt className="text-muted-foreground">Certificate</dt>
					<dd>
						{title.certification ? choiceName(title.certification) : "None"}
					</dd>
					<dt className="text-muted-foreground">Star rating</dt>
					<dd>
						{title.rating === null ? "No rating" : formatStars(title.rating)}
					</dd>
					<dt className="text-muted-foreground">Main Language</dt>
					<dd>
						{title.mainLanguage ? choiceName(title.mainLanguage) : "None"}
					</dd>
					{title.otherLanguages.length > 0 ? (
						<>
							<dt className="text-muted-foreground">Other Languages</dt>
							<dd>{names(title.otherLanguages)}</dd>
						</>
					) : null}
					<dt className="text-muted-foreground">Categories</dt>
					<dd>
						{title.categories.length === 0
							? "None"
							: title.categories.map((category) => category.name).join(", ")}
					</dd>
					<dt className="text-muted-foreground">Countries</dt>
					<dd>
						{title.countries.length === 0 ? "None" : names(title.countries)}
					</dd>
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
			</section>

			<section>
				<h2 className="mb-2 text-xl font-semibold">Credits</h2>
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

			<section>
				<h2 className="mb-2 text-xl font-semibold">Review</h2>
				{title.review ? (
					<p className="max-w-prose whitespace-pre-line">{title.review}</p>
				) : (
					<p className="text-muted-foreground">No review.</p>
				)}
			</section>
		</article>
	);
}

/** Choices as Staff read them in a list: their names, in order, separated by commas. */
function names(choices: Choice[]): string {
	return choices.map(choiceName).join(", ");
}
