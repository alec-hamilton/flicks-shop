import { createFileRoute, notFound } from "@tanstack/react-router";
import { PosterGrid } from "../components/posterGrid";
import { parsePersonId } from "../lib/personId";
import { personPage } from "../server/people";

/**
 * A Person's page, at its old address: the publicly visible Titles they're credited on, as a grid
 * of poster cards, each with their Roles on it. Not found for a Person credited on none, or an id
 * that isn't one. The old site may have numbered its People differently, so an old link may lead
 * to someone else, which is accepted, as ADR-0002 accepted it for Title numbers.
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
			<h1>{person.name}</h1>
			<PosterGrid
				titles={person.titles}
				extra={(title) => title.roles.join(", ")}
				className="mt-4"
			/>
		</>
	);
}
