import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { TitleForm } from "#/admin/components/titleForm";
import { Button } from "#/admin/components/ui/button";
import { useStaffFn } from "#/admin/components/useStaffFn";
import {
	addTitle,
	suggestedTitleNumbers,
	titleFormChoices,
} from "#/admin/server/staff/titles";

/**
 * Adding a Title, with a Title number suggested for a new Title, so it is in the day it comes out,
 * and one for an older Title. Staff decide which the Title is.
 */
export const Route = createFileRoute("/_admin/_staff/titles/new")({
	loader: async () => ({
		suggested: await suggestedTitleNumbers(),
		choices: await titleFormChoices(),
	}),
	component: AddTitle,
});

function AddTitle() {
	const { suggested, choices } = Route.useLoaderData();
	const navigate = useNavigate();
	const add = useStaffFn(addTitle, "Couldn't add the Title");

	return (
		<article className="space-y-6">
			<h1 className="text-2xl font-bold">Add a Title</h1>
			<TitleForm
				title={{
					titleNumber: null,
					name: "",
					alternativeTitle: null,
					alternativeSpellings: null,
					yearMade: null,
					certificationCode: null,
					rating: null,
					review: "",
					runningTimeMinutes: null,
					mainLanguageCode: null,
					categoryIds: [],
					countryCodes: [],
					tmdbMatch: null,
				}}
				posterPath={null}
				choices={choices}
				suggestedTitleNumbers={suggested}
				saveLabel="Add Title"
				cancel={
					<Button asChild variant="outline">
						<Link to="/titles">Cancel</Link>
					</Button>
				}
				onSave={async (title) => {
					const outcome = await add({ data: title });
					if (outcome === undefined) {
						return;
					}
					if (!outcome.added) {
						switch (outcome.reason) {
							case "titleNumberInUse":
								return `Title number ${title.titleNumber} is in use. Give this Title another.`;
							case "titleNumberUsedBefore":
								return `Title number ${title.titleNumber} was used in the old system. Give this Title another.`;
							case "tmdbDidNotAnswer":
								return "TMDB didn't answer, so nothing was saved. Try again in a moment.";
						}
					}
					await navigate({
						to: "/titles/$titleNumber",
						params: { titleNumber: String(outcome.titleNumber) },
					});
				}}
			/>
		</article>
	);
}
