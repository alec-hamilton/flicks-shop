import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Poster } from "../components/poster";
import { Stars } from "../components/stars";
import { parsePersonId } from "../lib/personId";
import { personPage } from "../server/people";

/**
 * A Person's page, at its old address: the publicly visible Titles they're credited on. Not found
 * for a Person credited on none, or an id that isn't one. The old site may have numbered its
 * People differently, so an old link may lead to someone else, which is accepted, as ADR-0002
 * accepted it for Title numbers.
 */
export const Route = createFileRoute("/person/$personId")({
	loader: async ({ params }) => {
		const personId = parsePersonId(params.personId);
		if (personId === null) {
			throw notFound();
		}
		const person = await personPage({ data: { personId } });
		if (person === null) {
			throw notFound();
		}
		return person;
	},
	// The old site's title and description.
	head: ({ loaderData: person }) =>
		person
			? {
					meta: [
						{ title: `${person.name} - 20th Century Flicks` },
						{
							name: "description",
							content: `Rent ${person.name}'s movies from 20th Century Flicks, the longest running movie store in the world. Rent locally or by post.`,
						},
					],
				}
			: {},
	component: PersonPage,
});

function PersonPage() {
	const person = Route.useLoaderData();

	return (
		<>
			<h1 className="text-3xl font-bold">{person.name}</h1>
			<ul className="mt-4 divide-y">
				{person.titles.map((title) => (
					<li key={title.titleNumber}>
						<Link
							to="/movie/$titleNumber"
							params={{ titleNumber: String(title.titleNumber) }}
							className="flex items-center gap-4 py-2"
						>
							<Poster
								name={title.name}
								posterPath={title.posterPath}
								width={92}
							/>
							<div>
								<p className="underline">{title.name}</p>
								{title.yearMade ? <p>{title.yearMade}</p> : null}
								{title.starRating ? <Stars stars={title.starRating} /> : null}
								{title.roles.length > 0 ? (
									<p>{title.roles.join(", ")}</p>
								) : null}
							</div>
						</Link>
					</li>
				))}
			</ul>
		</>
	);
}
